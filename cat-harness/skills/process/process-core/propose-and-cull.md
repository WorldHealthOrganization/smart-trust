---
name: propose-and-cull
description: >-
  Run one step as propose-then-cull: declare the skill and the culls before
  proposing, propose in the skill's output shape, record one verdict per cull
  from someone other than the producer, and let the cull-outcome decision
  table say accept, repair, adjudicate or ask the person. Also how a skill is
  chosen for a step, and what checks that choice. Process:
  processes/process/propose-and-cull.bpmn.
input: schemas/skills/propose-and-cull/input.schema.json
output: schemas/skills/propose-and-cull/output.schema.json
uses-methodology:
  - propose-then-cull
satisfies:
  - "req:propose-and-cull#declared-culls"
  - "req:propose-and-cull#producer-is-not-the-checker"
  - "req:propose-and-cull#outcome-is-computed-or-declared"
  - "req:propose-and-cull#no-vacuous-pass"
  - "req:propose-and-cull#blind-round-trip"
  - "req:propose-and-cull#mechanical-qa-everywhere"
  - "req:propose-and-cull#bounded-repair"
  - "req:propose-and-cull#clarify-not-guess"
  - "req:propose-and-cull#checks-before-adjudication"
---

# Propose and cull

> Skill id: `propose-and-cull` · Package: `process-core` · Process:
> [`propose-and-cull.bpmn`](../../../processes/process/propose-and-cull.bpmn) ·
> Methodology: [`propose-then-cull`](../../../methodologies/propose-then-cull.md)

Everything an agent writes is a proposal. What is kept is what survived the
culls declared for that step. This skill is how to run one step that way, so
that the outcome is read off a record rather than asserted.

## The run

1. **Declare first** (`A_ChooseSkill`). Fill the input: the step, the skill
   and who chose it, every cull with its kind and whether it is required, the
   repair budget, and whether the step is `relaxable="false"`. An empty cull
   list is refused by the schema: a step with no cull accepts everything.
2. **Propose** (`A_Propose`) in the shape the chosen skill's output schema
   declares. Where you can, propose a rule a program executes rather than a
   result ([`hybrid-llm-deterministic`](../../../methodologies/hybrid-llm-deterministic.md)).
3. **Run the culls** (`G_RunCulls`). One verdict per cull, hashed to the
   proposal. The producer never writes a verdict on its own proposal
   ([`untainted-verification`](untainted-verification.md)). A cull that
   examined nothing is `could-not-decide`, never `pass`.
4. **Derive the facts** and let
   [`cull-outcome.dmn`](../../../processes/process/decisions/cull-outcome.dmn)
   decide. Nobody picks the branch by hand.
5. **Repair** (`A_Repair`) against the findings, spending one unit of budget,
   or go to [`adjudication`](adjudication.md), or ask the person through
   [`interaction-modality`](../../conduct/conduct-core/interaction-modality.md).

## Deriving the facts

| fact | `yes` when |
|---|---|
| `personRequired` | the input says so, or a declared cull has kind `judgement` |
| `undecided` | any required cull is `could-not-decide` |
| `failed` | any required cull is `fail`, or a required cull has no verdict |
| `repairsLeft` | `round` < `repairBudget` |

`warn` sets none of them: it is reported and never conditioned on. `n/a` on a
required cull is a pass only when the criterion's own applicability rule says
it does not apply; otherwise record `could-not-decide`.

## Which culls every step declares

Two culls apply to every step that keeps something an agent wrote
([`req:propose-and-cull`](../../requirements/propose-and-cull.json)):

- **A blind round trip**
  ([`blind-round-trip.bpmn`](../../../processes/process/blind-round-trip.bpmn)).
  A party that did not write the content reconstructs it from the content
  alone, and another compares that with the intent. The content kind selects
  how ([`round-trip-method.dmn`](../../../processes/process/decisions/round-trip-method.dmn)):
  translation is back-translated, code is restated as behaviour, narrative as
  claims. Declare it with kind `independent-check`.
- **The mechanical QA**, the same set at every boundary: the agent author
  before committing, a human author before committing, and again at merge and
  at publish, all through [`platform-gates`](platform-gates.md). Declare each
  with kind `script`, `gate` or `ratchet`.

The rest are context: the criteria of the content being written and of the
process being run.

## Before anything is adjudicated

Every mechanical check that applies is run first, and its verdict is
recorded. The checks must have run; they need not have passed, because a
failing check is often the reason the case reached adjudication. The QA report
with those verdicts, failures and could-not-run included, is part of what the
adjudicator is given. It still never sees the artefact itself
(`req:propose-and-cull#checks-before-adjudication`).

## When the adjudicator has a question

An adjudicator that cannot judge without knowing what was meant asks the
author or editor, about intent only, through
[`clarification.bpmn`](../../../processes/process/clarification.bpmn), and
does not guess. If the answer is a rule that holds beyond this case, the person
is asked whether to keep it, and a kept rule goes where its scope says: the
knowledge graph for a harness rule, the repository's rulings record for a
repository rule, the person's memory for a working preference
(`req:propose-and-cull#clarify-not-guess`).

## Choosing the skill

The skill is itself a proposal, so its choice is recorded in `skill.chosenBy`.

| situation | `chosenBy` | what checks it today |
|---|---|---|
| a BPMN step | `diagram` (the step's `processes:skill ref`) | `check:workflow-refs`: the ref resolves, or a `no-skill` reason is given |
| a branch inside a process | `decision-table` (a `processes:decision`) or `person` (a declared `processes:judgement`) | `check:workflow-refs` counts undeclared gateways |
| a new request, no process | `agent-classification`, with `reason` naming the request class | nothing deterministic yet; say the process entered ([`process-state`](../workflow/process-state.md)) |
| two skills fit, or none | `person`, one question with a recommendation | [`interaction-modality`](../../conduct/conduct-core/interaction-modality.md) |

The third row is the gap. Its follow-up work (an overlap check between skill
descriptions, a coverage check from request classes to skills, a lookup an
agent can ask, a reader for the unread `routingPatterns` field, and recording
the choice) is in the work plan under the propose-then-cull epic.

## What this does not claim

The accepted output is right only as far as the culls encode rightness. A
repaired retry is an adaptive search, so an acceptance rate over retries is
not the probability the methodology's statement 1 describes. See the
methodology's §4.
