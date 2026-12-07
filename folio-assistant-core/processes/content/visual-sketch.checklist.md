<!-- GENERATED from folio-assistant-core/processes/content/visual-sketch.bpmn by cat-harness-tools/scripts/bpmn-checklist.ts. Do not edit: change the diagram and regenerate (bun run cat bpmn:checklist). -->

# Checklist — Sketch a visual

> **Generated, and not the authority.** This is `folio-assistant-core/processes/content/visual-sketch.bpmn` (process `Process_VisualSketch`) walked as a state machine. The diagram and the workflow engine decide; this list only reads them. Follow the `next:` line of each step rather than the order on the page, and record each step with the call it names, so the engine's committed state — not this list — says which edge was taken.

The sketch subprocess of Process_VisualDevelopment: a non-mathematical illustration (a concept picture, a pictogram diagram, a schematic overview, a journey sketch).

## Begin — Spec written, kind sketch (`Start_SketchSpec`)

- Begin here: Entered from Which kind?
- Call `workflow_start` with `process: "Process_VisualSketch"` and the subject this run is about; keep the instance id it returns.
- next: → `Task_SketchData` (Write the drawing data)

### 1. Write the drawing data (`Task_SketchData`)

- Who: the `Visual designer (agent)` lane (role `authoring-agent`).
- Skill: `visual-development`, `figure-rebuild`.
- What: Every element the spec's `mustShow` names becomes a datum: its position, its label as a glossary IRI, its pictogram.
- Record it: `workflow_complete` with `node: "Task_SketchData"`.
- next: → `Task_SketchGenerate` (Generate two or more candidates)

### 2. Generate two or more candidates (`Task_SketchGenerate`)

- Who: the `Visual designer (agent)` lane (role `authoring-agent`).
- Skill: `visual-development`, `figure-rebuild`.
- What: At least two candidates that differ in a way the need makes relevant (layout, level of detail, metaphor), each an SVG generated from the data with a `--check` mode.
- Record it: `workflow_complete` with `node: "Task_SketchGenerate"`.
- next: → `Task_SketchCheck` (Check against the spec)

### 3. Check against the spec (`Task_SketchCheck`)

- Who: the `Visual designer (agent)` lane (role `authoring-agent`).
- Skill: `visual-development`.
- What: Every `mustShow` element is present and labelled; no element the spec does not name; every pictogram has a recorded source; no label is typed text where a glossary IRI exists.
- Record it: `workflow_complete` with `node: "Task_SketchCheck"`.
- next: → `GW_SketchOk` (Sketch checks pass?)

### Decide — Sketch checks pass? (`GW_SketchOk`)

- `no` returns to Task_SketchData: a missing element is a data fault before it is a drawing fault.
- Call `workflow_complete` with `node: "GW_SketchOk"` and `outcome` set to the label that holds:
  - «no» → `Task_SketchData` (Write the drawing data)
  - «yes» → `End_SketchReady` (Candidates ready)

## Done — Candidates ready (`End_SketchReady`)

- The instance completes here: The caller runs the generic checks and the panel. `workflow_next` then reports nothing enabled — that, not this line, is the record of completion.
