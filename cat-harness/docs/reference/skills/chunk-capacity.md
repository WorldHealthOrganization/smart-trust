---
layout: default
generated: scripts/gen-schema-docs.ts — do not hand-edit; edit the schema
title: Chunk Capacity
parent: Skill schema reference
---

# Chunk Capacity

> Skill id: `chunk-capacity`

_Generated from JSON Schema — do not edit by hand. Run `bun run cat-harness-tools/scripts/gen-schema-docs.ts`._

## Input

What a reader is asked to compare at once: the surface under design or review and its files. Called from wireframe-design-review (intent and blind review), visual-development (data and math visualization), CRDM (grouping and mockups) and interaction-modality (options).

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `surface` | `"classification"` \| `"menu"` \| `"outline"` \| `"overview"` \| `"api-reference"` \| `"decision"` \| `"report"` \| `"chart"` | no | Which section of the skill applies. Optional: counting a Markdown file's lists and headings (Tool chunk-capacity-check) needs no section; a reviewer judging other formats names one. |
| `paths` | any of (see below) | no | Repository-relative files to read. Markdown is counted by check:chunk-capacity; other formats are judged by the reviewer against the skill. |
| `exemptions` | array<object> | no | Lists a reader scans rather than compares, each with its reason (the in-file marker is the Markdown form of this). |

### `exemptions[]`

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `at` | string | **yes** |  |
| `reason` | string | **yes** | minLength: 1 |


[Raw schema](https://github.com/litlfred/cat-harness/blob/main/schemas/skills/chunk-capacity/input.schema.json){: data-fa-link="source" data-src="schemas/skills/chunk-capacity/input.schema.json" data-repo="litlfred/cat-harness" } · [✎ Edit](https://github.com/litlfred/cat-harness/edit/main/schemas/skills/chunk-capacity/input.schema.json){: .fa-edit-source data-fa-link="edit" data-src="schemas/skills/chunk-capacity/input.schema.json" data-repo="litlfred/cat-harness" }

## Output

The findings: each place that asks a reader to compare more than 7 siblings at once, or carries an exemption with no reason, and the grouping proposed toward 3 to 5.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `findings` | array<object> | **yes** |  |
| `stagingLinks` | any | no | When the question asks the person to look at changed pages: the staging preview, one deep link per changed page with the same page on main, shown in the chat copy. When there is no preview, say so in `missing`. Rule: cat-harness skills/authoring/content-lifecycle/feedback-deep-links.md. |

### `findings[]`

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `file` | string | **yes** |  |
| `line` | integer | **yes** | min: 1 |
| `kind` | `"list"` \| `"headings"` \| `"exemption"` \| `"menu"` \| `"options"` \| `"series"` | **yes** |  |
| `count` | integer | **yes** | min: 0 |
| `proposedGroups` | array<string> | no | The named groups proposed, 3 to 5. Absent when the finding is accepted as an exemption. |
| `disposition` | `"regroup"` \| `"merge"` \| `"exempt"` \| `"open"` | no |  |


[Raw schema](https://github.com/litlfred/cat-harness/blob/main/schemas/skills/chunk-capacity/output.schema.json){: data-fa-link="source" data-src="schemas/skills/chunk-capacity/output.schema.json" data-repo="litlfred/cat-harness" } · [✎ Edit](https://github.com/litlfred/cat-harness/edit/main/schemas/skills/chunk-capacity/output.schema.json){: .fa-edit-source data-fa-link="edit" data-src="schemas/skills/chunk-capacity/output.schema.json" data-repo="litlfred/cat-harness" }
