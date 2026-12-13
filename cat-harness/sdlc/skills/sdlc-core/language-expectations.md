---
name: language-expectations
description: >
  What code in each language this harness uses must pass before it merges,
  which linter and formatter judge it, and which of their rules block today
  and which are reported and ratcheted. Covers TypeScript, Python, Rust, Lean,
  shell and GitHub workflows, with the data and build formats left to their
  existing gates. Read it before writing or reviewing code in a language you
  have not touched here, and when adding a lint rule or gate.
input: https://litlfred.github.io/bootstrap/v0/schemas/skills/shared/message.schema.json
output: https://litlfred.github.io/bootstrap/v0/schemas/skills/shared/message.schema.json
---

# Language expectations

Every language has a linter, and the linter's config file is the style guide
([`minimal-change`](minimal-change.md) §2). Run the configured linter and
formatter on the files you touched. Never reformat files you did not touch.

The rollout runs in three steps, and each rule below sits at one of them:

1. **Report.** The rule is counted, and nothing turns red.
2. **Must pass.** The rule is at 0 and a finding fails.
3. **Ratchet.** The rule has a committed count. A PR fails only when it
   raises that count, and the rule is promoted to must-pass once it reaches 0.

The counts are in the tools layer's `.github/lint-baseline.json`, measured by
`bun run cat lint:report`.

## What each language must meet

| Language | Tool and config | Must pass now | Reported, then ratcheted |
|---|---|---|---|
| TypeScript | eslint (the tools layer's `eslint.config.mjs`) and `tsc --noEmit` | Both, at 0 errors, on the platform layers. A folio opts in to the hard gate once its own count reaches 0. | A folio's eslint count, until it reaches 0. |
| Python | ruff, with the one shared `ruff.toml` of the tools layer | E9, F63, F7, F82, F401, F403 (the `select` in `ruff.toml`). | The rest of the classic set: E4, E7 and the rest of F. A folio triages its F821 (undefined name) first, then F401. `ruff format` applies to new files only. |
| Rust | clippy with `[workspace.lints]`, and rustfmt | The deny-by-default clippy lints, once a folio has fixed the errors it has today (qou had 8 on 2026-11-28). | Each crate moves to `-D warnings` once its warning count is 0. rustfmt is enforced per crate after a one-time format PR. |
| Lean | the sorry/axiom guard, `lake exe runLinter`, `lake exe lint-style`, lean-best-practices-lint | No new `sorry` or `axiom`, and no bare `import Mathlib` in `content/**` or `folio/*/lean/` (the index's `hygiene` job). | runLinter through an aggregator module that imports the whole library (a root module that imports nothing checks nothing), lint-style, and critical best-practice findings. Order: community libraries to 0 critical, then MathlibExt `docBlame` and `unusedArguments`, then `weak.linter.mathlibStandardSet`. |
| Shell | shellcheck | `shellcheck -S error`. | Warnings and below. |
| GitHub workflows | actionlint 1.7.12 or later, with a `.github/actionlint.yaml` per repository | All findings. Each ignore in the config is scoped to one workflow and gives its reason. | None. |
| JSON-LD, schemas, LaTeX, Markdown, Liquid, Gherkin, BPMN/DMN, translations | the existing build and `--check` gates | Those gates. | No new tool for now. |

## Where each check runs

- **Before a push.** `bun run cat precheck` runs on the files the push changed
  ([`prepare-merge`](prepare-merge.md) step 6). It runs ruff on `.py`,
  `shellcheck -S error` on `.sh`, actionlint on workflows, and
  `cargo fmt --check` on each touched crate. These checks are advisory while
  the rollout is at step 1. A tool that is not installed is skipped with a
  note.
- **In CI.** The code-quality gates process (`code-quality-gates.bpmn`,
  `Task_LintReport`) records the counts with `root:lint:report` on every layer
  PR. It never decides mergeability. TypeScript and the Python import rules
  are hard gates in their own tasks.
- **When you author a tool.** Step 5 of
  [`tool-authoring`](../../../skills/tools/folio-core/tool-authoring.md) lints
  and typechecks a new tool before it is declared done.

## Adding or promoting a rule

A rule becomes must-pass only when its count is 0 in every layer that runs it.
Promote it in the tool's config, for example ruff's `select`, in the same PR
that lowers the baseline count to 0. Never raise a baseline count to admit a
finding. Fix the finding, or add a scoped, commented ignore when the finding is
a false positive.
