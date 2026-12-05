<!-- GENERATED from cat-harness/processes/kg/content-overlay.bpmn by cat-harness-tools/scripts/bpmn-checklist.ts. Do not edit: change the diagram and regenerate (bun run cat bpmn:checklist). -->

# Checklist — Overlay existing content

> **Generated, and not the authority.** This is `cat-harness/processes/kg/content-overlay.bpmn` (process `Process_ContentOverlay`) walked as a state machine. The diagram and the workflow engine decide; this list only reads them. Follow the `next:` line of each step rather than the order on the page, and record each step with the call it names, so the engine's committed state — not this list — says which edge was taken.

Adds knowledge-graph information to content the harness did not author (a repository, a formal library, a dataset) without editing it: the source stays as its owners wrote it, the overlay lives beside it and points in, and the overlay's records reuse an existing schema, generalised if needed, before

## Begin — New content to harness (`Start_Overlay`)

- Begin here.
- Call `workflow_start` with `process: "Process_ContentOverlay"` and the subject this run is about; keep the instance id it returns.
- next: → `Task_PinSource` (Pin the source read-only)

### 1. Pin the source read-only (`Task_PinSource`)

- Who: the `Authoring agent` lane (role `authoring-agent`).
- Skill: `content-overlay`.
- What: Record the source's repository and revision.
- Record it: `workflow_complete` with `node: "Task_PinSource"`.
- next: → `Task_FindSchema` (Find an existing schema to reuse)

### 2. Find an existing schema to reuse (`Task_FindSchema`)

- Who: the `Authoring agent` lane (role `authoring-agent`).
- Skill: `data-modelling`.
- What: Ask in order: content block, glossary entry, library entry, QA sidecar, reference-dataset entry.
- Record it: `workflow_complete` with `node: "Task_FindSchema"`.
- next: → `GW_Fits` (Fits as is?)

### Decide — Fits as is? (`GW_Fits`)

- Call `workflow_complete` with `node: "GW_Fits"` and `outcome` set to the label that holds:
  - «yes» → `Task_WriteOverlay` (Write the overlay beside the source)
  - «no» → `Task_Generalise` (Generalise the nearest schema)

### 3. Write the overlay beside the source (`Task_WriteOverlay`)

- Who: the `Authoring agent` lane (role `authoring-agent`).
- Skill: `content-overlay`.
- What: Overlay records live under the instance's own directory and point into the source by typed reference; the source never names its overlay.
- Record it: `workflow_complete` with `node: "Task_WriteOverlay"`.
- next: → `Task_CheckSource` (Check the source is unchanged)

### 4. Generalise the nearest schema (`Task_Generalise`)

- Who: the `Authoring agent` lane (role `authoring-agent`).
- Skill: `schema-management`.
- What: Extend the closest schema with only the fields that carry new behaviour.
- Record it: `workflow_complete` with `node: "Task_Generalise"`.
- next: → `Task_WriteOverlay` (Write the overlay beside the source)

### 5. Check the source is unchanged (`Task_CheckSource`)

- Who: the `Authoring agent` lane (role `authoring-agent`).
- Skill: `content-overlay`.
- What: Empty diff against the pinned revision, and no source path in the overlay's commit.
- Record it: `workflow_complete` with `node: "Task_CheckSource"`.
- next: → `GW_Unchanged` (Unchanged?)

### Decide — Unchanged? (`GW_Unchanged`)

- Call `workflow_complete` with `node: "GW_Unchanged"` and `outcome` set to the label that holds:
  - «no» → `Task_Revert` (Revert the source edit, move it over)
  - «yes» → `End_Overlaid` (Overlaid)

### 6. Revert the source edit, move it over (`Task_Revert`)

- Who: the `Authoring agent` lane (role `authoring-agent`).
- Skill: `content-overlay`.
- What: Undo the edit to the source and carry the information it held into the overlay instead.
- Record it: `workflow_complete` with `node: "Task_Revert"`.
- next: → `Task_WriteOverlay` (Write the overlay beside the source)

## Done — Overlaid (`End_Overlaid`)

- The instance completes here. `workflow_next` then reports nothing enabled — that, not this line, is the record of completion.
