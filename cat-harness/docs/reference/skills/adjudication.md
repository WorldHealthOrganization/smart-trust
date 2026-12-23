---
layout: default
generated: scripts/gen-schema-docs.ts — do not hand-edit; edit the schema
title: Adjudication
parent: Skill schema reference
---

# Adjudication

> Skill id: `adjudication`

_Generated from JSON Schema — do not edit by hand. Run `bun run cat-harness-tools/scripts/gen-schema-docs.ts`._

## Input

What an adjudicator is given: the subject and criterion, each provider's finding, and the QA report of every mechanical check that applies. The checks must have RUN, not passed: a failing check is often why the case is here. The artefact itself is not an input; the adjudicator never sees it (untainted-verification). Owner, 2026-12-04: 'mechanical checks need to be run (not passed) before adjudication. qa given to adjudication as part of review' (req:propose-and-cull#checks-before-adjudication).

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `subject` | string | **yes** | What is being adjudicated, by reference (block label, file path, PR), never by content. (minLength: 1) |
| `criterion` | string | **yes** | The criterion whose entries disagree. (minLength: 1) |
| `subjectHash` | string | no | The field_hash of the subject version the findings and QA report were made against. A dispensation is scoped to it. |
| `findings` | array<object> | **yes** | Each feedback provider's finding, with what it read. |
| `qaReport` | object | **yes** | The mechanical QA report, run before adjudication. Every applicable check appears with its verdict, failures included. Required, and its checks list may not be empty: an adjudication with no QA report is a judgement made without the facts the mechanism had. |
| `clarifications` | array<object> | no | Answers already given by the author or editor through Process_Clarification, about intent only. |

### `findings[]`

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `provider` | string | **yes** | minLength: 1 |
| `providerKind` | `"script"` \| `"agent"` \| `"person"` | no |  |
| `verdict` | `"pass"` \| `"fail"` \| `"warn"` \| `"n/a"` | **yes** |  |
| `detail` | string | no |  |
| `read` | string | **yes** | The evidence the provider looked at, so a real disagreement can be told from two readings of different versions. (minLength: 1) |

### `qaReport`

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `checks` | array<object> | **yes** |  |
| `location` | string | no | Where the full report lives (a .qa.json sidecar or a gate log). |

#### `qaReport.checks[]`

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | string | **yes** | Criterion, gate or script id. (minLength: 1) |
| `verdict` | `"pass"` \| `"fail"` \| `"warn"` \| `"n/a"` \| `"could-not-run"` | **yes** | could-not-run is recorded, never dropped and never read as a pass. |
| `detail` | string | no |  |
| `ranAgainst` | string | no | The subject hash the check ran against. |

### `clarifications[]`

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `question` | string | **yes** |  |
| `answer` | string | **yes** |  |
| `from` | string | no |  |


[Raw schema](https://github.com/litlfred/cat-harness/blob/main/schemas/skills/adjudication/input.schema.json){: data-fa-link="source" data-src="schemas/skills/adjudication/input.schema.json" data-repo="litlfred/cat-harness" } · [✎ Edit](https://github.com/litlfred/cat-harness/edit/main/schemas/skills/adjudication/input.schema.json){: .fa-edit-source data-fa-link="edit" data-src="schemas/skills/adjudication/input.schema.json" data-repo="litlfred/cat-harness" }

## Output

The judgement and its reason, or a question for the author or editor. The adjudicator either decides, with a reason that cites the QA report and the findings, or asks; it does not guess at intent (req:propose-and-cull#clarify-not-guess). What the caller does with the answer is the caller's.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `status` | `"adjudicated"` \| `"needs-clarification"` | **yes** |  |
| `outcome` | string | no | The caller's code (for criterion-adjudication: stands, scope or dispensation). Required when status is adjudicated. |
| `reason` | string | no | Why, citing which findings and which QA checks decided it. Required when status is adjudicated. |
| `scopedTo` | string | no | The subject hash the judgement holds for. It lapses when the subject changes and is never precedent. |
| `qaReportConsidered` | array<string> | **yes** | The QA check ids the adjudicator read, so a judgement made without the report is visible. |
| `questions` | array<string> | no | Required when status is needs-clarification: what the author or editor must say about intent. Never a question about the artefact's content the adjudicator was not given. |
| `stagingLinks` | any | no | When the question asks the person to look at changed pages: the staging preview, one deep link per changed page with the same page on main, shown in the chat copy. When there is no preview, say so in `missing`. Rule: cat-harness skills/authoring/content-lifecycle/feedback-deep-links.md. |


[Raw schema](https://github.com/litlfred/cat-harness/blob/main/schemas/skills/adjudication/output.schema.json){: data-fa-link="source" data-src="schemas/skills/adjudication/output.schema.json" data-repo="litlfred/cat-harness" } · [✎ Edit](https://github.com/litlfred/cat-harness/edit/main/schemas/skills/adjudication/output.schema.json){: .fa-edit-source data-fa-link="edit" data-src="schemas/skills/adjudication/output.schema.json" data-repo="litlfred/cat-harness" }
