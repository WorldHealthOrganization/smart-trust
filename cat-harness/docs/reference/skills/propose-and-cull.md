---
layout: default
generated: scripts/gen-schema-docs.ts — do not hand-edit; edit the schema
title: Propose and Cull
parent: Skill schema reference
---

# Propose and Cull

> Skill id: `propose-and-cull`

_Generated from JSON Schema — do not edit by hand. Run `bun run cat-harness-tools/scripts/gen-schema-docs.ts`._

## Input

One step that needs an output: the skill that proposes it, the culls that decide whether it is kept, and the repair budget. Declaring the culls before proposing is what makes the outcome checkable afterwards.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `step` | string | **yes** | The process step this run serves (BPMN node id, e.g. A_Draft), or the request text when no process applies. (minLength: 1) |
| `skill` | object | **yes** |  |
| `culls` | array<object> | **yes** | Every check whose verdict can keep or reject the proposal. An empty list is refused: a step with no cull accepts everything, which is a vacuous gate. |
| `repairBudget` | integer | **yes** | How many repair rounds are allowed before the person decides. Bounded, so a cull nothing can pass costs a known amount rather than looping. (min: 0) |
| `personRequired` | boolean | no | True when the calling step is relaxable="false": the person decides even if every gate passes. (default: `false`) |

### `skill`

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | string | **yes** | The skill that proposes. (minLength: 1) |
| `chosenBy` | `"diagram"` \| `"decision-table"` \| `"agent-classification"` \| `"person"` | **yes** | Who chose it: the BPMN step's skill ref, a DMN-backed gateway, the agent classifying a request with no process, or the person when two skills fit or none does (methodology §3). |
| `reason` | string | no | Required in practice when chosenBy is agent-classification: which request class matched. |

### `culls[]`

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | string | **yes** | The criterion, gate or check id (e.g. a block-qa criterion, a platform gate, lean-build). (minLength: 1) |
| `kind` | `"script"` \| `"gate"` \| `"ratchet"` \| `"independent-check"` \| `"judgement"` | **yes** | script: a QA criterion with a script reviewer; gate: a platform or pre-push gate; ratchet: compared with a baseline that may only shrink; independent-check: an untainted checker; judgement: a person or adjudicator, where no function exists. |
| `required` | boolean | **yes** | Whether a missing verdict for this cull counts as a fail. |


[Raw schema](https://github.com/litlfred/cat-harness/blob/main/schemas/skills/propose-and-cull/input.schema.json){: data-fa-link="source" data-src="schemas/skills/propose-and-cull/input.schema.json" data-repo="litlfred/cat-harness" } · [✎ Edit](https://github.com/litlfred/cat-harness/edit/main/schemas/skills/propose-and-cull/input.schema.json){: .fa-edit-source data-fa-link="edit" data-src="schemas/skills/propose-and-cull/input.schema.json" data-repo="litlfred/cat-harness" }

## Output

What was proposed, one verdict per declared cull, and the facts the outcome gateway (decisions/cull-outcome.dmn) reads. The outcome is computed from the facts, never written by the producer.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `proposal` | object | **yes** |  |
| `verdicts` | array<object> | **yes** | One entry per declared cull, in the order run. |
| `facts` | object | **yes** | The decision-table inputs, derived from the verdicts and the input. |
| `round` | integer | **yes** | Repair rounds spent so far. (min: 0) |
| `stagingLinks` | any | no | When the question asks the person to look at changed pages: the staging preview, one deep link per changed page with the same page on main, shown in the chat copy. When there is no preview, say so in `missing`. Rule: cat-harness skills/authoring/content-lifecycle/feedback-deep-links.md. |

### `proposal`

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `ref` | string | **yes** | Where the proposal is: a path, commit, PR or bean. (minLength: 1) |
| `sha256` | string | **yes** | Hash of the proposal the verdicts saw. Edit the proposal and every verdict goes stale. (pattern: `^[0-9a-f]{12,64}$`) |

### `verdicts[]`

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `cull` | string | **yes** | minLength: 1 |
| `verdict` | `"pass"` \| `"fail"` \| `"warn"` \| `"n/a"` \| `"could-not-decide"` | **yes** | pass/fail/warn/n/a as in block-qa; could-not-decide when the check could not run, examined nothing, or reviewers disagree. could-not-decide is never a pass. |
| `by` | string | **yes** | Who or what wrote the verdict. Must not be the producer of the proposal. (minLength: 1) |
| `findings` | string | no | What failed or could not be decided, for the repair step to read. |

### `facts`

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `personRequired` | `"yes"` \| `"no"` | **yes** |  |
| `undecided` | `"yes"` \| `"no"` | **yes** |  |
| `failed` | `"yes"` \| `"no"` | **yes** |  |
| `repairsLeft` | `"yes"` \| `"no"` | **yes** |  |


[Raw schema](https://github.com/litlfred/cat-harness/blob/main/schemas/skills/propose-and-cull/output.schema.json){: data-fa-link="source" data-src="schemas/skills/propose-and-cull/output.schema.json" data-repo="litlfred/cat-harness" } · [✎ Edit](https://github.com/litlfred/cat-harness/edit/main/schemas/skills/propose-and-cull/output.schema.json){: .fa-edit-source data-fa-link="edit" data-src="schemas/skills/propose-and-cull/output.schema.json" data-repo="litlfred/cat-harness" }
