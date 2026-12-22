---
name: visual-development
description: >
  Make any visual in a folio (a mathematical figure, a sketch, a business
  diagram, a BPMN process) through one process: state the business need,
  write the spec, generate two or more candidates, run the generic and
  kind-specific checks, put them to a blind panel of reviewer agents, send
  each finding back to the stage that owns it, write the caption last and
  have a cold reader check it, then let the author choose. Read before
  drawing, redrawing or reviewing any figure.
input: https://litlfred.github.io/folio-assistant/cat-harness/skills/shared/target.schema.json
output: https://litlfred.github.io/folio-assistant/cat-harness/skills/shared/change-set.schema.json
---

# Visual development

A visual is content. It has a reason to exist, a specification it must meet,
a way it is made, and words for the reader, and those four are kept apart so
each can be checked on its own. The process is
[`processes/content/visual-development.bpmn`](../../../processes/content/visual-development.bpmn);
this skill is how each step is done.

The kind-specific work is in three subprocesses that fill the same slot (draw
two or more candidates and check them):

| Kind | Subprocess | Lives in | Method skill |
|---|---|---|---|
| `math` (math or data) | [`visual-computed.bpmn`](../../../processes/content/visual-computed.bpmn) | this layer | section "Computed visuals" below; in a math paper, folio-assistant-sci's `mathematical-illustration`, and `scientific-visualization` for plots |
| `sketch` | [`visual-sketch.bpmn`](../../../processes/content/visual-sketch.bpmn) | this layer | `figure-rebuild`, the as-drawn route |
| `business-diagram` | [`visual-business-diagram.bpmn`](../../../processes/content/visual-business-diagram.bpmn) | this layer | `figure-rebuild`, the model routes |

Everything else (need, spec, generic checks, panel, routing, caption, choice,
record) is drawn once, in the meta-process, and never redrawn per kind. All
three subprocesses live in this layer so that the meta-process can call
them; a content type refines a slot through its own skills, never by
redrawing the diagram.

## 1. State the need

Write `need` on the figure node before anything else:

| Field | Says | Example |
|---|---|---|
| `audience` | who reads it | a referee; a ministry planner |
| `purpose` | what they must understand or decide | that the orbit closes only at q = 1 |
| `point` | the one sentence the visual makes | "The powers of V turn by θ and lie on an ellipse that becomes a triangle at q = 1." |
| `placement` | the block it sits beside, at first use | `ch3/hecke-orbit` |
| `medium` | print, web, slide (one or more) | `["print", "web"]` |
| `kind` | `math`, `sketch` or `business-diagram` | `math` |

The author accepts it. If the point cannot be said in one sentence, there is
no visual yet. `point` is the author's intent and is never pasted into the
caption.

**Route by kind** by what the visual draws, not by the folio it sits in.
Every mark computed from a definition: `math`. A picture of a model (a
process, a decision, an architecture, a data model): `business-diagram`.
Anything else, with no model behind it: `sketch`. A plot of a computed
quantity in a policy document is still `math`; a BPMN process in a paper is
still `business-diagram`.

## 2. Write the spec

`spec` is for the generator's author and the reviewers, not the reader:

- `sources`: the corpus blocks, Lean declarations or model files the content
  comes from, each resolvable.
- `parameters`: words, matrices, conventions, illustrative values.
- `mustShow`: checkable assertions about the picture, at least one, each
  tracing to `need.point` or `need.audience`.
- `invariants`: computed facts the drawing must agree with, and the script
  that computes each.
- `claims`: every claim the caption will make, with status `proved`, `cited`
  or `conditional` and its reference.

In a mathematical figure no empirical value enters as if derived, and an
interpretive reading is drawn beside the exact object and labelled as a
construction (`mathematical-illustration`, section 2).

## Computed visuals

A math or data visual is made by a generator, never by hand:

- Compute every algebraic value exactly; use arbitrary precision only for
  transcendental steps; write a decimal only into the SVG.
- The generator asserts the identities the drawing depends on and every
  `spec.invariants` entry, and writes a JSON witness of each quoted value and
  residual.
- A dataset is bound by its library entry and version, never pasted.
- Illustrative values are simple and exact, inside the valid range, and the
  caption says they are illustrative. A calibrated or measured value is
  never used as an illustrative one in a mathematical figure.
- Same parameters, same bytes: a figure is reproducible from the witness.

A math paper refines these with `mathematical-illustration` (exact-arithmetic
tooling, placement criteria, Tufte-based design rules).

## 3. Generic checks

Run on every candidate, rendered at print width, whatever its kind:

1. Valid SVG, and PDF where the folio prints.
2. No text smaller than a footnote at print width.
3. Text and marks meet contrast against the page in both themes.
4. Every distinction survives greyscale (convert and look).
5. No label overlaps a mark or another label.
6. Alt text present, saying the point, not the shapes.
7. One accent colour; everything else greys.

A failure goes back to the kind's subprocess, which redraws.

## 4. The panel

Three reviewer agents by default, five for a figure on a paper's main line or
in a published guideline. Each:

- sees `need`, `spec` and the renders, and nothing else: not the other
  entries, not the designer's reasoning;
- takes one perspective and writes one QA entry per criterion of it: `pass`,
  `fail` with a located finding and its target (`draft`, `spec` or `need`),
  or `n/a` with a reason;
- never reviews a candidate it drew.

The designer is never on its own panel. Disagreement on a criterion goes to
the general `Process_CriterionAdjudication`, by agents or a person, the same
one voice review uses (answers `stands`, `scope` or `dispensation`).

### Spec conformance: a QA warning, adjudicated

Every panel also writes the QA criterion `figure-spec-conformance` for each
candidate that has a `spec`. It reads the RENDERED figure, not the generator:

- every `spec.mustShow` item is visible and legible at print width;
- labels and values match `spec.parameters` and the spec's wording;
- each `spec.invariants` entry agrees with the value its witness records;
- every claim the caption makes has a `spec.claims` entry, and a
  `conditional` claim is not captioned as proved.

It is not automated, so it is adjudicated like every non-automated criterion:
one or more agent entries, each blind to the others, or a human entry, and a
human entry leads. Its verdict is `pass` or `warn`, never `fail`. A warning
names each item missing, mislabelled or contradicted, travels to the author at
the choice, and does not block: only the author decides to redraw the figure or
to revise the spec. Style and layout are not findings here; the perspectives
below own them.

### Perspectives and their criteria

**Graphic design** (every kind). Hierarchy: the point is what the eye finds
first. Alignment and spacing on a grid. One accent. Type is the folio's,
sizes consistent across a sequence of figures. Nothing decorative.

**Data and math visualization** (`math`). Data-ink within reason: no frame,
grid or shading that carries nothing, but the context a reader needs (the
classical limit as a grey ghost, the flat reference) stays. Small multiples
share one scale. Ink in proportion to quantity. Direct labels, no legend.
3D only for a 3D object. (`mathematical-illustration`, section 3.)
Encode what the reader must compare as position on a common scale before
length, angle, area or colour (Cleveland and McGill 1984, replicated by Heer
and Bostock 2010). Plot the difference itself when the point is a difference
(Franconeri et al. 2021). Small multiples keep one axis scale and a meaningful
panel order (Wilke). More than a few colour-coded categories is a candidate
for small multiples or grouping; the threshold is an extrapolation from
working-memory capacity, not a measured limit. Evidence, and what it does not
support (no fixed hue cap): cat-harness methodology `chunk-capacity` and skill
`ui-core/chunk-capacity`.

**Mathematical correctness** (`math`). Recompute independently: every
coordinate, crossing sign, orientation, invariant and label agrees with the
spec's sources. A residual in the witness above its tolerance fails.

**Process analyst** (`business-diagram`). Notation is used as its standard
means it: gateways split and merge correctly, loops return against the
reading direction, every task has a performer and a skill, nothing drawn
that the model does not hold.

**Business owner** (`business-diagram`, `sketch`). The visual serves
`need.purpose` for `need.audience`; the level of detail is theirs.

**Domain expert** (`sketch`). Nothing in the picture misstates the domain;
no relation is drawn that the source does not support.

**Accessibility** (every kind, may share a reviewer with graphic design).
Colour-vision simulation, greyscale, alt text, minimum size.

**Cold reader** (every kind, always). Gets only the picture and, after the
caption is written, the caption. States the point in one sentence. A
mismatch with `need.point` fails the caption or the picture.

## 5. Route the findings

`decisions/visual-finding-route.dmn` reads the standing findings. The
furthest-back target wins: a need fault redoes everything after the need, a
spec fault is fixed in the spec before redrawing, only a pure drawing fault
goes straight back to the subprocess. A third round with a standing finding,
or the same finding standing twice, is `stalled`: stop and ask the author,
with lettered options. From the second round on, show before and after
(`visual-diff`).

## 6. Caption, choice, record

Write `title` and `caption` last, from the spec: the point first, then what
is drawn, the model or coordinates, the parameter values and that they are
illustrative, and what the grey references are. A caption claim with no
`spec.claims` entry fails. The cold reader then checks it.

The author sees the candidates side by side with captions and the QA summary
and chooses. Only then is the figure block written, with `need`, `spec`,
`computation`, `title` and `caption` as separate fields, its `.qa.json`
sidecar, and the generated files, beside `need.placement`.

## Fields on the figure node

| Concern | Field | Stage |
|---|---|---|
| Why the visual exists | `need` | 1 |
| What it must show | `spec` | 2 |
| How it is made | `computation` (generator, witness) | subprocess |
| What the reader is told | `title`, `caption`, `narrative` | 6 |
| The review record | `<id>.qa.json` | 3 to 5 |

`need` and `spec` are optional fields on `FigureSchema` (cat-harness-tools);
until they land, keep them in a `<id>.visual.json` beside the block.
