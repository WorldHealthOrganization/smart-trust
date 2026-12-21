<!-- GENERATED from cat-harness/processes/process/blind-round-trip.bpmn by cat-harness-tools/scripts/bpmn-checklist.ts. Do not edit: change the diagram and regenerate (bun run cat bpmn:checklist). -->

# Checklist — Blind round trip

> **Generated, and not the authority.** This is `cat-harness/processes/process/blind-round-trip.bpmn` (process `Process_BlindRoundTrip`) walked as a state machine. The diagram and the workflow engine decide; this list only reads them. Follow the `next:` line of each step rather than the order on the page, and record each step with the call it names, so the engine's committed state — not this list — says which edge was taken.

The cull every piece of agent-written content gets (req:propose-and-cull#blind-round-trip): a second party that did not write it reconstructs what it says from the content alone, and a third compares that reconstruction with what the content was meant to say.

## Begin — Agent-written content to check (`Start_BRT`)

- Begin here.
- Call `workflow_start` with `process: "Process_BlindRoundTrip"` and the subject this run is about; keep the instance id it returns.
- next: → `GW_Method` (Which round trip?)

### Decide — Which round trip? (`GW_Method`)

- Computed, never chosen: decisions/round-trip-method.dmn reads the content kind the artefact's node declares.
- Computed by the DMN table `decisions/round-trip-method.dmn#Decision_RoundTripMethod`: call `workflow_complete` with `node: "GW_Method"` and the `facts` it reads — the table returns the branch; pass no `outcome`.
  - «translation» → `Call_Translation` (Translation round trip)
  - «reconstruct» → `GW_Dispatch` (Two parties available?)
  - «none» → `A_RecordNA` (Record could not decide)

### 1. Translation round trip (`Call_Translation`)

- Who: the `Blind checker` lane (role `blind-checker`).
- Skill: `untainted-verification`.
- What: The translation overlay: back-translate the target, adjudicate against the source.
- A subprocess (`Process_TranslationRoundTrip`): `workflow_next` reports its own steps; complete those — this call activity itself is not completable.
- next: → `End_Translation` (Translation verdicts recorded)

### Decide — Two parties available? (`GW_Dispatch`)

- Can a checker and an adjudicator be dispatched as two separate parties, neither of them the producer?
- Call `workflow_complete` with `node: "GW_Dispatch"` and `outcome` set to the label that holds:
  - «no» → `A_RecordNA` (Record could not decide)
  - «yes» → `C_Reconstruct` (Reconstruct from the content alone)

### 2. Record could not decide (`A_RecordNA`)

- Who: the `Producer` lane (role `authoring-agent`).
- Skill: `untainted-verification`.
- What: One entry, result n/a with dispatch unavailable or no method for this kind, and the reason.
- Record it: `workflow_complete` with `node: "A_RecordNA"`.
- next: → `End_NotVerified` (Not verified)

## Done — Translation verdicts recorded (`End_Translation`)

- The instance completes here. `workflow_next` then reports nothing enabled — that, not this line, is the record of completion.

### 3. Reconstruct from the content alone (`C_Reconstruct`)

- Who: the `Blind checker` lane (role `blind-checker`).
- Skill: `untainted-verification`.
- What: Code: state what the code does.
- Record it: `workflow_complete` with `node: "C_Reconstruct"`.
- next: → `J_Compare` (Compare with the intent, name each drift)

## Done — Not verified (`End_NotVerified`)

- The instance completes here. `workflow_next` then reports nothing enabled — that, not this line, is the record of completion.

### 4. Compare with the intent, name each drift (`J_Compare`)

- Who: the `Adjudicator` lane (role `adjudicator`).
- Skill: `untainted-verification`.
- What: Compare the reconstruction with the requirement, outline or sources.
- Record it: `workflow_complete` with `node: "J_Compare"`.
- next: → `A_Record` (Record both witnesses)

### 5. Record both witnesses (`A_Record`)

- Who: the `Adjudicator` lane (role `adjudicator`).
- Skill: `untainted-verification`.
- What: Write pass, warn or fail, with the checker's reconstruction, the adjudicator's findings, and both parties' tools_used, hashed to the content.
- Record it: `workflow_complete` with `node: "A_Record"`.
- next: → `End_Verified` (Verdicts recorded)

## Done — Verdicts recorded (`End_Verified`)

- The instance completes here. `workflow_next` then reports nothing enabled — that, not this line, is the record of completion.
