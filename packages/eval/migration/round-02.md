# Second held-out round

Freeze six new fictional notes, three keyed scenarios per note, distractors and a one-fact update before generation. Only the initial source and fact list go to the model. Use the first round’s three methods, audience profiles, seed, model, settings and zero repairs. Analyze this batch separately because its checker includes the Markdown fix. Score each first draft against the established decision rubric with method names hidden. Record unsupported claims separately; the unit of comparison is a note, with three correlated audience drafts.

For the human pilot, finish author reviews before testing readers. Each author and reader sees each note once, with methods balanced across participants within each audience. The reader outcome is correct responses over all assigned decisions; report unanswered decisions separately. The author outcomes are active minutes from source setup to sign-off and from receipt of a changed source to reapproval. Record timed phases, interruptions and provider waits separately. Keep raw observations, report medians per method and audience, and identify incomplete assignments.

## Observed results

The run used the same Qwen3 8B digest and generation settings as round one, with 18 local calls per method and zero metered API fees. Six notes × three audiences × three questions gave 54 scored decisions per method. One assistant assessed the frozen cases using copies of drafts with method labels hidden. Formatting sometimes suggested the method. A decision counts as supported when the candidate supplies a determinate, source-consistent answer.

| First-draft measure                                         |     Translator | Direct prompt |      Workflow |
| ----------------------------------------------------------- | -------------: | ------------: | ------------: |
| Supported decisions                                         |        51 / 54 |       52 / 54 |       52 / 54 |
| Other consequential unsupported claims (scorer annotations) |              8 |             5 |             0 |
| Drafts clearing the checker                                 |         0 / 18 |        0 / 18 |       14 / 18 |
| Input / output tokens                                       | 10,392 / 1,535 | 6,924 / 1,356 | 7,122 / 1,037 |
| Median request time, including model load                   |        4.052 s |       3.195 s |       2.859 s |

All seven missed decisions occurred in engineering drafts, where the counts were 15/18 for the translator and 16/18 for both other methods. Each method scored 18/18 on the support scenarios and 18/18 on the customer scenarios. Additional unsupported claims include permissions generalized from a specific role to an unspecified user and rollout dates invented by a candidate. These counts depend on the wording judgment of one scorer.

The engineering workflow draft turned the snapshot age limit into advice to “prioritize checking” and made continuation conditional on satisfying the age requirement. The direct prompt omitted the next-invoice rule and left withdrawal after acceptance unresolved. The engineering translator introduced an integration-code requirement and a configurable delivery retry in the report-routing note. Both change what the reader could reasonably infer. See [per-draft reasons](scores-02.json).

The checker flagged the workflow draft with the two snapshot misses. It also flagged three workflow drafts on which the scorer found no semantic problem. For the translator and direct prompt it flagged every draft, including many correct answers. All three methods were evaluated on the same first-draft terms and received zero repair calls. The workflow tied the direct prompt on decisions here; the earlier batch's lead did not repeat. Neither batch provides a human comprehension or labor measurement.

The [run directory](run-02) contains all requests, candidates, reports, token counts and timings. The cases and outcomes were frozen at commit `48a62d0`. To audit the saved results:

```sh
node packages/eval/migration/summarize.mjs packages/eval/migration/run-02 packages/eval/migration/scores-02.json packages/eval/migration/cases-02.json
```

The [facilitator guide](study/README.md) includes the author timer, sign-off process, blind reader packets and scoring procedure. The offline rehearsal uses synthetic responses; recruitment and human data collection are pending.
