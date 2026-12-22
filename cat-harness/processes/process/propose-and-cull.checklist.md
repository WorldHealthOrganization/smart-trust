<!-- GENERATED from cat-harness/processes/process/propose-and-cull.bpmn by cat-harness-tools/scripts/bpmn-checklist.ts. Do not edit: change the diagram and regenerate (bun run cat bpmn:checklist). -->

# Checklist — Propose, then cull

> **Generated, and not the authority.** This is `cat-harness/processes/process/propose-and-cull.bpmn` (process `Process_ProposeAndCull`) walked as a state machine. The diagram and the workflow engine decide; this list only reads them. Follow the `next:` line of each step rather than the order on the page, and record each step with the call it names, so the engine's committed state — not this list — says which edge was taken.

The loop every harness process instantiates.

## Begin — A step needs an output (`Start_PC`)

- Begin here.
- Call `workflow_start` with `process: "Process_ProposeAndCull"` and the subject this run is about; keep the instance id it returns.
- next: → `A_ChooseSkill` (Choose the skill and its culls)

### 1. Choose the skill and its culls (`A_ChooseSkill`)

- Who: the `Agent` lane (role `authoring-agent`).
- Skill: `propose-and-cull`.
- What: Inside a process the diagram already names the skill (processes:skill ref).
- Record it: `workflow_complete` with `node: "A_ChooseSkill"`.
- next: → `A_Propose` (Propose)

### 2. Propose (`A_Propose`)

- Who: the `Agent` lane (role `authoring-agent`).
- Skill: `propose-and-cull`.
- What: Produce the output in the shape the chosen skill's output schema declares, so every cull has a declared shape to check.
- Record it: `workflow_complete` with `node: "A_Propose"`.
- next: → `G_RunCulls` (Run the declared culls)

### 3. Run the declared culls (`G_RunCulls`)

- Who: the `Gates` lane (role `validation-pipeline`).
- Skill: `platform-gates`.
- What: Run each declared cull on the proposal and write one verdict per cull, hashed to the proposal it saw.
- Record it: `workflow_complete` with `node: "G_RunCulls"`.
- next: → `GW_CullOutcome` (Accept, repair, adjudicate or ask?)

### Decide — Accept, repair, adjudicate or ask? (`GW_CullOutcome`)

- Computed, never chosen: decisions/cull-outcome.dmn reads personRequired, undecided, failed and repairsLeft from the propose-and-cull output's facts.
- Computed by the DMN table `decisions/cull-outcome.dmn#Decision_CullOutcome`: call `workflow_complete` with `node: "GW_CullOutcome"` and the `facts` it reads — the table returns the branch; pass no `outcome`.
  - «repair» → `A_Repair` (Read the findings and revise)
  - «accept» → `End_Accepted` (Accepted)
  - «adjudicate» → `Call_Adjudicate` (Adjudicate the undecided cull)
  - «person» → `Call_AskPerson` (Ask the person)

### 4. Read the findings and revise (`A_Repair`)

- Who: the `Agent` lane (role `authoring-agent`).
- Skill: `propose-and-cull`.
- What: Revise against the failing verdicts' findings, then propose again.
- Record it: `workflow_complete` with `node: "A_Repair"`.
- next: → `A_Propose` (Propose)

## Done — Accepted (`End_Accepted`)

- The instance completes here. `workflow_next` then reports nothing enabled — that, not this line, is the record of completion.

### 5. Adjudicate the undecided cull (`Call_Adjudicate`)

- Who: the `Person` lane (role `user`).
- Skill: `adjudication`.
- What: A cull is a criterion, so the question asked is the QA-criterion one, and criterion-adjudication fixes its answers (stands, scope, dispensation).
- A subprocess (`Process_CriterionAdjudication`): `workflow_next` reports its own steps; complete those — this call activity itself is not completable.
- next: → `G_RunCulls` (Run the declared culls)

### 6. Ask the person (`Call_AskPerson`)

- Who: the `Person` lane (role `user`).
- Skill: `interaction-modality`.
- A subprocess (`Process_AskThePerson`): `workflow_next` reports its own steps; complete those — this call activity itself is not completable.
- next: → `End_Handed` (Decided by the person)

## Done — Decided by the person (`End_Handed`)

- The instance completes here. `workflow_next` then reports nothing enabled — that, not this line, is the record of completion.
