<!-- GENERATED from cat-harness/sdlc/processes/before-after-preview.bpmn by cat-harness-tools/scripts/bpmn-checklist.ts. Do not edit: change the diagram and regenerate (bun run cat bpmn:checklist). -->

# Checklist — Before/after preview

> **Generated, and not the authority.** This is `cat-harness/sdlc/processes/before-after-preview.bpmn` (process `Process_BeforeAfterPreview`) walked as a state machine. The diagram and the workflow engine decide; this list only reads them. Follow the `next:` line of each step rather than the order on the page, and record each step with the call it names, so the engine's committed state — not this list — says which edge was taken.

Show a reviewer a change to anything rendered (a docs site, a paper's PDF, a FHIR IG, a deck, a screen) as a fair before/after pair with a count, and turn what the reviewer says into work.

## Begin — A rendered change to show (`Start_BAP`)

- Begin here.
- Call `workflow_start` with `process: "Process_BeforeAfterPreview"` and the subject this run is about; keep the instance id it returns.
- next: → `A_Build` (One build, one variable)

### 1. One build, one variable (`A_Build`)

- Who: the `Authoring agent` lane (role `authoring-agent`).
- Skill: `before-after-preview`.
- What: Prefer one build with the change toggled; else base and head built with the same tooling; a local build against a published one only as a last resort, said in the first line.
- Record it: `workflow_complete` with `node: "A_Build"`.
- next: → `A_Capture` (Capture both shots, settled)

### 2. Capture both shots, settled (`A_Capture`)

- Who: the `Authoring agent` lane (role `authoring-agent`).
- Skill: `before-after-preview`.
- What: Lazy media eager, one full scroll, network idle, fonts ready, smooth scrolling off; then shoot before and after at each viewport and scheme that matters (skill §2, §4).
- Record it: `workflow_complete` with `node: "A_Capture"`.
- next: → `A_Measure` (Count k of n, with the method)

### 3. Count k of n, with the method (`A_Measure`)

- Who: the `Authoring agent` lane (role `authoring-agent`).
- Skill: `before-after-preview`.
- What: A yes/no question asked at many positions, before and after, from the rendered geometry; the method tried on a known positive and a known negative first (skill §3).
- Record it: `workflow_complete` with `node: "A_Measure"`.
- next: → `GW_Ready` (Ready to show?)

### Decide — Ready to show? (`GW_Ready`)

- Computed from two measured facts: do the shots line up, and does the count carry a validated method.
- Computed by the DMN table `decisions/preview-check.dmn#Decision_PreviewCheck`: call `workflow_complete` with `node: "GW_Ready"` and the `facts` it reads — the table returns the branch; pass no `outcome`.
  - «recapture» → `A_Capture` (Capture both shots, settled)
  - «measure» → `A_Measure` (Count k of n, with the method)
  - «publish» → `A_Publish` (Publish clean pairs, words outside)

### 4. Publish clean pairs, words outside (`A_Publish`)

- Who: the `Authoring agent` lane (role `authoring-agent`).
- Skill: `before-after-preview`.
- What: Each picture shows only the rendered page: no arrows, boxes, labels or notes drawn on it, and before and after are separate images, never one composite.
- Record it: `workflow_complete` with `node: "A_Publish"`.
- next: → `R_Look` (Look and comment)

### 5. Look and comment (`R_Look`)

- Who: the `Reviewer` lane (role `feedback-provider`).
- Skill: `staging-review`.
- What: The reviewer compares the pairs and reads the count; each comment names a pair or a position.
- Record it: `workflow_complete` with `node: "R_Look"`.
- next: → `GW_Feedback` (Changes asked for?)

### Decide — Changes asked for? (`GW_Feedback`)

- `yes` turns the comments into work; `no` accepts the change as shown.
- Call `workflow_complete` with `node: "GW_Feedback"` and `outcome` set to the label that holds:
  - «no» → `End_Accepted` (Accepted as shown)
  - «yes» → `A_Work` (Turn comments into work items)

## Done — Accepted as shown (`End_Accepted`)

- The instance completes here. `workflow_next` then reports nothing enabled — that, not this line, is the record of completion.

### 6. Turn comments into work items (`A_Work`)

- Who: the `Authoring agent` lane (role `authoring-agent`).
- Skill: `before-after-preview`.
- What: One work item per comment, linking the pair it is about (skill §8).
- Record it: `workflow_complete` with `node: "A_Work"`.
- next: → `End_Changes` (Changes queued)

## Done — Changes queued (`End_Changes`)

- The instance completes here. `workflow_next` then reports nothing enabled — that, not this line, is the record of completion.
