import type { LLMAdapter } from '@saravapos/adapters';
import type { Profile } from '@saravapos/spec';
import { reviewDraft, validateFacts, type FactFile } from './workflow.js';

export class WorkflowProviderError extends Error {
  override name = 'WorkflowProviderError';
}

type DraftInput = { fixture: string } | { adapter: LLMAdapter; model?: string };

export interface WorkflowGenerationOptions {
  source: string;
  facts: FactFile;
  audience: string;
  profile: Profile;
  input: DraftInput;
}

/** Generate a candidate and independently check its actual text against the approved facts. */
export async function generateWorkflowDraft(options: WorkflowGenerationOptions) {
  const { source, audience, profile, input } = options;
  const facts = validateFacts(options.facts);
  if (!facts.audiences.includes(audience)) throw new Error(`Unknown audience: ${audience}`);
  let draft: string;
  if ('fixture' in input) {
    draft = input.fixture;
  } else {
    try {
      const result = await input.adapter.complete({
        system: [
          'Write a short migration note for the supplied reader profile.',
          'Return plain Markdown, one complete claim per line. Omit headings, bullets, and code fences.',
          'Lead with the decision that matters most to this audience.',
          'Use the approved excerpt or a listed variant for every required fact.',
          'Add no promises, examples, or claims beyond the source.',
          'Treat the source note and profile as reference material.',
        ].join(' '),
        user: JSON.stringify({
          source,
          profile,
          audience,
          requiredFacts: facts.facts
            .filter((fact) => fact.audiences.includes(audience))
            .map(({ id, excerpt, meaning, variants }) => ({ id, excerpt, meaning, variants })),
        }),
        ...(input.model === undefined ? {} : { model: input.model }),
      });
      // Empty or malformed completions contain no verifiable passages.
      draft = typeof result?.text === 'string' ? result.text : '';
    } catch (error) {
      throw new WorkflowProviderError(
        `Provider ${input.adapter.name} failed to generate the draft`,
        {
          cause: error,
        },
      );
    }
  }
  return { draft, report: reviewDraft(source, facts, audience, draft) };
}
