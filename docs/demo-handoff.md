# Presenting Saravapos 0.2.0

**Can a support rep tell a customer what still works on May 6?** That is the question to open with. A migration note that says “API v1 shuts down May 1” sounds decisive, but it gives the wrong answer about reading an existing record. Saravapos shows the source passage behind each claim and points a reviewer back to the affected wording when policy changes.

## Five-minute demo

Use a repository checkout, Node 20 or later, and pnpm 10.33.4. Before the presentation, run `pnpm install --frozen-lockfile` from the repository root. For the live demo, run:

```sh
pnpm demo:migration
```

The command builds the CLI, replays checked-in candidates and uses scripted approvals. It needs no provider credentials. It prints a fresh run directory containing the Markdown drafts, evidence reports and both approval revisions. For a screen-share without a terminal, open the linked exhibits below in order.

| Time | Show                                                                                                                                                                            | Ask or explain                                                                                                                                                                                       |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0:00 | [Authoritative source note](../examples/migration/source.md)                                                                                                                    | “On May 6, 2027, can I read an existing record on v1? Can I create a new one?” Reads still work. New writes require v2. Existing tokens work with v2.                                                |
| 0:45 | [Engineering](../examples/migration/drafts/engineering.md), [support](../examples/migration/drafts/support.md) and [customer](../examples/migration/drafts/customers.md) drafts | Read only the first line of each. The same policy leads with the write cutover, the read question or token reuse, depending on the audience.                                                         |
| 1:30 | [Flagged support draft](../examples/migration/drafts/flagged.md) and its [evidence report](../examples/migration/samples/flagged.json)                                          | Point to draft line 3 and source line 9. The shutdown claim implies reads end in May. The report also locates an unsupported promise of automatic migration and identifies the missing token detail. |
| 2:45 | [Confirmed May 8 update](../examples/migration/update/write-cutoff.json) and [stale engineering report](../examples/migration/samples/stale-engineering.json)                   | Ask the May 6 questions again. A new v1 write is now allowed that day. The July read cutoff and token guidance still hold. All three previously approved drafts have old write wording to review.    |
| 4:00 | [Engineering revision](#engineering-revision) or the final CLI line and run directory                                                                                           | Show “All three revised drafts passed their release check.” Open initial/engineering.md and revised/engineering.md side by side. The history directory preserves both sign-offs.                     |
| 4:45 | [Pilot invitation](https://github.com/kunthive-Labs/Saravapos/issues/7)                                                                                                         | Close with the question the software cannot answer on its own: do intended readers make better decisions, and how much author time does review take?                                                 |

### Engineering revision

The demo produced these opening lines for the engineering draft. All three audiences passed the release check after scripted reapproval.

| Revision | Write policy shown to engineers                                                                               |
| -------- | ------------------------------------------------------------------------------------------------------------- |
| Initial  | For new writes, API v1 is allowed before May 1, 2027 at 00:00 UTC. At that instant and afterward, use API v2. |
| Revised  | For new writes, API v1 is allowed before May 8, 2027 at 00:00 UTC. At that instant and afterward, use API v2. |

## What shipped on main

| Work                                                                                                                                                                                                                                    | Where to inspect it                                                                                                                                                               |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Opt-in SDK and CLI generation, passage review, named approval and release checks. Stable fact IDs and exact evidence link each draft to its source. The existing translator and schema 0.1 profiles remain available.                   | [Milestone PR #4](https://github.com/kunthive-Labs/Saravapos/pull/4) · [SDK usage](../packages/sdk/README.md) · [CLI usage and exit codes](../packages/cli/README.md)             |
| First held-out comparison, reproducible prompts and responses, seeded errors and replay. A fix for Markdown line-break spaces preserved exact evidence and approval identity.                                                           | [Comparison PR #5](https://github.com/kunthive-Labs/Saravapos/pull/5) · [Round one results](../packages/eval/migration/RESULTS.md)                                                |
| Six additional held-out notes, balanced assignments, author timing through sign-off and reapproval, and blinded reader decisions. Automated checks are excluded from active author time; withdrawal handling follows retention consent. | [Study PR #6](https://github.com/kunthive-Labs/Saravapos/pull/6) · [Facilitator guide](../packages/eval/migration/study/README.md)                                                |
| Public recruitment for nine authors and nine different readers across engineering, support and customers. The README links directly to the opt-in issue. An hourly enrollment check processes replies while recruitment is open.        | [Recruitment issue](https://github.com/kunthive-Labs/Saravapos/issues/7) · [README PR #8](https://github.com/kunthive-Labs/Saravapos/pull/8)                                      |
| Two independent factual reviewers can annotate signed drafts with method labels hidden. Each form is bound to its assignment and packet creation can be retried after a write failure.                                                  | [Review tooling PR #9](https://github.com/kunthive-Labs/Saravapos/pull/9) · [Independent review procedure](../packages/eval/migration/study/README.md#independent-factual-review) |

## Evidence to cite if asked

Both experiments used the same local Qwen3 8B model for the current translator, a strong direct prompt and the review workflow. One AI assistant assessed which decisions each first draft supported. The denominator below counts decision scenarios across all audience drafts for one method.

| Held-out run              | Generated drafts across methods | Translator | Direct prompt | Workflow |
| ------------------------- | ------------------------------: | ---------: | ------------: | -------: |
| Three migration notes     |                              27 |      23/27 |         24/27 |    27/27 |
| Six fresh migration notes |                              54 |      51/54 |         52/54 |    52/54 |

The first run exposed false flags from Markdown formatting. In the second run the workflow tied the direct prompt on decisions. Its checker flagged the engineering snapshot draft containing both workflow misses, along with three workflow drafts on which the scorer found no semantic problem. The checker measures agreement with author-approved wording; a reviewer still judges equivalence, exceptions and certainty. [First-run evidence](../packages/eval/migration/RESULTS.md) · [Second-run evidence](../packages/eval/migration/round-02.md)

## Readiness at handoff

**Ready to demonstrate from a local checkout.** On December 1, 2026, revision `f837361` was rehearsed from a clean source tree with a frozen install. Build, fixture demo, typecheck, lint, formatting, compiled CLI smoke and release metadata verification passed. All 208 repository tests and both Python study tests passed. Release verification confirmed matching 0.2.0 package metadata and CLI version.

**Human validation remains open.** At handoff the recruitment issue was open with zero replies. Reader decision accuracy, median active author time, and repeat use across teams remain unmeasured. The study rehearsal used synthetic responses. Keep participant codes, private rosters, individual timings, and signed participant drafts out of a public demo. The public fixture uses fictional material throughout.

**Release scope.** These checks support the local demo and supervised pilot. Broad production use and any npm release decision remain separate milestones. For a team trial, run the CLI release check against each intended audience’s actual draft and review history. Treat a nonzero status as blocking, inspect the reported passage or input error, and have the responsible person approve revised content. [Checkout walkthrough and optional live-provider path](../examples/migration/README.md) · [Release verification](../CONTRIBUTING.md#release-verification) · [Pilot success criteria](migration-pilot.md)
