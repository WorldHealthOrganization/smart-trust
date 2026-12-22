<!-- GENERATED from folio-assistant-core/processes/library/reference-adjudication.bpmn by cat-harness-tools/scripts/bpmn-checklist.ts. Do not edit: change the diagram and regenerate (bun run cat bpmn:checklist). -->

# Checklist — Reference review and adjudication

> **Generated, and not the authority.** This is `folio-assistant-core/processes/library/reference-adjudication.bpmn` (process `Process_ReferenceAdjudication`) walked as a state machine. The diagram and the workflow engine decide; this list only reads them. Follow the `next:` line of each step rather than the order on the page, and record each step with the call it names, so the engine's committed state — not this list — says which edge was taken.

A block cites a source, and someone (a person, an agent, or an agent and then a person) says whether the source says what the block cites it for, where it says it, or that the block is missing a source.

## Begin — A block's reference needs review (`Start_Cited`)

- Begin here: The block's ⋮ carries a 📚 badge: it cites sources, and the badge's colour says how far they are adjudicated.
- Call `workflow_start` with `process: "Process_ReferenceAdjudication"` and the subject this run is about; keep the instance id it returns.
- next: → `Task_Provenance` (Find the passage in the source)

### 1. Find the passage in the source (`Task_Provenance`)

- Who: the `Reviewer (person or agent)` lane (role `feedback-provider`).
- Skill: `bib-review`.
- What: Open the source in the pane's PDF viewer (a held copy or an open-access mirror) and select the passage the block relies on; it becomes the provenance snapshot: page, verbatim passage, and its highlighted region.
- Record it: `workflow_complete` with `node: "Task_Provenance"`.
- next: → `Task_Review` (Say whether the source supports the block)

### 2. Say whether the source supports the block (`Task_Review`)

- Who: the `Reviewer (person or agent)` lane (role `feedback-provider`).
- Skill: `bib-review`.
- What: A verdict from adjudication-reference-support, feedback, or a reference the block is missing: one the folio or a layer it uses already holds (searched in the bibliography), or a new work as free text and Dublin Core.
- Record it: `workflow_complete` with `node: "Task_Review"`.
- next: → `Call_Submit` (Submit it (kind bib-review))

### 3. Submit it (kind bib-review) (`Call_Submit`)

- Who: the `Reviewer (person or agent)` lane (role `feedback-provider`).
- Skill: `structured-submission`.
- What: The shared submission: the record checked against the bib-review contract, carried by the transport Tool, read back with its filer.
- A subprocess (`Process_StructuredSubmission`): `workflow_next` reports its own steps; complete those — this call activity itself is not completable.
- next: → `Task_Record` (Record the review in the document's log)

### 4. Record the review in the document's log (`Task_Record`)

- Who: the `Recording workflow` lane (role `submission-recorder`).
- Skill: `bib-review`.
- What: bib-review.json beside the document, appended once per issue (an edited issue replaces its entry), standing adjudicated or proposed from author_association.
- Record it: `workflow_complete` with `node: "Task_Record"`.
- next: → `GW_Disagree` (Do a person and an agent disagree?)

### Decide — Do a person and an agent disagree? (`GW_Disagree`)

- Computable from the log (summarizeLog: disputed): the latest adjudicated verdicts of a person and of an agent on this reference for this block differ.
- Call `workflow_complete` with `node: "GW_Disagree"` and `outcome` set to the label that holds:
  - «yes» → `Call_Adjudicate` (Adjudicate the reference)
  - «no» → `GW_Act` (What does the review ask for?)

### 5. Adjudicate the reference (`Call_Adjudicate`)

- Who: the `Adjudicator` lane (role `adjudicator`).
- Skill: `adjudication`.
- What: The shared judgement, asked with this question's answers.
- A subprocess (`Process_Adjudication`): `workflow_next` reports its own steps; complete those — this call activity itself is not completable.
- next: → `GW_Ruling` (Which answer?)

### Decide — What does the review ask for? (`GW_Act`)

- Read from the recorded verdict and action.
- Call `workflow_complete` with `node: "GW_Act"` and `outcome` set to the label that holds:
  - «a citation to correct or add» → `Task_ChangeContent` (Correct the block's citation)
  - «cannot verify, or ingest» → `Task_Acquire` (Acquire the source, or ingest it)
  - «supports» → `End_Reviewed` (Reviewed, and recorded)

### Decide — Which answer? (`GW_Ruling`)

- One flow per declared code.
- Call `workflow_complete` with `node: "GW_Ruling"` and `outcome` set to the label that holds:
  - «supports» → `Task_RecordRuling` (File the ruling as a review that leads)
  - «partially supports» → `Task_RecordRuling` (File the ruling as a review that leads)
  - «does not support» → `Task_RecordRuling` (File the ruling as a review that leads)
  - «wrong reference» → `Task_RecordRuling` (File the ruling as a review that leads)
  - «cannot verify» → `Task_RecordRuling` (File the ruling as a review that leads)

### 6. Correct the block's citation (`Task_ChangeContent`)

- Who: the `Adjudicator` lane (role `adjudicator`).
- Skill: `content-author`.
- What: partially-supports, does-not-support, wrong-reference, or a missing reference: the block is changed like any content change (content-change-review), citing the right source with \cite{key}.
- Record it: `workflow_complete` with `node: "Task_ChangeContent"`.
- next: → `End_Reviewed` (Reviewed, and recorded)

### 7. Acquire the source, or ingest it (`Task_Acquire`)

- Who: the `Adjudicator` lane (role `adjudicator`).
- Skill: `bib-human-review`.
- What: cannot-verify, or a review that asked for the source to be ingested deeply: the bib-human-review acquisition ladder, then l1-document-ingestion once a copy is held.
- Record it: `workflow_complete` with `node: "Task_Acquire"`.
- next: → `End_Reviewed` (Reviewed, and recorded)

## Done — Reviewed, and recorded (`End_Reviewed`)

- The instance completes here. `workflow_next` then reports nothing enabled — that, not this line, is the record of completion.

### 8. File the ruling as a review that leads (`Task_RecordRuling`)

- Who: the `Adjudicator` lane (role `adjudicator`).
- Skill: `bib-review`.
- What: Filed as another bib-review submission by the adjudicator, so it is recorded like every other review and leads by being the latest; both earlier reviews stay beneath it.
- Record it: `workflow_complete` with `node: "Task_RecordRuling"`.
- next: → `GW_Act` (What does the review ask for?)
