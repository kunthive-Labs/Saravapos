import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import process from 'node:process';

const directory = process.argv[2];
const scores = JSON.parse(await readFile(process.argv[3], 'utf8'));
const drafts = (await readdir(directory)).filter(
  (name) => name.endsWith('.json') && name !== 'environment.json',
);
assert.equal(drafts.length, 27);
assert.deepEqual([...drafts].sort(), Object.keys(scores).sort());
for (const method of ['translator', 'direct', 'workflow']) {
  const rows = [];
  for (const file of drafts) {
    const row = JSON.parse(await readFile(join(directory, file), 'utf8'));
    if (row.method === method) rows.push({ ...row, ...scores[file] });
  }
  assert.equal(rows.length, 9);
  const sum = (key) => rows.reduce((n, r) => n + r[key], 0);
  const misses = rows.reduce((n, r) => n + r.failedDecisions.length, 0);
  process.stdout.write(
    JSON.stringify({
      method,
      calls: rows.length,
      decisionsConsistent: 27 - misses,
      failedDecisions: misses,
      additionalClaims: rows.reduce((n, r) => n + r.unsupportedClaims.length, 0),
      cleanDrafts: rows.filter((r) => r.report.ok).length,
      reviewItems: rows.reduce(
        (n, r) => n + r.report.items.filter((x) => x.status !== 'supported').length,
        0,
      ),
      inputTokens: sum('inputTokens'),
      outputTokens: sum('outputTokens'),
      medianRequestMs: rows.map((r) => r.elapsedMs).sort((a, b) => a - b)[4],
    }) + '\n',
  );
}
