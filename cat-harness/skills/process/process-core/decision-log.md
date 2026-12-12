---
name: decision-log
description: >
  Record every decision, by a person, an agent or a gate, as an item of one
  decision log: what was decided, who took part, which alternatives were
  considered, what was debated, on whose authority, the evidence, and what it
  changed. Open and closed decisions sit in one list. Read the log when a new
  research thread starts, when work heads for publication, and when a PR
  enacts a decision.
input: https://litlfred.github.io/folio-assistant/cat-harness/skills/shared/target.schema.json
output: https://litlfred.github.io/folio-assistant/cat-harness/skills/shared/change-set.schema.json
---

# Decision log

Owner, 2026-12-11 (cleaned from dictation): keep a decision log as a general,
documented process, not only for the owner but for any kind of decision-making,
human or agent. Each entry says who took part, what was decided and what was
debated. It needs a skill, a contract and a visualiser, it serves as provenance
for references and PRs, it is part of the list of open and closed items, it
says where it is reviewed (a new research thread, work going to publication),
and it reuses the adjudication already running in the reference-architecture
public-comment work rather than inventing a new one.

| Piece | Path |
|---|---|
| Record contract | [`schemas/skills/decision-log/decision-record.schema.json`](../../../schemas/skills/decision-log/decision-record.schema.json) (`decision-record/1.0.0`) |
| Process | [`processes/process/decision-log.bpmn`](../../../processes/process/decision-log.bpmn) (`Process_DecisionLog`) |
| Requirement | [`skills/requirements/decision-log.json`](../../requirements/decision-log.json) (`req:decision-log`, derived from `req:agent-workflow`) |

## One lifecycle, abstracted from public comment

`Process_PublicComment` (folio-assistant-core) already adjudicates thousands
of comments: ingest, triage by a review coordinator, recommendation by a
committee, decision by an editor, the edit by an author, review of the
change-set. Strip the subject and that is every decision:

| public comment | decision log | role |
|---|---|---|
| ingest | **raise** | raiser (`feedback-provider`) |
| triage, duplicate | **triage**, duplicate, supersede | triager (`review-coordinator`) |
| committee recommendation | **recommend** (options + debate) | recommender (`reviewer`) |
| editor decides | **decide** | decider (`adjudicator`; the owner, an editor, a gate, a granted agent) |
| author edits on a branch | **enact** (PR cites the record) | enactor (`authoring-agent`, `author`) |
| change-set review | **review** | reviewer |
| withdraw | withdraw | raiser |

A public comment, a QA adjudication (`adjudication`), an answered decision
card (`ask-the-person`), a merge gate's verdict (`decision-audit`) and an
agent's choice inside a grant are all instances. Each adds its own fields in
its own schema and keeps a pointer to a decision record; none restates the
lifecycle.

## Synthesis: one adjudication for every open question

The reference-architecture work runs several adjudications that turn out to be
the same machine with different subjects: public comments
(`Process_PublicComment`), their change-sets (`public-comment-change`: edit
on a branch, staging review, an independent QA gate, incorporate on merge),
reference checks (`reference-adjudication`: a reviewer's verdict, adjudicated
when a person and an agent disagree, a closed set of answers), translations
(`translation-adjudication`) and criterion adjudication (`adjudication`).
Abstracted, every one is an **open question** moving to a **closed answer**
through the same ten moves. The decision log is that machine with the subject
left generic.

1. **Raise and anchor.** Every question is placed on what it is about (a
   block, a file, a PR, a claim) and gets a stable id. Unanchored questions
   are not lost; they are triaged first.
2. **Triage at a three-way gate.** Duplicate (close, point at the original);
   plain (the decider can answer at once); to be weighed (gather views).
   Superseding an earlier answer is found here, not later.
3. **Group.** Many raised questions that one change would answer are grouped
   under one proposal (a change-set; `groups` / `groupedIn`), and the
   proposal's requirements are agreed before anyone works on it.
4. **Recommend.** Each feedback provider (script, agent, person) gives a view
   with what it read. Views go into `debate`; options into `options`.
5. **Adjudicate on disagreement.** Where providers disagree (above all a
   person and an agent), an adjudicator settles it with a reason citing the
   findings, or asks a clarifying question; it never guesses intent. The
   judgement is scoped to the subject as it stood and is not precedent.
6. **Decide by the role with the authority**, choosing from the process's
   closed set of outcomes (`outcome`), with the anchor of that authority.
7. **Enact on a branch.** The edit cites the record ids it answers.
8. **Independent QA gate.** Someone who did not make the change checks that
   the change does what was decided, no more; a failure goes back to step 7
   (`qa-fail`), a pass moves on (`qa-pass`).
9. **Incorporate on merge, and cascade.** Merging closes the change-set as
   enacted, and every grouped question with it.
10. **Exit at any time** by withdrawal, duplicate or supersession; each is a
    closed state, never a deletion.

Open questions are the records in moves 1 to 6; closed questions are those
past 6 or exited by 10. A public comment, a change-set, a reference check, a
translation dispute, an owner's card and a PR are each just a `kind`.

## A change-set is an open decision

In the reference-architecture review a change-set (`changeset/1.0.0`, one
proposed edit grouping the comments it answers) is itself an open question
until it is adjudicated: `proposed`, `discussing`, `editing`. The same holds
for a pull request: opening it asks "should this change land?". So a
change-set is a decision record of kind `change-set`:

| change-set / PR | record status |
|---|---|
| proposed, draft PR | raised |
| discussing, PR ready for review | recommended |
| editing (decided to make the change) | decided |
| merged | enacted |
| closed unmerged | withdrawn |

The PR or changeset is a `pull-request` (or `decision`) source, its author a
`raiser` or `enactor`, its reviewers `recommender`s, and whoever merges or
closes it the `decider`. The PRs that never landed stay in the closed list,
which is the provenance of what was tried and not taken.

## Every open question sits under a milestone

A record names its `milestone` (a work-plan milestone or epic id). The
milestone is the unit a person tracks; it is done when every record under it
is closed. A register of open questions, such as a paper's table of named
choices, is one milestone, and its table is generated from the records
(`extensions` keeps the columns the table needs), so the register and the log
cannot drift apart. The same viewer serves the log and every such register,
filtered by milestone.

## Large tables: 19 inline, the rest behind "see more"

Owner, 2026-12-11: a generated table of open questions shows at most **19
top-level open items** inline. Past that, the website puts the rest (and the
closed items) behind a "see more" control, and the PDF moves them to an
appendix that the inline table links to. A registry as large as the
reference architecture's open questions is the case this is for.

## Open and closed items

A decision record is a todo kind. **Open**: `raised`, `triaged`,
`recommended`, a question still to be settled, with who must settle it.
**Closed**: `decided`, `enacted`, `closed`, `withdrawn`, `duplicate`,
`superseded`. The visualiser shows both lists; a board that reads todos reads
them too.

## What a record must hold

- `decides`: the question, as what will differ.
- `participants`: everyone who raised, argued, decided, relayed or enacted,
  provider-qualified (`github:litlfred`, `agent:coordinator`). A relayer is
  never recorded as the decider.
- `options`: every alternative considered, the chosen one marked. A
  back-filled record may know only the option taken; say so rather than
  invent the others.
- `debate`: positions taken, by whom, with a source.
- `authority`: `own-tap`, `own-words`, `standing-rule`, `delegated`, `gate`,
  or `unrecorded`. Each but the last cites its anchor in `sources`.
- `statement`: the **cleaned** outcome.
- `sources` and `effects`: links both ways; PRs, cards, messages, beans,
  files, KG nodes.

## Cleaned, not verbatim

Decisions given by voice arrive with transcription errors. The log's
`statement` and `title` are a faithful paraphrase: errors fixed, filler
dropped, every identifier kept, nothing added. The verbatim words stay where
they were said; `sources[].quote` may carry an excerpt for provenance, and a
view shows it only on request. A paraphrase that changes meaning is a defect:
when unsure, quote.

## Where the log is read

1. **A new research thread starts.** Before deriving anything it reads every
   active record whose topics or effects touch its subject: open ones first
   (it may be the one they wait on), then superseded chains, so it does not
   revive a reversed choice.
2. **Work heads for publication.** A decision-chain review: for each claim,
   choice and convention in the release, the record that decided it, that the
   record is still active, and that its authority is recorded. Open records
   touching the release go to the decider before release.
3. **A PR enacts a decision.** Its body carries `Decisions: DR-0042, DR-0107`.
   The reviewer checks each id resolves, is decided and not superseded, and
   the record gains the PR in `effects`. This is the provenance a reference or
   a PR cites.

## Rules

- **Record in the same turn.** A decision taken and not logged in that turn is
  lost the moment the session ends.
- **Never overwrite; supersede.** A reversed decision gets a new record with
  `supersedes`, and the old one moves to `superseded` with `supersededBy`.
- **No authority invented.** A tap claimed without its card id is
  `unrecorded`, never `own-tap`.
- **One record per decision**, stable `DR-` id, one file each, so churn is a
  line per change (`git-friendly-churn`).

Related: `decision-audit` (why a QA decision went as it did; its Decision is
cited from the record), `decision-comparison` (what the person sees before
deciding), `ask-the-person` (how the question is put), `adjudication`.
