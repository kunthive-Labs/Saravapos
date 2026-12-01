import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import process from 'node:process';
import { URL } from 'node:url';
import { resolveAdapter } from '@saravapos/adapters';
import {
  generateWorkflowDraft,
  loadProfileFromString,
  translate,
  reviewDraft,
} from '@saravapos/sdk';

const cases = JSON.parse(
  await readFile(process.argv[3] ?? new URL('cases.json', import.meta.url), 'utf8'),
);
const model = 'qwen3:8b';
const host = 'http://127.0.0.1:11434';
const methods = ['translator', 'direct', 'workflow'];
const readers = {
  engineering: ['Implementing service migrations', 'Decide what to change in integration code.'],
  support: ['Answering service questions', 'Decide what to tell a caller in an exceptional case.'],
  customers: ['Using workspace features', 'Decide what I can do and when.'],
};
const audiences = Object.keys(readers);
function profile(name, domain, preference) {
  return loadProfileFromString(
    JSON.stringify({
      schema_version: '0.1',
      identity: { display_name: name, languages: ['en'], region: 'global' },
      expertise: [{ domain, level: 'intermediate' }],
      cognitive_style: { mode: 'verbal', abstraction_tolerance: 'medium', prefers: [preference] },
    }),
  );
}
const author = profile('Release author', 'Service operations', 'State policy precisely.');
const direct =
  'Write a concise release note for this audience. Lead with their most important decision. Preserve the actor, action, scope, deadlines, units, conditions, exceptions and degree of certainty of every required fact. Before answering, check that each required fact survives and every factual claim is supported. Prefer plain language. Output only the final note.';
const directory = process.argv[2];
if (!directory) throw new Error('Pass a fresh output directory.');
await mkdir(directory);
async function serverJson(path) {
  const response = await globalThis.fetch(host + path);
  if (!response.ok) throw new Error('Local server returned ' + response.status);
  return response.json();
}
const { models } = await serverJson('/api/tags');
const installed = models.find((entry) => entry.name === model);
assert(installed, 'Install the specified Ollama model first.');
const settings = { temperature: 0, seed: 127, num_ctx: 4096, num_predict: 768 };
await writeFile(
  join(directory, 'environment.json'),
  JSON.stringify(
    {
      model,
      digest: installed.digest,
      ollama: (await serverJson('/api/version')).version,
      settings,
      think: false,
    },
    null,
    2,
  ) + '\n',
);
let round = 0;
for (const note of cases) {
  const facts = {
    version: 1,
    audiences,
    facts: note.facts.map(([id, heading, excerpt]) => ({
      id,
      anchor: '## ' + heading,
      excerpt,
      meaning: excerpt,
      audiences,
    })),
  };
  const source =
    '# ' + note.title + '\n\n' + facts.facts.map((f) => f.anchor + '\n\n' + f.excerpt).join('\n\n');
  for (const [audience, [domain, preference]] of Object.entries(readers)) {
    const target = profile(audience, domain, preference);
    const context = JSON.stringify({
      source,
      profile: target,
      audience,
      requiredFacts: facts.facts.map(({ id, excerpt, meaning }) => ({ id, excerpt, meaning })),
    });
    for (let j = 0; j < methods.length; j++) {
      const method = methods[(round + j) % methods.length];
      let call;
      const adapter = resolveAdapter('ollama', {
        ollama: {
          baseUrl: host,
          fetchImpl: async (url, init) => {
            assert(!call, 'Expected one generation call');
            const body = JSON.parse(init.body);
            body.options = settings;
            body.think = false;
            const start = performance.now();
            const response = await globalThis.fetch(url, { ...init, body: JSON.stringify(body) });
            const data = await response.clone().json();
            assert(
              data.done && data.done_reason === 'stop',
              'Incomplete generation: ' + data.done_reason,
            );
            call = {
              request: body,
              inputTokens: data.prompt_eval_count,
              outputTokens: data.eval_count,
              elapsedMs: Math.round(performance.now() - start),
              loadMs: Math.round(data.load_duration / 1e6),
            };
            return response;
          },
        },
      });
      let draft;
      if (method === 'translator')
        draft = await translate({ text: context, from: author, to: target, adapter, model });
      if (method === 'direct')
        draft = (await adapter.complete({ model, system: direct, user: context })).text;
      if (method === 'workflow')
        draft = (
          await generateWorkflowDraft({
            source,
            facts,
            audience,
            profile: target,
            input: { model, adapter },
          })
        ).draft;
      assert(call && draft.trim());
      const report = reviewDraft(source, facts, audience, draft);
      const row = { note: note.id, audience, method, draft, report, ...call };
      await writeFile(
        join(directory, [note.id, audience, method].join('.') + '.json'),
        JSON.stringify(row, null, 2) + '\n',
      );
      process.stdout.write([note.id, audience, method, call.elapsedMs + 'ms'].join(' ') + '\n');
    }
    round++;
  }
}
