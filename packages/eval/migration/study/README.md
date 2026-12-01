# Facilitating the migration study

Use this kit to measure how often a reader chooses the source-derived answer after reading an author-approved draft, and how much active author time each method requires. The six fictional policies cover permissions, exceptions, expiry, units and uncertainty. Each has three decision scenarios and a single follow-up change. The study uses the saved second-round model candidates. No inference service is required during sessions.

## Prepare a block

From the repository root, run the following with Python 3.9+ and the repository's Node and pnpm versions. Keep the session directory somewhere private and outside the checkout. The setup command creates the directory and refuses to replace it.

```sh
pnpm build
python3 packages/eval/migration/study/study.py setup /tmp/migration-pilot-01
```

Recruit **nine authors and nine different readers** for a complete block, three per audience in each group. Choose participants who routinely implement integrations, support users, or use the features described. Ask whether they have seen the notes, generation results or keys. Use participants unfamiliar with them. Explain the task and how anonymous answers and timings will be used, obtain consent, and let anyone stop. Use only the assigned participant codes; the facilitator keeps any contact details outside the study files.

In roster.csv, mark a code enrolled when the participant joins and withdrawn if they stop. Unassigned codes stay outside the denominators. A withdrawn code is excluded from analysis. Use `withdrawn-retain` only when the participant has explicitly agreed to keep their observations. Respect any request to delete their records.

Shuffle participant codes within each audience before handing them out. Each participant sees six different notes, twice per method. Every note appears once per method in each audience across its three participants. The script randomizes the assignment, note order and answer choices, saving the seed in facilitator.json. Add complete blocks with fresh seeds and new participants for replication. Nine per group is a logistics pilot; it does not establish a powered efficacy result.

## Time author work

Assign each author only their six task folders in numeric order. Give everyone the same editing rights and time budget, and have them work one task at a time. Run initial reviews in the first session and updates in a separate session. Withhold the update folders until then. Authors use the same source, reader information, fact ledger and frozen candidate for their assigned method. They mark facts independently before opening the reference ledger. The workflow arm also receives its checker and approval history. Authors see their own method; readers and decision scorers receive no method labels.

Start the timer before reading the materials in each phase. In a second terminal or editor, work in the specified task folder. A facilitator with access to this checkout can run:

```sh
python3 packages/eval/migration/study/author.py /tmp/migration-pilot-01/authors/A01/A01-01 initial
python3 packages/eval/migration/study/author.py /tmp/migration-pilot-01/authors/A01/A01-01 update
```

The timer records active work and pauses separately and excludes automated validation after the author enters `done`. Use `p` for interruptions. Record meetings, extra help, abandoned tasks or interrupted timer processes in a facilitator log. If a timer crashes during a phase, flag that observation as incomplete in the analysis; a restarted phase alone understates time. Name any exclusions in the report. Pre-generated candidates keep generation wait outside the timing. These sessions measure marking and verification, editing, approval and reapproval for one audience. They exclude model runtime and initial creation of the study's source policies.

During review, edit final.md. A workflow reviewer may add a human-verified paraphrase to the corresponding fact's variants. Preserve the frozen source, facts, applicability and conflicts. The timer saves evidence reports and runs the real approval and release check for workflow drafts. The author explicitly signs off in every arm. The update stage starts from the signed initial draft. Each phase's signoff.json binds the reviewed bytes to the active time. Keep both draft versions and the author's marks.

## Run blinded reader sessions

After all initial sign-offs, generate the reader packets exactly once:

```sh
python3 packages/eval/migration/study/study.py readers /tmp/migration-pilot-01
```

Give each reader **only their coded folder** from readers/. Withhold the repository, source notes, author files and facilitator.json. The reader sees one approved initial note at a time, can refer back to it, and records A, B or C for each question in its CSV. Use the supplied task order. Leave a blank for a skipped response. Avoid coaching and withhold scores until collection closes. Return the CSVs to their original paths. If participants volunteer comments, record them separately. The update measures author effort; the reader questions concern the initial version.

## Analyze

```sh
python3 packages/eval/migration/study/study.py summarize /tmp/migration-pilot-01 > /tmp/migration-pilot-01/results.json
```

The report includes each anonymous observation and raw counts per method and audience. Primary decision accuracy is correct / assigned, including blanks as misses. Also report correct / answered, unanswered counts, recruitment and withdrawals. Use the assigned denominator for enrolled participants and report unfilled slots separately when a block is incomplete. For author time, compare median active initial minutes and update minutes separately. Include completed counts with each median. Timing files retain individual phase durations and pauses. Results before enrollment or collection are administrative counts and must never be presented as human outcomes.

Compare methods within audience and report differences by note, including missed cases. Decisions from one person or repeated versions of one note are correlated. For the first block, publish raw counts and describe uncertainty; a larger trial should specify a sample size using the pilot's between-author, between-reader and between-note variation. Have two independent reviewers score final drafts for critical factual errors separately from reader responses and reconcile disagreements. The pilot targets are at least as accurate reader decisions, lower median initial author review time, and at least 50% fewer critical errors than the strong prompt.

## Independent factual review

After the intended initial sign-offs, create a snapshot with `python3 packages/eval/migration/study/fidelity.py packet SESSION initial`. Repeat separately for the update phase. Record the eligible signed draft count and any incomplete assignments. Give one independent reviewer only the first folder and the other only the second. Keep the code key with the facilitator. Reviewers who helped generate or edit the drafts should sit out this assessment.

Return each completed file under its original filename in its assigned reviewer folder. Keep the opaque form ID intact so the facilitator can detect a copied or misplaced response.

Each reviewer compares the draft with the supplied policy. For every distinct factual error add one object to findings, using the fields below. Record one primary category per error. Count an error as critical when it could change a reader’s release decision. For an omission use an empty passage and identify the missing condition in the reason. For an added promise quote the source passage that defines the actual limits. Leave findings empty for a clean draft. Set complete to true after reviewing the whole draft.

```json
{
  "category": "certainty",
  "critical": true,
  "source": "exact source excerpt",
  "passage": "exact draft excerpt",
  "reason": "Explain which decision could change."
}
```

The categories are date_or_quantity, scope, exception, certainty and unsupported_claim. Rate style separately. Once both reviews are complete, run `python3 packages/eval/migration/study/fidelity.py compare SESSION initial` to get the paired findings. Resolve differences while the method labels are still hidden. Save one agreed finding per distinct error, keep both original judgments, then use key.json and facilitator.json to group the agreed counts by method and audience. Report critical errors and drafts reviewed in each group. A paired report contains sensitive excerpts and stays with the facilitator. On withdrawal, retrieve or remove distributed copies as required by the participant's consent.
