import assert from 'node:assert/strict';
import { URL } from 'node:url';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import process from 'node:process';
import { reviewDraft } from '@saravapos/sdk';

const directory = process.argv[2];
const files = (await readdir(directory)).filter((name) => name.endsWith('.workflow.json'));
assert.equal(files.length, 9);
for (const file of files) {
  const row = JSON.parse(await readFile(join(directory, file), 'utf8'));
  const { source, requiredFacts } = JSON.parse(row.request.messages[1].content);
  const cases = JSON.parse(await readFile(new URL('cases.json', import.meta.url), 'utf8'));
  const note = cases.find((note) => note.id === row.note);
  const facts = requiredFacts.map((f) => ({
    ...f,
    anchor: '## ' + note.facts.find(([id]) => id === f.id)[1],
    audiences: [row.audience],
  }));
  const report = reviewDraft(
    source,
    { version: 1, audiences: [row.audience], facts },
    row.audience,
    row.draft,
  );
  assert(report.ok && !row.report.ok, file);
  for (const item of report.items)
    assert.equal(item.draft.text, row.draft.split('\n')[item.draft.line - 1]);
  process.stdout.write(file + ' passed on replay\n');
}
