<!-- GENERATED from folio-assistant-core/processes/library/private-document-store.bpmn by cat-harness-tools/scripts/bpmn-checklist.ts. Do not edit: change the diagram and regenerate (bun run cat bpmn:checklist). -->

# Checklist — Private document store

> **Generated, and not the authority.** This is `folio-assistant-core/processes/library/private-document-store.bpmn` (process `Process_PrivateDocumentStore`) walked as a state machine. The diagram and the workflow engine decide; this list only reads them. Follow the `next:` line of each step rather than the order on the page, and record each step with the call it names, so the engine's committed state — not this list — says which edge was taken.

A third-party work reaches a folio: dropped in the private store's inbox, cited in a review, or found while ingesting.

## Begin — A third-party work arrives (`Start_Arrived`)

- Begin here: Dropped in the store's inbox, cited in a reference review, or met while ingesting.
- Call `workflow_start` with `process: "Process_PrivateDocumentStore"` and the subject this run is about; keep the instance id it returns.
- next: → `Task_Licence` (Record its licence)

### 1. Record its licence (`Task_Licence`)

- Who: the `Curator (person or agent)` lane (role `library-curator`).
- Skill: `private-document-store`.
- What: licence.json: stated, with its basis, or unknown, with where it was searched.
- Record it: `workflow_complete` with `node: "Task_Licence"`.
- next: → `GW_Open` (Open, or reusable under its licence?)

### Decide — Open, or reusable under its licence? (`GW_Open`)

- Read from the licence record: CC BY, CC0, public domain, an open licence stated, or the rights holder's written permission.
- Call `workflow_complete` with `node: "GW_Open"` and `outcome` set to the label that holds:
  - «open» → `Task_Full` (Ingest it fully in the public folio)
  - «not open, or unknown» → `Task_Referenced` (Catalogue it publicly as referenced)

### 2. Ingest it fully in the public folio (`Task_Full`)

- Who: the `Curator (person or agent)` lane (role `library-curator`).
- Skill: `l1-document-ingestion`.
- What: The full L1 entry (l1-document-ingestion), its copy public.
- Record it: `workflow_complete` with `node: "Task_Full"`.
- next: → `End_Public` (Public, in full)

### 3. Catalogue it publicly as referenced (`Task_Referenced`)

- Who: the `Curator (person or agent)` lane (role `library-curator`).
- Skill: `document-intake`.
- What: referenced.json, licence.json, manifest.jsonld; no sections, blocks, structure or images (document-intake's licence check).
- Record it: `workflow_complete` with `node: "Task_Referenced"`.
- next: → `Task_Hold` (Hold the copy in the private store)

## Done — Public, in full (`End_Public`)

- The instance completes here: Nothing for the private store. `workflow_next` then reports nothing enabled — that, not this line, is the record of completion.

### 4. Hold the copy in the private store (`Task_Hold`)

- Who: the `Store owner` lane (role `private-store-owner`).
- Skill: `private-document-store`.
- What: At its path in the store (storePathFor); removed from the public folio, its history not rewritten.
- Record it: `workflow_complete` with `node: "Task_Hold"`.
- next: → `Task_Pointer` (Write the entry's pointer)

### 5. Write the entry's pointer (`Task_Pointer`)

- Who: the `Curator (person or agent)` lane (role `library-curator`).
- Skill: `private-document-store`.
- What: private-copy.json: store, path, sha256, from, retrieved, licence status, by.
- Record it: `workflow_complete` with `node: "Task_Pointer"`.
- next: → `Task_Check` (Check the folio against its store)

### 6. Check the folio against its store (`Task_Check`)

- Who: the `check:private-store` lane (role `private-store-check`).
- Skill: `private-document-store`.
- What: No copy held privately is committed publicly; every pointer names the declared store; with the store's checkout, every copy is there with the bytes recorded.
- Record it: `workflow_complete` with `node: "Task_Check"`.
- next: → `GW_Bits` (Is a part of it needed?)

### Decide — Is a part of it needed? (`GW_Bits`)

- Only for what the folio formalises or cites: a reference review asking for a deep ingest, or a statement the folio needs.
- Call `workflow_complete` with `node: "GW_Bits"` and `outcome` set to the label that holds:
  - «no» → `End_Held` (Held, and catalogued)
  - «yes» → `Task_Locate` (Locate the passage in the held copy)

## Done — Held, and catalogued (`End_Held`)

- The instance completes here: Cited by its entry; reviewers with access read it in the store. `workflow_next` then reports nothing enabled — that, not this line, is the record of completion.

### 7. Locate the passage in the held copy (`Task_Locate`)

- Who: the `Curator (person or agent)` lane (role `library-curator`).
- Skill: `bib-review`.
- What: Page, regions, first and last words, retrieved, sha256: the locator bib-review captures.
- Record it: `workflow_complete` with `node: "Task_Locate"`.
- next: → `Task_State` (State it in the folio's own words)

### 8. State it in the folio's own words (`Task_State`)

- Who: the `Curator (person or agent)` lane (role `library-curator`).
- Skill: `private-document-store`.
- What: Or an excerpt of at most a sentence or two with its fair_use note; never a proof, an example, a remark or the abstract.
- Record it: `workflow_complete` with `node: "Task_State"`.
- next: → `Task_Record` (Record the located part on the pointer)

### 9. Record the located part on the pointer (`Task_Record`)

- Who: the `Curator (person or agent)` lane (role `library-curator`).
- Skill: `private-document-store`.
- What: Appended to private-copy.json's ingested list, with what it became and when.
- Record it: `workflow_complete` with `node: "Task_Record"`.
- next: → `End_Used` (Used in part, located)

## Done — Used in part, located (`End_Used`)

- The instance completes here: A later reviewer re-finds every part in the same copy, or learns that it changed. `workflow_next` then reports nothing enabled — that, not this line, is the record of completion.
