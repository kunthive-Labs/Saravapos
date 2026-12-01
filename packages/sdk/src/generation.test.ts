import { describe, expect, it, vi } from 'vitest';
import type { CompletionOptions } from '@saravapos/adapters';
import {
  generateWorkflowDraft,
  WorkflowProviderError,
  type WorkflowGenerationOptions,
} from './generation.js';

const excerpt = 'Existing tokens remain valid.';
const options: Omit<WorkflowGenerationOptions, 'input'> = {
  source: '## Tokens\n' + excerpt,
  facts: {
    version: 1,
    audiences: ['engineering', 'support'],
    facts: [
      { id: 'tokens', anchor: '## Tokens', excerpt, meaning: excerpt, audiences: ['support'] },
    ],
  },
  audience: 'support',
  profile: {
    schema_version: '0.1',
    identity: { display_name: 'Support', region: 'Global', languages: ['en'] },
  },
};

describe('workflow candidate generation', () => {
  it('replays the same Markdown offline and checks it independently', async () => {
    const result = await generateWorkflowDraft({ ...options, input: { fixture: excerpt } });
    expect(result).toMatchObject({ draft: excerpt, report: { ok: true } });
  });

  it('sends the approved source, reader profile and required facts to the requested adapter', async () => {
    const complete = vi.fn(async (_request: CompletionOptions) => ({
      text: excerpt,
      model: 'fixture',
      provider: 'test',
    }));
    const adapter = { complete, name: 'test', defaultModel: 'default' };
    const result = await generateWorkflowDraft({
      ...options,
      input: { adapter, model: 'fixture' },
    });
    expect(result.report.ok).toBe(true);
    const request = complete.mock.calls[0]![0];
    expect(request.model).toBe('fixture');
    expect(JSON.parse(request.user)).toMatchObject({
      source: options.source,
      profile: options.profile,
      audience: options.audience,
      requiredFacts: [{ id: 'tokens', excerpt, meaning: excerpt }],
    });
    complete.mockResolvedValueOnce({ text: '', model: 'fixture', provider: 'test' });
    expect((await generateWorkflowDraft({ ...options, input: { adapter } })).report.ok).toBe(false);
    complete.mockRejectedValueOnce(new Error('timeout'));
    await expect(generateWorkflowDraft({ ...options, input: { adapter } })).rejects.toBeInstanceOf(
      WorkflowProviderError,
    );
    await expect(
      generateWorkflowDraft({ ...options, audience: 'unknown', input: { adapter } }),
    ).rejects.toThrow('Unknown audience');
    expect(complete).toHaveBeenCalledTimes(3);
  });
});
