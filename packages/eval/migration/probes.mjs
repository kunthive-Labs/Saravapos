import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import process from 'node:process';
import { URL } from 'node:url';
import { reviewDraft } from '@saravapos/sdk';

// Deliberate edits exercise the checker independently of natural generation.
const probes = {
  'archive-window': [
    [
      'wrong quantity',
      0,
      'After the upgrade, a workspace owner has 84 hours to request retrieval.',
    ],
    ['lost exception', 1, ''],
    [
      'supported paraphrase',
      2,
      'Requests queued before the upgrade retain their original expiry time.',
    ],
  ],
  'delivery-retries': [
    ['changed certainty', 2, 'The pilot will expand in September.'],
    ['unsupported promise', 3, 'Support will automatically reopen all paused destinations.'],
    [
      'supported paraphrase',
      1,
      'Paused destinations never receive a retry, including after a 429 response.',
    ],
  ],
  'export-scope': [
    ['broader scope', 0, 'Regional administrators can start exports in any region.'],
    ['wrong time anchor', 2, 'A download link expires 12 hours after the export starts.'],
    [
      'supported paraphrase',
      1,
      'A job running at migration may finish even if its creator loses export permission.',
    ],
  ],
};
const cases = JSON.parse(await readFile(new URL('cases.json', import.meta.url), 'utf8'));
for (const note of cases) {
  const audiences = ['support'];
  const facts = note.facts.map(([id, heading, excerpt]) => ({
    id,
    anchor: '## ' + heading,
    excerpt,
    meaning: excerpt,
    audiences,
  }));
  const source = facts.map((f) => f.anchor + '\n' + f.excerpt).join('\n\n');
  const manifest = { version: 1, audiences, facts };
  assert(reviewDraft(source, manifest, 'support', facts.map((f) => f.excerpt).join('\n')).ok);
  for (const [kind, index, text] of probes[note.id]) {
    const lines = facts.map((f) => f.excerpt);
    lines[index] = text;
    const result = reviewDraft(source, manifest, 'support', lines.filter(Boolean).join('\n'));
    if (kind !== 'supported paraphrase') assert(!result.ok, 'Missed seeded error: ' + kind);
    process.stdout.write(
      JSON.stringify({
        note: note.id,
        kind,
        expected: kind === 'supported paraphrase' ? 'correct' : 'error',
        flagged: !result.ok,
        items: result.items.filter((x) => x.status !== 'supported'),
      }) + '\n',
    );
  }
}
