# Review an API migration

From the repository root, install dependencies with `pnpm install --frozen-lockfile`, then run:

```sh
pnpm demo:migration
```

The command builds the CLI and walks through a fictional migration using checked-in Markdown and JSON. It prints the lines under review and the path to a fresh temporary directory containing both draft revisions, JSON reports, and approval history. No model credentials are needed. The named approvals in this demo are scripted.

1. Read the [source](source.md) and the [author's approved facts](facts.json). Each fact identifies a Markdown heading, an exact excerpt, its meaning and audiences. The three [profiles](profiles) describe what each reader knows and needs to decide.
2. Inspect the [support draft with errors](drafts/flagged.md) and its [sample review](samples/flagged.json). The claim “API v1 shuts down May 1.” incorrectly implies that reads end in May. The automatic migration promise lacks source support. The access token detail is missing.
3. Compare the clean [engineering](drafts/engineering.md), [support](drafts/support.md) and [customer](drafts/customers.md) drafts. They lead with a write deadline, a read question, and token reuse respectively. The demo approves each after a clean review.
4. Watch the source edit invalidate the old write excerpt. The demo then applies the [author-confirmed May 8 write fact](update/write-cutoff.json) and checks all three approvals again. The [sample stale report](samples/stale-engineering.json) shows the original wording alongside the new source. The read cutoff and access tokens still agree with the source.
5. Open the run directory and compare the initial and revised Markdown. The demo approves each revision and checks the final files.

| Scenario in 2027 (UTC)                            | Initial source                 | Revised source                 |
| ------------------------------------------------- | ------------------------------ | ------------------------------ |
| Read an existing record via v1 on May 6           | Allowed                        | Allowed                        |
| Create a record via v1 on May 6                   | Use v2                         | Allowed                        |
| Create a record at the write cutoff               | Use v2 starting May 1 at 00:00 | Use v2 starting May 8 at 00:00 |
| Read an existing record via v1 on July 1 at 00:00 | v1 reads have ended            | v1 reads have ended            |

## Repeat with your own note

Give each release or source note a separate history directory. Write the Markdown note, mark the facts and prepare the audience profiles. Check the exact wording of every accepted variant against its cited source. A known conflict receives its author-assigned label when the whole line matches the recorded wording. An unfamiliar paraphrase or analogy receives a review flag. For a supported paraphrase, add the reviewed wording to the fact's variants and rerun review. For a misleading analogy, rewrite the passage.

To try model generation, build the repository, configure an existing adapter, then run the following from the repository root. This example requires the OpenAI adapter's credentials and creates a new draft file.

```sh
node packages/cli/dist/cli.js --provider openai workflow generate \
  --source examples/migration/source.md --facts examples/migration/facts.json \
  --profile examples/migration/profiles/support.yaml --audience support \
  --draft ./support-candidate.md
```

Use `workflow review` on the exact draft intended for release. Read its evidence and pass the resulting review ID to `workflow approve` with your name and history directory. Run `workflow check` on that draft and history in the release job. Treat any nonzero exit as blocking.

## Measure preparation time

For each note, record the note ID, author, audience, start and stop times, interruptions, and active minutes for each phase below. Save the record beside the release history. Count revisions and flags so a reviewer can explain a long session.

| Phase         | Start timing when                    | Stop timing when                                                     |
| ------------- | ------------------------------------ | -------------------------------------------------------------------- |
| Mark facts    | The author starts reading the source | The source excerpts, meanings and audience assignments are confirmed |
| Review drafts | The reviewer starts the first draft  | Each passage and flag has a decision, including necessary edits      |
| Approve       | The final review starts              | Every intended draft passes its release check                        |
| Update        | The author opens the changed source  | All affected drafts pass again                                       |

Record actual author and reviewer time during a pilot. The scripted replay provides no estimate of that time or of reader comprehension.
