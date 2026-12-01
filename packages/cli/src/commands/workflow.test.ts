import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runWorkflow } from './workflow.js';

let directory: string;
let output = '';
beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'saravapos-workflow-'));
  vi.spyOn(process.stdout, 'write').mockImplementation((value) => {
    output = String(value);
    return true;
  });
});
afterEach(async () => {
  vi.restoreAllMocks();
  await rm(directory, { recursive: true, force: true });
});

describe('CLI workflow files', () => {
  it('keeps approvals separate, detects edits during review, and rejects malformed history', async () => {
    const opts = {
      source: join(directory, 'source.md'),
      facts: join(directory, 'facts.json'),
      draft: join(directory, 'candidate.md'),
      audience: 'support',
      history: join(directory, 'approved'),
      profile: join(directory, 'profile.yaml'),
      fixture: join(directory, 'fixture.md'),
      reviewer: 'Reader',
    };
    const excerpt = 'Existing tokens work.';
    await Promise.all([
      writeFile(opts.source, '## Tokens\n' + excerpt),
      writeFile(opts.fixture, excerpt),
      writeFile(
        opts.facts,
        JSON.stringify({
          version: 1,
          audiences: ['support'],
          facts: [
            {
              id: 'tokens',
              excerpt,
              meaning: excerpt,
              anchor: '## Tokens',
              audiences: ['support'],
            },
          ],
        }),
      ),
      writeFile(
        opts.profile,
        JSON.stringify({
          schema_version: '0.1',
          identity: { display_name: 'Support', region: 'Global', languages: ['en'] },
        }),
      ),
    ]);
    expect(await runWorkflow('generate', opts)).toBe(0);
    const { reviewId } = JSON.parse(output);
    expect(await runWorkflow('generate', opts)).toBe(2);
    expect(await runWorkflow('check', opts)).toBe(1);
    await writeFile(opts.draft, excerpt + '\n');
    expect(await runWorkflow('approve', { ...opts, reviewId })).toBe(1);
    expect(await runWorkflow('review', opts)).toBe(0);
    const approval = { ...opts, reviewId: JSON.parse(output).reviewId };
    expect(
      await Promise.all([runWorkflow('approve', approval), runWorkflow('approve', approval)]),
    ).toEqual([0, 0]);
    const { revision } = JSON.parse(output);
    expect(await runWorkflow('approve', approval)).toBe(0);
    expect(JSON.parse(output).revision).toBe(revision);
    expect(await readdir(dirname(revision))).toEqual(['00000001.json']);
    expect(JSON.parse(await readFile(revision, 'utf8')).draft).toBe(excerpt + '\n');
    expect(await runWorkflow('check', opts)).toBe(0);
    await writeFile(opts.draft, 'Tokens must be replaced.');
    expect(await runWorkflow('check', opts)).toBe(1);
    await writeFile(revision, 'null');
    expect(await runWorkflow('check', opts)).toBe(2);
    const { fixture: _fixture, ...providerOpts } = opts;
    expect(await runWorkflow('generate', { ...providerOpts, provider: 'invalid' })).toBe(3);
  });
});
