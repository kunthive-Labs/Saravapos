import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { URL } from 'node:url';
import process from 'node:process';

const directory = process.argv[2];
const scores = JSON.parse(await readFile(process.argv[3], 'utf8'));
const drafts = (await readdir(directory)).filter(
  (name) => name.endsWith('.json') && name !== 'environment.json',
);
const cases = JSON.parse(
  await readFile(process.argv[4] ?? new URL('cases.json', import.meta.url), 'utf8'),
);
const methods = ['translator', 'direct', 'workflow'];
const audiences = ['engineering', 'support', 'customers'];
const expected = cases.flatMap((note) =>
  audiences.flatMap((audience) =>
    methods.map((method) => [note.id, audience, method].join('.') + '.json'),
  ),
);
assert.deepEqual([...drafts].sort(), expected.sort(), 'Incomplete or unexpected set of drafts');
assert.deepEqual([...drafts].sort(), Object.keys(scores).sort());
for (const method of methods) {
  const rows = [];
  let totalDecisions = 0;
  for (const file of drafts) {
    const row = JSON.parse(await readFile(join(directory, file), 'utf8'));
    assert.equal(
      file,
      [row.note, row.audience, row.method].join('.') + '.json',
      'Mislabeled draft',
    );
    if (row.method !== method) continue;
    const { failedDecisions, unsupportedClaims } = scores[file];
    const count = cases.find((note) => note.id === row.note).decisions.length;
    const ids = failedDecisions.map((f) => f.decision);
    assert(
      ids.every((id) => Number.isInteger(id) && id >= 1 && id <= count) &&
        new Set(ids).size === ids.length,
      'Invalid decision index: ' + file,
    );
    totalDecisions += count;
    rows.push({ ...row, failedDecisions, unsupportedClaims });
  }
  const sorted = rows.map((r) => r.elapsedMs).sort((a, b) => a - b);
  const median =
    (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2;
  const sum = (key) => rows.reduce((n, r) => n + r[key], 0);
  const misses = rows.reduce((n, r) => n + r.failedDecisions.length, 0);
  process.stdout.write(
    JSON.stringify({
      method,
      calls: rows.length,
      decisionsConsistent: totalDecisions - misses,
      failedDecisions: misses,
      additionalClaims: rows.reduce((n, r) => n + r.unsupportedClaims.length, 0),
      cleanDrafts: rows.filter((r) => r.report.ok).length,
      reviewItems: rows.reduce(
        (n, r) => n + r.report.items.filter((x) => x.status !== 'supported').length,
        0,
      ),
      inputTokens: sum('inputTokens'),
      outputTokens: sum('outputTokens'),
      medianRequestMs: median,
    }) + '\n',
  );
}
