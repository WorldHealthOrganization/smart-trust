---
name: chunk-capacity
description: >
  Keep what a reader must compare at once to a few groups: 3 to 5 for
  simultaneous comparison (Cowan), with 7±2 only as the older warning line, and
  the limit counted in chunks, which grouping raises (Miller). Applies to any
  classification or category scheme, menus and navigation, tables of contents
  and chapter outlines, overviews and syntheses of notes or discussion for a
  paper, chapter or section, API and library reference documentation, decision-card options, QA and status reports, and
  charts. Says how to group rather than cut, when a long list is fine, how to
  exempt one, and how to run the check (check:chunk-capacity). The evidence and
  what it does NOT support: methodology chunk-capacity.
input: schemas/skills/chunk-capacity/input.schema.json
output: schemas/skills/chunk-capacity/output.schema.json
uses-methodology:
  - chunk-capacity
---

# Chunk capacity

**One rule, many surfaces.** A reader holds about **3 to 5** meaningful chunks
at once. So whenever a design asks someone to compare siblings — categories,
menu entries, chapters, options, checks, chart series — give them **3 to 5
groups**, each of which they can open. Do not cut the content to fit; group it.
That is what Miller meant by recoding, and it is the whole of "Miller's law"
that the evidence supports. The sources, what each measured, and what they do
*not* say: [`chunk-capacity` methodology](../../../methodologies/chunk-capacity.md).

**Fewer concepts, cohesive design.** The cheapest chunk is the one you did not
add. Before grouping, merge siblings that mean the same thing and drop the ones
the reader never uses. This is the same rule the CRDM workflow applies to
requirements and data models.

## The three numbers, and what each is for

| Number | Meaning | Use it as |
|---|---|---|
| **3–5** | Measured working-memory capacity (Cowan 2010) | The **target** for groups a reader compares at once |
| **7** | Miller's 1956 span, now a heuristic | The **warning line** the check uses |
| **4 or fewer** | Options on a decision card | Already the rule in [`interaction-modality`](../../conduct/conduct-core/interaction-modality.md) §4.2; it sits inside 3–5 |

Never cite "Miller's law" for a seven-item menu cap. Miller wrote nothing about
menus.

## Surface by surface

### Classification and category schemes

- Top level: **3–5 categories**. More than 7 at one level is a finding.
- Name each group by what the reader is looking for, not by how it is built.
- A long tail goes inside a group (or an "Other" group, last), never beside the
  main groups.
- Each item belongs to one group. If an item fits two, the grouping is wrong or
  the item is two things.

### Menus and navigation

- **Persistent menus are grouped, not capped.** A navbar can hold 20
  destinations if they sit in 3–5 labelled groups the reader learns.
- Keep positions stable; do not reorder by frequency (Todi 2021: it hurts
  recall). Keep semantic groups.
- Everything the reader must compare is visible together. Do not make them
  scroll or click to compare (Russ 2014: alerts below the fold were missed).

### Outlines, tables of contents and chapters

- At each heading level, **3–5 siblings** under one parent; more than 7 is a
  finding. Add an intermediate level, or merge.
- A chapter introduction names its 3–5 parts and what each is for.
- Order siblings by the reader's path (dependency, chronology, importance),
  and keep that order the same wherever the outline appears.

### Overviews and syntheses of notes or discussion

Overviews of a paper, a chapter or a section, and summaries of notes or a
discussion, follow the same rule.

- Lead with **3–5 key points**, each one sentence, ordered by importance.
  Everything else hangs under one of them or goes.
- Group by what the reader needs, not in the order the notes or the
  discussion happened. Merge points that say the same thing before counting.
- Each point links to where it is developed (section, block, thread), so the
  overview indexes by location rather than making the reader search (Larkin
  and Simon 1987).
- Write sentences, not nested bullets. A bullet hierarchy loses the relations
  between points (Tufte, lists notebook).
- Decisions and open questions are their own group, kept apart from findings.

### API and library reference documentation

- The overview page groups modules, classes or endpoints into **3–5 named
  groups** by what a user is trying to do. Alphabetical order belongs in the
  index, not the overview.
- Within a type, group members by task (create, query, change, convert) when
  there are more than about 7.
- Keep the grouping and order stable across versions, so people find things
  where they saw them before (Todi 2021).
- A full alphabetical index is a scanned list, so exempt it.

These two are applications of the capacity finding. No study in the evidence
tests API documentation or meeting summaries directly.

### Decision cards and questions

Four options or fewer, per
[`interaction-modality`](../../conduct/conduct-core/interaction-modality.md)
§4.2, and the comparison in prose per
[`decision-comparison`](../../conduct/conduct-core/decision-comparison.md).
Several open decisions at once are themselves a list: group them.

### QA reports, dashboards and status pages

- Group checks into **3–5 named groups**; lead with counts per group, worst
  first.
- One row per group or per subject, on **one shared scale**, labelled
  directly. No sparse matrices with rotated headers.
- Findings sit under the same group headings, ordered by severity.

### Charts

The rules, with their evidence, are in the methodology table; the house rules
for figures are in the content layer's `visual-development` skill. In short:
position on a common scale before length, angle, area or colour (Cleveland and
McGill); plot the delta you want compared (Franconeri); label series directly,
legend only when attachment fails (Wilke, Rahman); small multiples share one
scale; a chart with more than a few categorical series is a candidate for
small multiples or grouping (this last is our extrapolation, marked as such).

## When a long list is fine

A list the reader **scans** for one item, rather than **compares**, can be long:
a bibliography, an alphabetical index, a glossary, a changelog, a table of
measurements. Tables are not counted at all. Mark such a list so the check
skips it, with the reason:

```markdown
<!-- chunk-capacity: exempt — alphabetical index, scanned not compared -->
```

The marker applies to the next list, or to the heading level that follows it.
An exemption without a reason is itself a finding.

## The check

`bun run cat check:chunk-capacity [paths…]` reads Markdown and reports:

- a list with **more than 7 items at one level**;
- **more than 7 sibling headings** under one parent heading (or at the top of a
  file);
- an exemption marker with no reason.

It reports by default (exit 0) and suggests regrouping toward 3–5; `--strict`
exits 1 on any finding. Tool definition: `tools/chunk-capacity-check/`. It
cannot judge whether a grouping is *meaningful*; that is the reviewer's job, in
[`wireframe-design-review`](wireframe-design-review.md) for a UI.

## Related

- [`wireframe-design-review`](wireframe-design-review.md): every new or changed
  UI is mocked up and **shown to the requester in the conversation** before it
  is built, as the bare design with explanations beside it; apply this skill
  in the design intent and the review.
- [`ui-accessibility`](ui-accessibility.md): cognitive load is an accessibility
  concern (WCAG 3 / COGA).
- [`interaction-modality`](../../conduct/conduct-core/interaction-modality.md),
  [`decision-comparison`](../../conduct/conduct-core/decision-comparison.md):
  questions and options.
- [`bpmn-authoring`](../../process/workflow/bpmn-authoring.md) and the
  [`process-model-quality`](../../../methodologies/process-model-quality.md)
  methodology: the same reasoning for process diagrams.
