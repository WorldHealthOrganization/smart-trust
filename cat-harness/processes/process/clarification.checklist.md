<!-- GENERATED from cat-harness/processes/process/clarification.bpmn by cat-harness-tools/scripts/bpmn-checklist.ts. Do not edit: change the diagram and regenerate (bun run cat bpmn:checklist). -->

# Checklist — Clarification

> **Generated, and not the authority.** This is `cat-harness/processes/process/clarification.bpmn` (process `Process_Clarification`) walked as a state machine. The diagram and the workflow engine decide; this list only reads them. Follow the `next:` line of each step rather than the order on the page, and record each step with the call it names, so the engine's committed state — not this list — says which edge was taken.

An adjudicator who cannot judge without knowing what was meant asks the author or editor, rather than guessing; and when the answer is a rule that will hold beyond this case, the person is asked whether to keep it, and it is kept in the place its scope says.

## Begin — The adjudicator has a question (`Start_Q`)

- Begin here.
- Call `workflow_start` with `process: "Process_Clarification"` and the subject this run is about; keep the instance id it returns.
- next: → `A_Ask` (Ask the author or editor)

### 1. Ask the author or editor (`A_Ask`)

- Who: the `Adjudicator` lane (role `adjudicator`).
- Skill: `untainted-verification`.
- What: One question at a time, about intent: what was meant, which source governs, whether a case was meant to be covered.
- Record it: `workflow_complete` with `node: "A_Ask"`.
- next: → `R_Answer` (Answer about intent)

### 2. Answer about intent (`R_Answer`)

- Who: the `Author or editor` lane (role `author`).
- What: The author or editor answers in terms of intent.
- Record it: `workflow_complete` with `node: "R_Answer"`.
- next: → `GW_General` (A general rule?)

### Decide — A general rule? (`GW_General`)

- Does the answer hold beyond this case, for a kind of content, a repository or the person's way of working?
- Call `workflow_complete` with `node: "GW_General"` and `outcome` set to the label that holds:
  - «no» → `End_Answered` (Answered; back to adjudication)
  - «yes» → `Call_AskKeep` (Ask whether to keep it as a rule)

## Done — Answered; back to adjudication (`End_Answered`)

- The instance completes here. `workflow_next` then reports nothing enabled — that, not this line, is the record of completion.

### 3. Ask whether to keep it as a rule (`Call_AskKeep`)

- Who: the `Person` lane (role `user`).
- Skill: `interaction-modality`.
- What: The rule as one sentence, the place it would be kept, and what changes if it is kept.
- A subprocess (`Process_AskThePerson`): `workflow_next` reports its own steps; complete those — this call activity itself is not completable.
- next: → `GW_Keep` (Keep it?)

### Decide — Keep it? (`GW_Keep`)

- The person's answer to Call_AskKeep.
- Call `workflow_complete` with `node: "GW_Keep"` and `outcome` set to the label that holds:
  - «no» → `End_Answered` (Answered; back to adjudication)
  - «yes» → `A_Save` (Save it where its scope says)

### 4. Save it where its scope says (`A_Save`)

- Who: the `Person` lane (role `user`).
- Skill: `placement`.
- What: Where the rule lives follows its scope: a rule about how the harness works becomes a statement in a requirement or a skill in the knowledge graph; a rule about one repository goes in that repository's rulings record; a person's own working preference goes in their memory, where the platform keeps on
- Record it: `workflow_complete` with `node: "A_Save"`.
- next: → `End_Saved` (Kept as a rule)

## Done — Kept as a rule (`End_Saved`)

- The instance completes here. `workflow_next` then reports nothing enabled — that, not this line, is the record of completion.
