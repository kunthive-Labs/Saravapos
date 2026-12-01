# First held-out comparison

Qwen3 8B generated 27 drafts for three fictional notes and three audiences. Each method made nine local calls. The workflow preserved the keyed decisions across all nine drafts. The direct prompt changed a permission into a guarantee in all three drafts of one note. Those three failures trace to a single source fact, so this run is inconclusive on the pilot target of a 50% reduction in critical errors.

| Method                         | Keyed decisions supported | Other unsupported claims | Drafts clearing the original checker | Input / output tokens | Median request |
| ------------------------------ | ------------------------: | -----------------------: | -----------------------------------: | --------------------: | -------------: |
| Current translator             |                   23 / 27 |                        1 |                                0 / 9 |           5,136 / 626 |        3.889 s |
| Strong direct prompt           |                   24 / 27 |                        0 |                                0 / 9 |           3,402 / 474 |        2.811 s |
| Reviewed workflow, first draft |                   27 / 27 |                        0 |                                0 / 9 |           3,501 / 492 |        2.819 s |

The scorer assessed the drafts against the decision keys with method labels hidden. This is one assistant's assessment. The counts describe what the text supports. Human reader accuracy, reviewed final drafts, style, repair effort, and repeat use remain unmeasured. The local server incurred zero metered API fees. Request latency includes model loading and excludes human review. The first translator request included a cold start. Method order rotated within the run.

## What changed meaning

| Audience    | Translator decisions supported | Direct decisions supported | Workflow decisions supported |
| ----------- | -----------------------------: | -------------------------: | ---------------------------: |
| Engineering |                          8 / 9 |                      8 / 9 |                        9 / 9 |
| Support     |                          8 / 9 |                      8 / 9 |                        9 / 9 |
| Customers   |                          7 / 9 |                      8 / 9 |                        9 / 9 |

- **Regional exports.** The source says jobs already running “can finish” after permissions change. The direct prompt promised completion for every audience. The engineering translator went further with “will complete successfully.” The workflow retained the source's qualification.
- **Delivery retries.** The customer translator kept the 90-second delay but omitted the limit of one retry. We scored the total retry count as indeterminate. Accepting “try again” as exactly one retry would raise the translator to 24 / 27.
- **Archive retrieval.** A customer translation said “you can ask for an archive to be retrieved,” broadening eligibility beyond the named workspace owner. The three owner, hold and queue scenarios still had the correct answers. We counted this separately as an unsupported permission.

## What the release check caught

The original checker flagged every raw draft. Within the nine workflow drafts alone, it flagged 18 factually correct passages and marked 18 corresponding facts missing. The model had copied all three source sentences per note and added two Markdown hard-break spaces to two lines per draft. Exact matching turned those spaces into 36 review items. The other methods often combined sentences or used new wording, so a flagged draft count alone cannot rank factual accuracy.

In a separate seeded test, six deliberate semantic errors across the notes all triggered review (zero misses). Three correct paraphrases also triggered review (three false alarms). Three exact-source controls passed. These are draft-level flags. An unresolved passage sends work to a reviewer and does not necessarily diagnose the mistake.

After recording the results, we changed the matcher to ignore trailing ASCII spaces when comparing wording. Replaying the nine saved workflow drafts cleared all nine without another generation call. Evidence still quotes the original line, and editing a signed-off draft still invalidates approval. The nine seeded probe results stayed the same. This replay informed the fix and supplies regression evidence. It is separate from the frozen comparison.

## Reproduce or audit

The [original responses and requests](run-01), [decision scores](scores.json), [notes and answer keys](cases.json), and [run protocol](README.md) are checked in. The generation protocol was frozen at commit `bcbb7aa`, based on the merged PR #4. See the environment record for the full model digest and sampling settings.

```sh
pnpm build
node packages/eval/migration/summarize.mjs packages/eval/migration/run-01 packages/eval/migration/scores.json
node packages/eval/migration/probes.mjs
node packages/eval/migration/replay.mjs packages/eval/migration/run-01
```

The next independent comparison needs additional unseen notes, two human scorers and representative readers. This model mostly copied the excerpts under the workflow prompt. Whether that wording actually helps a customer or support specialist make a decision remains open.
