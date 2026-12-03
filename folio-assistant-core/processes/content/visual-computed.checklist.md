<!-- GENERATED from folio-assistant-core/processes/content/visual-computed.bpmn by cat-harness-tools/scripts/bpmn-checklist.ts. Do not edit: change the diagram and regenerate (bun run cat bpmn:checklist). -->

# Checklist — Draw a math or data visual

> **Generated, and not the authority.** This is `folio-assistant-core/processes/content/visual-computed.bpmn` (process `Process_VisualComputed`) walked as a state machine. The diagram and the workflow engine decide; this list only reads them. Follow the `next:` line of each step rather than the order on the page, and record each step with the call it names, so the engine's committed state — not this list — says which edge was taken.

The computed subprocess of Process_VisualDevelopment: a figure whose every mark is computed from a definition or a dataset (an orbit, a polytope, a braid, a deformation family, a plot of a quantity, a chart of observatory data).

## Begin — Spec written, kind math (`Start_ComputedSpec`)

- Begin here: Entered from Which kind?
- Call `workflow_start` with `process: "Process_VisualComputed"` and the subject this run is about; keep the instance id it returns.
- next: → `Task_Derive` (Derive or bind the inputs)

### 1. Derive or bind the inputs (`Task_Derive`)

- Who: the `Visual designer (agent)` lane (role `authoring-agent`).
- Skill: `visual-development`.
- What: For a mathematical object, derive every coordinate the spec's `mustShow` needs as an exact expression in the parameter and check it symbolically.
- Record it: `workflow_complete` with `node: "Task_Derive"`.
- next: → `Task_Generate` (Generate candidates and witness)

### 2. Generate candidates and witness (`Task_Generate`)

- Who: the `Build pipeline` lane (role `build-pipeline`).
- Skill: `visual-development`.
- What: Two or more candidates (small multiples against a compound figure, two projections of a 3D object, two chart forms) from one generator, with SVG and PDF out and a JSON witness of every quoted value and residual.
- Record it: `workflow_complete` with `node: "Task_Generate"`.
- next: → `GW_Identities` (Identities hold?)

### Decide — Identities hold? (`GW_Identities`)

- Every identity the generator asserts and every `spec.invariants` entry holds within its stated tolerance.
- Call `workflow_complete` with `node: "GW_Identities"` and `outcome` set to the label that holds:
  - «no» → `Task_Derive` (Derive or bind the inputs)
  - «yes» → `Task_Inspect` (Render and inspect)

### 3. Render and inspect (`Task_Inspect`)

- Who: the `Visual designer (agent)` lane (role `authoring-agent`).
- Skill: `visual-development`, `rendered-verification`.
- What: Render each candidate at print width and check the design rules: one point, data-ink within reason, the classical limit or baseline as a grey reference, a shared scale across small multiples, direct labels, one accent, greyscale survival, 3D only for a 3D object.
- Record it: `workflow_complete` with `node: "Task_Inspect"`.
- next: → `GW_Design` (Checklist passes?)

### Decide — Checklist passes? (`GW_Design`)

- `no` returns to the generator.
- Call `workflow_complete` with `node: "GW_Design"` and `outcome` set to the label that holds:
  - «no» → `Task_Generate` (Generate candidates and witness)
  - «yes» → `End_ComputedReady` (Candidates ready)

## Done — Candidates ready (`End_ComputedReady`)

- The instance completes here: The caller runs the generic checks and the panel, whose correctness reviewer recomputes the figure independently. `workflow_next` then reports nothing enabled — that, not this line, is the record of completion.
