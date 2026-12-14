<!-- GENERATED from folio-assistant-core/processes/content/structured-submission.bpmn by cat-harness-tools/scripts/bpmn-checklist.ts. Do not edit: change the diagram and regenerate (bun run cat bpmn:checklist). -->

# Checklist — Structured submission

> **Generated, and not the authority.** This is `folio-assistant-core/processes/content/structured-submission.bpmn` (process `Process_StructuredSubmission`) walked as a state machine. The diagram and the workflow engine decide; this list only reads them. Follow the `next:` line of each step rather than the order on the page, and record each step with the call it names, so the engine's committed state — not this list — says which edge was taken.

Someone has a structured record for a folio's process: feedback on a block, a review of a reference, a translation review.

## Begin — A record to hand over (`Start_Record`)

- Begin here: A person or an agent has something of a declared kind to tell a folio's process.
- Call `workflow_start` with `process: "Process_StructuredSubmission"` and the subject this run is about; keep the instance id it returns.
- next: → `Task_Capture` (Capture the record against its kind)

### 1. Capture the record against its kind (`Task_Capture`)

- Who: the `Submitter (person or agent)` lane (role `feedback-provider`).
- Skill: `structured-submission`.
- What: Fill the kind's fields: from a page (which prefills the block, the source and the passage selected in a PDF), from the kind's issue form on GitHub, or as JSON for the Tool.
- Record it: `workflow_complete` with `node: "Task_Capture"`.
- next: → `GW_Valid` (Does it meet the kind's contract?)

### Decide — Does it meet the kind's contract? (`GW_Valid`)

- Computable: the kind's schema parses it or it does not.
- Call `workflow_complete` with `node: "GW_Valid"` and `outcome` set to the label that holds:
  - «yes» → `Task_Submit` (Submit through the transport)
  - «no: the reason is shown» → `End_Fix` (Corrected before it is sent)

### 2. Submit through the transport (`Task_Submit`)

- Who: the `Transport (Tool)` lane (role `submission-transport`).
- Skill: `structured-submission`.
- What: A prefilled new issue (copy-then-open past the URL limit), gh issue create with the body in a file, or the kind's form.
- Record it: `workflow_complete` with `node: "Task_Submit"`.
- next: → `Task_ReadBack` (Read the record and its filer back)

## Done — Corrected before it is sent (`End_Fix`)

- The instance completes here. `workflow_next` then reports nothing enabled — that, not this line, is the record of completion.

### 3. Read the record and its filer back (`Task_ReadBack`)

- Who: the `Recording workflow` lane (role `submission-recorder`).
- Skill: `structured-submission`.
- What: fromIssueEvent: the kind from the label or title, the record from its fence or, for a form filed on GitHub, from the form's sections through the same field paths, and the filer from author_association.
- Record it: `workflow_complete` with `node: "Task_ReadBack"`.
- next: → `GW_Readable` (Readable as its kind?)

### Decide — Readable as its kind? (`GW_Readable`)

- The same schema again, on what arrived: an edited issue can break what the page sent.
- Call `workflow_complete` with `node: "GW_Readable"` and `outcome` set to the label that holds:
  - «yes» → `Task_Handover` (Hand it to the kind's process)
  - «no» → `End_Refused` (Refused, with the reason on the issue)

### 4. Hand it to the kind's process (`Task_Handover`)

- Who: the `Recording workflow` lane (role `submission-recorder`).
- Skill: `structured-submission`.
- What: The process the kind is bound to in review-binding.ts: reference-adjudication.bpmn for bib-review, contributor-feedback.bpmn or public-comment.bpmn for block-feedback, the harness's translation-review-adjudication.bpmn for translation-adjudication.
- Record it: `workflow_complete` with `node: "Task_Handover"`.
- next: → `End_Handed` (With the process that acts on it)

## Done — Refused, with the reason on the issue (`End_Refused`)

- The instance completes here: Nothing is recorded; the issue says what to correct, and an edit is read again. `workflow_next` then reports nothing enabled — that, not this line, is the record of completion.

## Done — With the process that acts on it (`End_Handed`)

- The instance completes here. `workflow_next` then reports nothing enabled — that, not this line, is the record of completion.
