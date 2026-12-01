import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const directory = new URL('../../../examples/migration/', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, directory), 'utf8');

// This is a fixture-specific answer key. Each pattern captures the exclusive
// v1 boundary in a complete, reviewed sentence about the specified action.
const date = '(\\w+ \\d+, \\d{4} at \\d{2}:\\d{2} UTC)';
const subjects = [
  {
    audience: 'engineering',
    writes: 'For new writes, API v1 is allowed before ',
    afterWrite: 'At that instant and afterward, use API v2.',
    reads: 'Existing records can be read through API v1 before ',
  },
  {
    audience: 'support',
    writes: 'If someone needs to write a new record, they can use API v1 before ',
    afterWrite: 'Starting then, they must use API v2.',
    reads: 'Yes, through API v1 before ',
  },
  {
    audience: 'customers',
    writes: 'You can create records with API v1 before ',
    afterWrite: 'From that moment, create records with API v2.',
    reads: 'You can view your existing records through API v1 before ',
  },
];
const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July'];

function cutoff(draft: string, prefix: string) {
  const match = draft.match(new RegExp(prefix + date));
  expect(match).toBeTruthy();
  const [month, day, year, , time] = match![1]!.replace(',', '').split(' ');
  const [hour, minute] = time!.split(':').map(Number);
  return Date.UTC(Number(year), months.indexOf(month!), Number(day), hour, minute);
}

describe.each(subjects)(
  '$audience migration decisions',
  ({ audience, writes, afterWrite, reads }) => {
    const original = read('drafts/' + audience + '.md');
    const update = JSON.parse(read('update/write-cutoff.json')) as { variants: string[] };
    const facts = JSON.parse(read('facts.json')) as { facts: { id: string; variants: string[] }[] };
    const write = facts.facts.find((fact) => fact.id === 'write-cutoff')!;
    const index = write.variants.findIndex((variant) => original.includes(variant));
    it.each([
      { day: 1, draft: original },
      { day: 8, draft: original.replace(write.variants[index]!, update.variants[index]!) },
    ])('applies the May $day policy on May 6 and at both cutoffs', ({ day, draft }) => {
      expect(draft).toContain(afterWrite);
      const canReadV1 = (instant: number) => instant < cutoff(draft, reads);
      const canWriteV1 = (instant: number) => instant < cutoff(draft, writes);
      const may6 = Date.UTC(2027, 4, 6);
      expect(canReadV1(may6)).toBe(true);
      expect(canWriteV1(may6)).toBe(day === 8);
      const writeBoundary = Date.UTC(2027, 4, day);
      const readBoundary = Date.UTC(2027, 6, 1);
      expect(canWriteV1(writeBoundary - 1)).toBe(true);
      expect(canWriteV1(writeBoundary)).toBe(false);
      expect(canReadV1(readBoundary - 1)).toBe(true);
      expect(canReadV1(readBoundary)).toBe(false);
    });
  },
);
