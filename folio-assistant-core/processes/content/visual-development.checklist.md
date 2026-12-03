<!-- GENERATED from folio-assistant-core/processes/content/visual-development.bpmn by cat-harness-tools/scripts/bpmn-checklist.ts. Do not edit: change the diagram and regenerate (bun run cat bpmn:checklist). -->

# Checklist — Visual development

> **Generated, and not the authority.** This is `folio-assistant-core/processes/content/visual-development.bpmn` (process `Process_VisualDevelopment`) walked as a state machine. The diagram and the workflow engine decide; this list only reads them. Follow the `next:` line of each step rather than the order on the page, and record each step with the call it names, so the engine's committed state — not this list — says which edge was taken.

How every visual in a folio is made: a mathematical figure, a sketch, a business diagram or a BPMN process.

## Begin — A block needs a visual (`Start_VisualNeeded`)

- Begin here: Raised from Author blocks, from a review finding that prose alone misleads, or from a placement survey (mathematical-illustration, section 1).
- Call `workflow_start` with `process: "Process_VisualDevelopment"` and the subject this run is about; keep the instance id it returns.
- next: → `Task_DraftNeed` (Draft the need)

### 1. Draft the need (`Task_DraftNeed`)

- Who: the `Visual designer (agent)` lane (role `authoring-agent`).
- Skill: `visual-development`.
- What: Write `need`: the audience, what they must understand or decide, the one point the visual makes, the block it sits beside, the media (print, web, slide) and the kind.
- Record it: `workflow_complete` with `node: "Task_DraftNeed"`.
- next: → `Task_AcceptNeed` (Accept the need)

### 2. Accept the need (`Task_AcceptNeed`)

- Who: the `Author (person)` lane (role `author`).
- Skill: `visual-development`.
- What: The author reads `need` and accepts it, asks for a revision, or decides no visual is needed.
- Record it: `workflow_complete` with `node: "Task_AcceptNeed"`.
- next: → `GW_NeedOk` (Need accepted?)

### Decide — Need accepted? (`GW_NeedOk`)

- `accepted` goes on to the spec.
- Call `workflow_complete` with `node: "GW_NeedOk"` and `outcome` set to the label that holds:
  - «no visual» → `End_NoVisual` (No visual)
  - «revise» → `Task_DraftNeed` (Draft the need)
  - «accepted» → `Task_Spec` (Write the spec)

## Done — No visual (`End_NoVisual`)

- The instance completes here: The author decided the block is better without a visual. `workflow_next` then reports nothing enabled — that, not this line, is the record of completion.

### 3. Write the spec (`Task_Spec`)

- Who: the `Visual designer (agent)` lane (role `authoring-agent`).
- Skill: `visual-development`.
- What: Write `spec`: sources (corpus blocks, Lean declarations, model files), parameters, `mustShow` (checkable assertions about the picture), `invariants` (computed facts with the script that computes them) and `claims` (each claim the caption will make, with status proved, cited or conditional).
- Record it: `workflow_complete` with `node: "Task_Spec"`.
- next: → `GW_SpecOk` (Spec serves the need?)

### Decide — Spec serves the need? (`GW_SpecOk`)

- Mechanical: every `mustShow` traces to the need's point or audience, the need has at least one `mustShow`, and every source resolves.
- Call `workflow_complete` with `node: "GW_SpecOk"` and `outcome` set to the label that holds:
  - «no» → `Task_Spec` (Write the spec)
  - «yes» → `GW_Kind` (Which kind?)

### Decide — Which kind? (`GW_Kind`)

- Answered by visual-kind.dmn from `need.kind`.
- Computed by the DMN table `decisions/visual-kind.dmn#Decision_VisualKind`: call `workflow_complete` with `node: "GW_Kind"` and the `facts` it reads — the table returns the branch; pass no `outcome`.
  - «math» → `Call_VisualComputed` (Math or data visual)
  - «sketch» → `Call_VisualSketch` (Sketch)
  - «business diagram» → `Call_VisualBusiness` (Business diagram)

### 4. Math or data visual (`Call_VisualComputed`)

- Who: the `Visual designer (agent)` lane (role `authoring-agent`).
- Skill: `visual-development`.
- What: Process_VisualComputed: every mark computed from a definition or a dataset.
- A subprocess (`Process_VisualComputed`): `workflow_next` reports its own steps; complete those — this call activity itself is not completable.
- next: → `GW_Drawn` (Candidates drawn)

### 5. Sketch (`Call_VisualSketch`)

- Who: the `Visual designer (agent)` lane (role `authoring-agent`).
- Skill: `figure-rebuild`.
- What: Process_VisualSketch: a non-mathematical illustration drawn from a data file whose labels are glossary IRIs.
- A subprocess (`Process_VisualSketch`): `workflow_next` reports its own steps; complete those — this call activity itself is not completable.
- next: → `GW_Drawn` (Candidates drawn)

### 6. Business diagram (`Call_VisualBusiness`)

- Who: the `Visual designer (agent)` lane (role `authoring-agent`).
- Skill: `figure-rebuild`.
- What: Process_VisualBusinessDiagram: model first (BPMN, DMN, ArchiMate, FSH logical model), validate the model, then render layouts from it.
- A subprocess (`Process_VisualBusinessDiagram`): `workflow_next` reports its own steps; complete those — this call activity itself is not completable.
- next: → `GW_Drawn` (Candidates drawn)

### Merge — Candidates drawn (`GW_Drawn`)

- Nothing to do or decide: the paths meet here and the engine passes through.
- next: → `Task_GenericChecks` (Run generic checks)

### 7. Run generic checks (`Task_GenericChecks`)

- Who: the `Visual designer (agent)` lane (role `authoring-agent`).
- Skill: `visual-development`, `rendered-verification`.
- What: Checks every kind shares, on each candidate rendered at print width: valid SVG (and PDF where the folio prints), text no smaller than a footnote, contrast, every distinction survives greyscale, no label overlaps a mark, alt text present, one accent colour.
- Record it: `workflow_complete` with `node: "Task_GenericChecks"`.
- next: → `GW_Checks` (Checks pass?)

### Decide — Checks pass? (`GW_Checks`)

- `fail` returns to Which kind?
- Call `workflow_complete` with `node: "GW_Checks"` and `outcome` set to the label that holds:
  - «fail» → `GW_Kind` (Which kind?)
  - «pass» → `Task_Panel` (Blind panel review)

### 8. Blind panel review (`Task_Panel`)

- Who: the `Review panel (agents)` lane (role `reviewer`).
- Skill: `visual-development`, `visual-diff`.
- What: Each reviewer sees `need`, `spec` and the renders, not the other entries.
- Record it: `workflow_complete` with `node: "Task_Panel"`.
- next: → `GW_Agree` (Entries agree?)

### Decide — Entries agree? (`GW_Agree`)

- `no` when two entries, agent or human, give opposite verdicts on the same criterion.
- Call `workflow_complete` with `node: "GW_Agree"` and `outcome` set to the label that holds:
  - «no» → `Call_Adjudicate` (Adjudicate the disagreement)
  - «yes» → `GW_Route` (Where is the fault?)

### 9. Adjudicate the disagreement (`Call_Adjudicate`)

- Who: the `Review panel (agents)` lane (role `reviewer`).
- Skill: `adjudication`.
- What: The general criterion adjudication (criterion-adjudication.bpmn), the same one voice review uses, by agents or a person.
- A subprocess (`Process_CriterionAdjudication`): `workflow_next` reports its own steps; complete those — this call activity itself is not completable.
- next: → `GW_Route` (Where is the fault?)

### Decide — Where is the fault? (`GW_Route`)

- Answered by visual-finding-route.dmn from the standing findings and the round count.
- Computed by the DMN table `decisions/visual-finding-route.dmn#Decision_VisualFindingRoute`: call `workflow_complete` with `node: "GW_Route"` and the `facts` it reads — the table returns the branch; pass no `outcome`.
  - «need fault» → `Task_DraftNeed` (Draft the need)
  - «spec fault» → `Task_Spec` (Write the spec)
  - «drawing fault» → `GW_Kind` (Which kind?)
  - «stalled» → `Task_Choose` (Choose and approve)
  - «pass» → `Task_Caption` (Write title and caption)

### 10. Choose and approve (`Task_Choose`)

- Who: the `Author (person)` lane (role `author`).
- Skill: `visual-development`, `before-after-preview`.
- What: The author sees the candidates side by side, with captions and the QA summary (any `figure-spec-conformance` warning shown beside its candidate, as a warning that does not block), and picks one, or sends it back.
- Record it: `workflow_complete` with `node: "Task_Choose"`.
- next: → `GW_Approved` (Approved?)

### 11. Write title and caption (`Task_Caption`)

- Who: the `Visual designer (agent)` lane (role `authoring-agent`).
- Skill: `visual-development`.
- What: Written last, from `spec`, for the reader: the point first, then what is drawn, the coordinates or model, the parameter values and that they are illustrative, what the grey references are.
- Record it: `workflow_complete` with `node: "Task_Caption"`.
- next: → `Task_ColdRead` (Cold read)

### Decide — Approved? (`GW_Approved`)

- `approved` records the figure.
- Call `workflow_complete` with `node: "GW_Approved"` and `outcome` set to the label that holds:
  - «revise need» → `Task_DraftNeed` (Draft the need)
  - «revise drawing» → `GW_Kind` (Which kind?)
  - «approved» → `Task_Record` (Record the figure node)

### 12. Cold read (`Task_ColdRead`)

- Who: the `Review panel (agents)` lane (role `reviewer`).
- Skill: `visual-development`.
- What: A reviewer that has seen nothing else gets the picture and the caption, and states the point in one sentence.
- Record it: `workflow_complete` with `node: "Task_ColdRead"`.
- next: → `GW_CaptionOk` (Point read back?)

### 13. Record the figure node (`Task_Record`)

- Who: the `Visual designer (agent)` lane (role `authoring-agent`).
- Skill: `visual-development`, `content-author`.
- What: Write the figure block with `need`, `spec`, `computation` (generator and witness), `title` and `caption` as separate fields, the QA sidecar, and the generated files.
- Record it: `workflow_complete` with `node: "Task_Record"`.
- next: → `End_Recorded` (Visual recorded)

### Decide — Point read back? (`GW_CaptionOk`)

- `yes` when the cold reader's sentence matches `need.point` and no caption claim lacks a `spec.claims` entry.
- Call `workflow_complete` with `node: "GW_CaptionOk"` and `outcome` set to the label that holds:
  - «no» → `Task_Caption` (Write title and caption)
  - «yes» → `Task_Choose` (Choose and approve)

## Done — Visual recorded (`End_Recorded`)

- The instance completes here: The caller's Author blocks continues; the figure goes through the folio's own validate, render and review like any other block. `workflow_next` then reports nothing enabled — that, not this line, is the record of completion.
