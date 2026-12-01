import assert from 'node:assert/strict';
import console from 'node:console';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';

const cli = fileURLToPath(new URL('../packages/cli/dist/cli.js', import.meta.url));
const example = fileURLToPath(new URL('../examples/migration/', import.meta.url));
const output = mkdtempSync(join(tmpdir(), 'saravapos-migration-'));
const history = join(output, 'history');
const read = (path) => readFileSync(path, 'utf8');
const writeJson = (path, value) => writeFileSync(path, JSON.stringify(value, null, 2) + '\n');

function run(command, options, expectedStatus = 0) {
  const args = ['workflow', command];
  for (const [key, value] of Object.entries(options)) args.push('--' + key, value);
  const result = spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });
  assert.equal(result.status, expectedStatus, [command, result.stderr, result.stdout].join('\n'));
  return JSON.parse(result.stdout);
}

function display(items) {
  for (const item of items) {
    console.log(`  ${item.factId ?? 'draft'} · ${item.status} · ${item.reason}`);
    if (item.source) console.log(`    source line ${item.source.line}: ${item.source.text}`);
    if (item.draft) console.log(`    draft line ${item.draft.line}: ${item.draft.text}`);
  }
}

const initial = { source: join(example, 'source.md'), facts: join(example, 'facts.json') };
const file = JSON.parse(read(initial.facts));
const audiences = file.audiences;
function stage(policy, audience, phase) {
  const draft = join(output, phase, audience + '.md');
  const common = { ...policy, audience, draft };
  const profile = join(example, 'profiles', audience + '.yaml');
  const fixture = join(
    phase === 'initial' ? join(example, 'drafts') : join(output, 'fixtures'),
    audience + '.md',
  );
  const review = run('generate', { ...common, profile, fixture });
  assert.equal(review.ok, true);
  console.log('\n' + phase + ' · ' + audience);
  display(review.items);
  writeJson(join(output, phase, audience + '.review.json'), review);
  run('approve', {
    ...common,
    history,
    reviewer: 'Scripted fixture reviewer',
    'review-id': review.reviewId,
  });
  assert.equal(run('check', { ...common, history }).ok, true);
}

for (const dir of ['initial', 'revised', 'fixtures']) mkdirSync(join(output, dir));
console.log('Fictional migration. Scripted approvals replay a review for demonstration.');
console.log('Run directory: ' + output);
console.log('\nFlagged support fixture');
const flagged = run(
  'review',
  { ...initial, audience: 'support', draft: join(example, 'drafts/flagged.md') },
  1,
);
display(flagged.items);
assert(
  flagged.items.some(
    (item) => item.status === 'changed' && item.draft?.text === 'API v1 shuts down May 1.',
  ),
);
assert(
  flagged.items.some(
    (item) => item.status === 'unsupported' && item.draft?.text.includes('automatically'),
  ),
);
assert(flagged.items.some((item) => item.status === 'missing' && item.factId === 'tokens'));
assert.deepEqual(flagged.items, JSON.parse(read(join(example, 'samples/flagged.json'))).items);
writeJson(join(output, 'flagged.review.json'), flagged);

for (const audience of audiences) stage(initial, audience, 'initial');
const previous = file.facts.find((fact) => fact.id === 'write-cutoff');
const replacement = JSON.parse(read(join(example, 'update/write-cutoff.json')));
const revised = { source: join(output, 'source.md'), facts: join(output, 'facts.json') };
assert(read(initial.source).includes(previous.excerpt));
writeFileSync(revised.source, read(initial.source).replace(previous.excerpt, replacement.excerpt));
console.log('\nSource edited before the author confirms the revised write fact');
const unresolved = run(
  'check',
  {
    ...initial,
    source: revised.source,
    audience: 'engineering',
    draft: join(output, 'initial/engineering.md'),
    history,
  },
  1,
);
assert.equal(unresolved.ok, false);
display(unresolved.items.filter((item) => item.status !== 'supported'));
writeJson(revised.facts, {
  ...file,
  facts: file.facts.map((fact) => (fact.id === replacement.id ? replacement : fact)),
});

for (const audience of audiences) {
  console.log('\nConfirmed May 8 write cutoff · previously approved ' + audience);
  const draft = join(output, 'initial', audience + '.md');
  const stale = run('check', { ...revised, audience, draft, history }, 1);
  assert.equal(stale.ok, false);
  display(stale.items);
  assert(
    stale.items.some(
      (item) =>
        item.factId === 'write-cutoff' &&
        item.status !== 'supported' &&
        item.draft?.text.includes('May 1,'),
    ),
  );
  for (const fact of ['read-cutoff', 'tokens']) {
    assert(stale.items.some((item) => item.factId === fact && item.status === 'supported'));
  }
  if (audience === 'engineering') {
    assert.deepEqual(stale, JSON.parse(read(join(example, 'samples/stale-engineering.json'))));
  }
  writeJson(join(output, 'initial', audience + '.stale.json'), stale);
  const approved = read(draft);
  const index = previous.variants.findIndex((variant) => approved.includes(variant));
  assert(index >= 0);
  writeFileSync(
    join(output, 'fixtures', audience + '.md'),
    approved.replace(previous.variants[index], replacement.variants[index]),
  );
}
for (const audience of audiences) stage(revised, audience, 'revised');
console.log(
  '\nAll three revised drafts passed their release check. Drafts, reports and approval history: ' +
    output,
);
