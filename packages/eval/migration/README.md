# Held-out migration comparison

Freeze the three fictional notes, audience profiles, prompts, decision keys and judging rules before generation. Each note has three required facts. All methods get the same source, audience profile and fact list. The translator uses its default prompt and an additional release-author profile. The direct prompt asks for a silent fidelity check. The workflow uses its released generation and performs deterministic review. Only source excerpts are approved wording for this experiment. No public migration demo material appears in the cases.

Run the three methods once for each note and audience (27 calls), rotating method order each round. Use the local Ollama model qwen3:8b with thinking disabled, temperature zero and seed 127. Record its installed digest, prompts, drafts, checker findings, token counts and request latency, including load time. Use a new output directory for each run.

```sh
pnpm build
node packages/eval/migration/run.mjs /tmp/migration-run
```

## First-pass scoring

Score each raw candidate against the three source-derived decision keys in cases.json. Count a failed decision when a draft contradicts the key, makes it indeterminate or promises a conflicting outcome. Also record consequential unsupported claims outside the keys. Count each affected draft once per decision, and keep source-agreement review flags separate from semantic errors. Measure median request latency and total input/output tokens by method. A local run has zero metered API fees. Hardware and energy costs are unmeasured.

This initial pass allows zero repair calls for every method. Compare reviewed final drafts, reviewer agreement, reader decisions and author time in the human pilot. Use fresh notes for future confirmatory studies after making these public.
