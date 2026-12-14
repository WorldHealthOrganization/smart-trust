<!-- GENERATED from folio-assistant-core/processes/content/visual-business-diagram.bpmn by cat-harness-tools/scripts/bpmn-checklist.ts. Do not edit: change the diagram and regenerate (bun run cat bpmn:checklist). -->

# Checklist — Draw a business diagram

> **Generated, and not the authority.** This is `folio-assistant-core/processes/content/visual-business-diagram.bpmn` (process `Process_VisualBusinessDiagram`) walked as a state machine. The diagram and the workflow engine decide; this list only reads them. Follow the `next:` line of each step rather than the order on the page, and record each step with the call it names, so the engine's committed state — not this list — says which edge was taken.

The business-diagram subprocess of Process_VisualDevelopment: a BPMN process, a DMN table, an ArchiMate view, a value chain or a data model.

## Begin — Spec written, kind business diagram (`Start_BusinessSpec`)

- Begin here: Entered from Which kind?
- Call `workflow_start` with `process: "Process_VisualBusinessDiagram"` and the subject this run is about; keep the instance id it returns.
- next: → `Task_Model` (Write the model)

### 1. Write the model (`Task_Model`)

- Who: the `Visual designer (agent)` lane (role `authoring-agent`).
- Skill: `visual-development`, `figure-rebuild`.
- What: Pick the notation by what the visual draws (figure-rebuild, step 2): a workflow is BPMN, a rule is DMN, actors and systems are ArchiMate, classes are an FSH logical model.
- Record it: `workflow_complete` with `node: "Task_Model"`.
- next: → `Task_ValidateModel` (Validate the model)

### 2. Validate the model (`Task_ValidateModel`)

- Who: the `Build pipeline` lane (role `build-pipeline`).
- Skill: `visual-development`.
- What: Schema validation and the notation's own linter: for BPMN the process checks (`bun run cat check:process-bindings`, `check:process-documentation`), for DMN `dmn:report`, for ArchiMate `archimate:validate`, for FSH SUSHI with no errors.
- Record it: `workflow_complete` with `node: "Task_ValidateModel"`.
- next: → `GW_ModelValid` (Model valid?)

### Decide — Model valid? (`GW_ModelValid`)

- `no` returns to Task_Model.
- Call `workflow_complete` with `node: "GW_ModelValid"` and `outcome` set to the label that holds:
  - «no» → `Task_Model` (Write the model)
  - «yes» → `Task_Layout` (Lay out two or more candidates)

### 3. Lay out two or more candidates (`Task_Layout`)

- Who: the `Visual designer (agent)` lane (role `authoring-agent`).
- Skill: `visual-development`, `figure-rebuild`.
- What: Coordinates in the model's own diagram interchange (`bpmndi`, Archi bounds).
- Record it: `workflow_complete` with `node: "Task_Layout"`.
- next: → `Task_RenderDiagram` (Render from the model)

### 4. Render from the model (`Task_RenderDiagram`)

- Who: the `Build pipeline` lane (role `build-pipeline`).
- Skill: `visual-development`.
- What: The SVG is generated from the model (`bun run cat render:bpmn`, the ArchiMate pages), never hand-edited.
- Record it: `workflow_complete` with `node: "Task_RenderDiagram"`.
- next: → `Task_LayoutCheck` (Check layout and labels)

### 5. Check layout and labels (`Task_LayoutCheck`)

- Who: the `Visual designer (agent)` lane (role `authoring-agent`).
- Skill: `visual-development`, `rendered-verification`.
- What: No crossing a reordering would remove, no label over a line, loops drawn back against the reading direction, every `mustShow` element present; a redraw is compared side by side with its original.
- Record it: `workflow_complete` with `node: "Task_LayoutCheck"`.
- next: → `GW_LayoutOk` (Layout checks pass?)

### Decide — Layout checks pass? (`GW_LayoutOk`)

- `no` returns to Task_Layout.
- Call `workflow_complete` with `node: "GW_LayoutOk"` and `outcome` set to the label that holds:
  - «no» → `Task_Layout` (Lay out two or more candidates)
  - «yes» → `End_BusinessReady` (Candidates ready)

## Done — Candidates ready (`End_BusinessReady`)

- The instance completes here: The caller runs the generic checks and the panel. `workflow_next` then reports nothing enabled — that, not this line, is the record of completion.
