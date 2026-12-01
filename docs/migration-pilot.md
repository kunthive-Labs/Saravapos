# Migration review pilot

The public fixture exercises the release check. To measure reader understanding, use held-out notes with different deadlines, permissions, exceptions and uncertainty. Exclude the public migration from training examples and evaluation. Freeze the sources, audience profiles, required facts, model version, generation settings and scoring rules before running the comparison.

## Compare three ways to prepare the same release

Give each method the same source, audience information and fact list, including when the facts are supplied as part of the input to the existing translator. Run the existing translator, a strong direct prompt that asks the model to preserve every applicable fact and check added claims, and the review workflow. Record the exact prompts and amendments, model calls, token use, cost and elapsed time. Give authors the same opportunity to repair each method’s drafts. Rotate author assignment and method order across notes to reduce familiarity effects.

Two independent reviewers, blinded to method, annotate each final draft against the source. Count wrong dates or quantities, altered scope, lost exceptions, changed certainty and unsupported promises. Define a critical error as one that could change the answer to a release decision. Reconcile disagreements and publish raw counts and denominators by method and audience. Keep style ratings separate.

For the checker, record each flagged passage and each human-identified error. Report correct passages flagged, actual errors caught and actual errors missed. Repeat with deliberately altered passages and publish that result separately. Natural generation errors and seeded errors answer different questions.

## Ask readers to make decisions

Recruit engineers, support staff and customers who fit the profiles. Randomize which method a reader sees for each held-out note and hide the method name. Ask them to decide what they could do in scenarios absent from the text. Prepare the answer key from the source before viewing the drafts. Include boundary times and exceptions. Report correct decisions over attempted decisions per audience, with sample sizes and uncertainty.

## Record author effort and repeat use

For each note, time active work from first reading through approval, including marking excerpts, writing approved paraphrases, checking flags, repairs and sign-off. Start a new timer for the source update and stop on reapproval. Pause during interruptions. Keep provider wait time separately. A team can append one row per session to its own worksheet:

| Note / cycle | Method | Audience | Mark facts (min) | Review flags and edit (min) | Sign off (min) | Update through reapproval (min) | Calls / cost / latency | Errors caught before release |
| ------------ | ------ | -------- | ---------------- | --------------------------- | -------------- | ------------------------------- | ---------------------- | ---------------------------- |

Report medians and raw observations. Target at least 50% fewer critical errors than the direct prompt, reader decisions at least as accurate, and lower median author review time. If baseline errors are too rare, expand the held-out set or report the comparison as inconclusive. Publish missed cases alongside improvements. Track whether three teams voluntarily reuse the workflow across two release cycles, including what they edit and which stage takes the longest. The fixture supplies no measurements for these targets.

The [first held-out run](../packages/eval/migration/RESULTS.md) reports first-draft decisions, local model usage, seeded mutations and a checker regression exposed by Markdown formatting.

The [second held-out comparison](../packages/eval/migration/round-02.md) covers six additional policies. Use the [facilitator guide](../packages/eval/migration/study/README.md) to prepare balanced author assignments, collect sign-offs and timings, distribute blinded reader tasks and score decisions.
