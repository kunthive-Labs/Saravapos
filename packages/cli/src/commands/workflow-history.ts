import { randomUUID } from 'node:crypto';
import { link, mkdir, readFile, readdir, unlink, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import type { Approval } from '@saravapos/sdk';

/** Publish the finished file only once. A concurrent writer gets EEXIST. */
export async function publishNew(path: string, content: string) {
  const directory = dirname(path);
  await mkdir(directory, { recursive: true });
  const temporary = join(directory, `.pending-${randomUUID()}`);
  await writeFile(temporary, content, { flag: 'wx' });
  try {
    await link(temporary, path);
  } finally {
    await unlink(temporary);
  }
}

export async function readHistory(history: string, audience: string) {
  const directory = join(history, `audience-${encodeURIComponent(audience)}`);
  let names: string[] = [];
  try {
    names = await readdir(directory);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  const revisions = names.filter((name) => !name.startsWith('.pending-')).sort();
  for (const [index, name] of revisions.entries()) {
    if (name !== revisionName(index + 1)) throw new Error(`Invalid approval history at ${name}`);
  }
  const latest = revisions.at(-1);
  const approval: unknown = latest
    ? JSON.parse(await readFile(join(directory, latest), 'utf8'))
    : undefined;
  return {
    approval,
    latest: latest && join(directory, latest),
    next: join(directory, revisionName(revisions.length + 1)),
  };
}

function revisionName(revision: number) {
  return `${String(revision).padStart(8, '0')}.json`;
}

function sameApproval(stored: unknown, proposed: Approval) {
  if (!stored || typeof stored !== 'object' || !('timestamp' in stored)) return false;
  return (
    typeof stored.timestamp === 'string' &&
    Number.isFinite(Date.parse(stored.timestamp)) &&
    isDeepStrictEqual(stored, { ...proposed, timestamp: stored.timestamp })
  );
}

export async function saveApproval(
  history: Awaited<ReturnType<typeof readHistory>>,
  approval: Approval,
) {
  if (history.latest && sameApproval(history.approval, approval)) return history.latest;
  try {
    await publishNew(history.next, JSON.stringify(approval, null, 2) + '\n');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    const concurrent: unknown = JSON.parse(await readFile(history.next, 'utf8'));
    if (!sameApproval(concurrent, approval)) {
      throw new Error('Another revision was approved concurrently. Inspect the history and retry.');
    }
  }
  return history.next;
}
