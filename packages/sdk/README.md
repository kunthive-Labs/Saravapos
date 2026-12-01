# @saravapos/sdk

Saravapos SDK: load profiles, rewrite text between worldviews.

## Install

```bash
pnpm add @saravapos/sdk @saravapos/adapters
```

## Usage

```ts
import { loadProfile, translate } from '@saravapos/sdk';
import { resolveAdapter } from '@saravapos/adapters';

const from = await loadProfile('./profiles/chess-expert.yaml');
const to = await loadProfile('./profiles/f1-fan.yaml');
const adapter = resolveAdapter('anthropic'); // reads ANTHROPIC_API_KEY

const out = await translate({
  text: 'I sacrificed a pawn for positional advantage.',
  from,
  to,
  adapter,
});

console.log(out);
```

`translate` accepts optional `model` and `temperature` overrides.

## Prompt strategies

`translate` builds its prompt from a named **strategy**. Pass `strategy` (a name or a
custom `PromptStrategy` object) to switch; the default is `baseline`.

```ts
await translate({ text, from, to, adapter, strategy: 'dynamicAnalogy' });
```

| Strategy         | What it does                                                               |
| ---------------- | -------------------------------------------------------------------------- |
| `baseline`       | The original v0 prompt: profile descriptions + translation rules.          |
| `structured`     | Sectioned system prompt (role / profiles / contract / checklist / output). |
| `fewShot`        | `structured` plus two worked, domain-neutral examples.                     |
| `plainLanguage`  | `structured` plus an aggressive jargon-strip + everyday-analogy directive. |
| `planned`        | `structured` plus a private plan-then-write method.                        |
| `analogyFirst`   | `structured` plus a directive to lean on the target's analogy bank.        |
| `dynamicAnalogy` | `structured` plus only the analogy-bank entries **relevant to the input**. |

### Dynamic analogy injection

`dynamicAnalogy` is input-aware. Instead of dumping the whole analogy bank, it extracts the
input text's salient concepts, matches them against both profiles' `analogy_bank` entries, and
injects only the entries that actually apply — narrowing the model's attention to the metaphors
that fit this specific text. Matching is fully deterministic and needs no LLM call. With the
example above it surfaces the chess→F1 mappings for "pawn sacrifice" and "positional advantage"
while leaving unrelated entries out.

To choose a strategy by measured quality, see the `eval compare` A/B harness and the
prompt-tuning loop in [`CONTRIBUTING.md`](../../CONTRIBUTING.md#evals).

See `examples/basic.ts` for a runnable end-to-end script.

## Review a migration draft

The opt-in workflow accepts a Markdown source, a version 1 JSON fact file and a schema 0.1 audience profile. From the repository root, this example generates a support candidate using the same provider adapter as `translate`:

```ts
import { readFile } from 'node:fs/promises';
import { resolveAdapter } from '@saravapos/adapters';
import { generateWorkflowDraft, loadProfile, validateFacts } from '@saravapos/sdk';

const dir = 'examples/migration';
const source = await readFile(dir + '/source.md', 'utf8');
const facts = validateFacts(JSON.parse(await readFile(dir + '/facts.json', 'utf8')));
const profile = await loadProfile(dir + '/profiles/support.yaml');
const { draft, report } = await generateWorkflowDraft({
  source,
  facts,
  profile,
  audience: 'support',
  input: { adapter: resolveAdapter('ollama') },
});
console.log(draft, report.items);
```

Pass `input: { fixture: markdown }` to replay an existing candidate without credentials. Each review item identifies the fact and quotes available source and draft lines. A reviewer can repair a candidate and call `reviewDraft(source, facts, audience, draft)` again. After a human accepts the passages, `approveDraft(source, facts, audience, draft, reviewer)` returns the approval snapshot to persist. Pass that snapshot to `checkApproval(source, facts, audience, draft, approval)` to check a subsequent revision. The CLI manages the on-disk history for this sequence.
