---
$schema: folio-methodology/v1
name: propose-then-cull
title: Propose, then cull — the harness as a probabilistic program with deterministic conditioning
origin: >
  The probabilistic-programming account of conditioning: a program that
  samples and then rejects every run violating a hard constraint returns
  samples from the conditional distribution given that constraint. Church's
  `query` is defined this way and implemented as a rejection sampler
  (Goodman, Mansinghka, Roy, Bonawitz and Tenenbaum, "Church: a language for
  generative models", UAI 2008, arXiv:1206.3255, §4); the semantics of
  conditioning is Staton, Yang, Heunen, Kammar and Wood, LICS 2016,
  arXiv:1601.04943; van de Meent, Paige, Yang and Wood, arXiv:1809.10756, is
  the general introduction (it treats conditioning by likelihood weighting,
  not rejection). Its use with language models as the proposal
  — sample many candidates, keep those a program or a verifier accepts — is
  documented in the code-generation and verifier literature listed in
  §"Sources". Adopted 2026-12-04 by the owner's request to state the whole
  harness approach in these terms. The sources were checked one by one before
  this node was written; the reading list it started from contained one
  misattribution, four partly wrong entries and one off-topic id, recorded in
  docs/research-and-analysis/propose-then-cull-literature.md.
applies-when: >
  **You need to say why a harness step is trusted, or where a check belongs.**
  Use it when designing or reviewing a process, a skill's contract, a QA
  criterion, a gate or a ratchet, and the question is what makes the accepted
  output acceptable: which part generated it, which part could have refused
  it, and what that refusal measured. It also answers how a skill is chosen
  for a task (§3). It is a model of the harness's acceptance structure, not a
  method for choosing between options (`kepner-tregoe`, `mcdm-aggregation`),
  writing a computable rule (`dmn`) or deciding how much of a step should be
  deterministic (`deterministic-and-agentic`, which this node feeds).
---

# Propose, then cull

> **Status labels used on this page.** **Derived** — follows from the
> definitions by elementary probability, with the assumption named.
> **Conditional** — true if a stated assumption holds, and the assumption is
> often false here. **Reading** — an interpretation that organises the
> harness; useful, not a theorem. **Measured** — counted in this checkout on
> the date given; re-run the command rather than quote the number.

## 1. The model, in one paragraph

Everything an agent writes — a content block, a proof, a script, a work item, a
commit — is a **proposal**: a draw from a distribution nobody can write down,
shaped by the model, the prompt, the skill it was given and the context it
read. The harness does not try to make that distribution correct. It
surrounds it with **culls**: checks whose verdict on a proposal is a
deterministic function of the proposal (a schema validation, a gate script, a
Lean build, a ratchet against a baseline), plus **judgements** where no
function exists (an untainted adjudicator, a person). What leaves the harness
is what survived every cull on its path. In probabilistic-programming terms the
harness is *sample, then condition*: a gate is a hard `observe` whose
likelihood is the indicator of passing.

### What follows from that, and under which assumption

| # | statement | label |
|---|---|---|
| 1 | If proposals are drawn independently from one distribution `P`, and every proposal failing gate `g` is discarded, the accepted proposals are distributed as `P( · | g passes)`. This is rejection sampling with an indicator likelihood. | **Derived** (assumption: independent, identically distributed proposals) |
| 2 | Under the same assumption the number of proposals until one passes is geometric, with mean `1 / P(g passes)`. A gate that almost nothing passes is expensive, not strict. | **Derived** |
| 3 | Several hard gates compose by intersection: passing `g₁, …, gₖ` is the single event `g₁ ∧ … ∧ gₖ`, so the accepted distribution does not depend on the order the gates run in. Order changes only cost (cheap gates first). | **Derived** |
| 4 | A `warn` result has no effect on the accepted distribution: it is reported, not conditioned on. Only `fail` (and a required verdict that is missing) culls. | **Derived** from the verdict semantics of `block-qa` (`pass` / `fail` / `warn` / `n/a`) |
| 5 | Retries are **not** independent here. An agent that reads the failing gate's findings and revises is a sequential, adaptive search — closer to counterexample-guided synthesis than to rejection sampling — so statement 1 does not describe what is accepted after a repaired retry. | **Conditional**: statement 1 holds only for blind re-sampling |
| 6 | A gate conditions on *the gate passing*, not on *the artefact being right*. The accepted distribution is right exactly to the extent the gate's event coincides with the property it is named after. | **Derived** (it is the definition); the size of the gap is **Measured** per gate or unknown |
| 7 | A check that examined nothing must not report a pass (`no-clean-run-over-an-empty-set`): a vacuous gate is the constant likelihood 1 and conditions on nothing. | **Derived** |
| 8 | A ratchet is a gate whose event changes over time in one direction: "no more findings than the baseline", with the baseline allowed to shrink and refused when it grows. The accepted set at time `t+1` is contained in the one at `t` for the same proposals. | **Reading** of the 22 `*baseline*` files among the scripts of the layer that implements this harness's tools (**Measured** 2026-12-04) |
| 9 | A person's review is a cull with an unknown likelihood. Its value is that it can see what no gate encodes; its cost is that it is not reproducible. | **Reading** |

## 2. Where each part lives

One row per part of the model. The left column is the model's word; the right
columns are where it already exists in the graph.

| model | harness | where to read it |
|---|---|---|
| **proposal** | an agent's output inside a process step, shaped by the skill it was given | `bpmn-processes`, `skills/` |
| **the proposal's interface** | the skill's I/O contract: what it consumes and what it must emit, so a cull has a declared shape to check | `req:skill-io-contract` and the `skill-contract-declared` / `skill-contract-cohesive` criteria (being added by the I/O-contract work, 2026-12-04) |
| **hard cull, at a step** | a QA criterion with a script reviewer; `fail` blocks | `block-qa` sidecars (`.qa.json`), `qa-sweep` |
| **hard cull, at a boundary** | the gates CI runs and `bun run cat gates` mirrors; the `pre-push` precheck | `platform-gates` |
| **hard cull that refuses the write** | the commit-boundary gate: agentic on who decides, deterministic on who enforces | `deterministic-and-agentic` §"The spectrum" |
| **computed branch** | an exclusive gateway backed by a DMN table, which refuses a hand-supplied outcome | `cat-harness.processes:decision`, `dmn` |
| **declared judgement** | a gateway marked `cat-harness.processes:judgement` with its reason | `check:workflow-refs` |
| **independent cull** | the untainted checker / adjudicator pair; the producer never writes the verdict, and "could not dispatch" is a recorded third state that is never a pass | `untainted-verification` |
| **cull that ran out of facts** | adjudication, with a dispensation scoped to a version | `adjudication` |
| **ratchet** | a baseline file a check compares against; it may shrink, it may not grow | the `*baseline*` files beside each check |
| **staleness** | a verdict is hashed to its subject; edit the subject and the verdict no longer counts | `source_hashes` in `block-qa` |
| **the person** | `relaxable="false"` steps (seeing findings, deciding, writing, authorising release, publishing) and the merge tap | `ask-the-person`, `interaction-modality` |
| **proposal as a rule, not a result** | have the model emit something checkable before it runs at volume | `hybrid-llm-deterministic` |

### The pattern as a process

[`processes/process/propose-and-cull.bpmn`](../processes/process/propose-and-cull.bpmn),
run by the skill
[`propose-and-cull`](../skills/process/process-core/propose-and-cull.md) (its
I/O contract carries the facts the outcome table
[`cull-outcome.dmn`](../processes/process/decisions/cull-outcome.dmn) reads),
draws the loop every process instantiates: choose the skill, propose, run the
declared culls, then one of four outcomes — **accept**, **repair and
re-propose** (bounded), **adjudicate** (a cull could not decide), or **hand to
the person** (out of budget, or a judgement no gate encodes). It names no
domain; a concrete process is this loop with its own skill, criteria and gates
filled in.

## 3. Choosing a skill

Choosing the skill is itself a proposal. Four situations cover it.

| situation | who chooses | how | what catches a wrong choice today |
|---|---|---|---|
| **A process step** | the diagram | the BPMN activity names its skill (`processes:skill ref`) or says why none applies (`processes:no-skill reason`) | `check:workflow-refs`: the reference must resolve and a missing one must carry a reason |
| **A branch inside a process** | a DMN table, or a declared judgement | `processes:decision` computes it; `processes:judgement` records that a person or agent decides | `check:workflow-refs` counts computed, declared and undeclared gateways; undeclared is a backlog |
| **A new request, no process yet** | the agent | classifies the request (the table in *Agentic harness* §"Request classification"; `crdm-detect` for feature requests), then matches skill descriptions | **nothing deterministic.** The agent states the process it entered every turn (`process-state`), which makes the choice visible but does not check it |
| **Two skills fit, or none** | the person | one question, with options and a recommendation | `interaction-modality` |

**Measured on 2026-12-04 in this checkout.** Skill definitions may declare
`routingPatterns` (`schemas/kg/skill-package.ts`), but no code under
the MCP server that implements the tools reads the field, so a pattern written there routes
nothing. In the mounted layers, BPMN activities carry about 1,450 `skill ref`
annotations against 44 `no-skill` reasons; 19 gateways are computed and 28 are
declared judgements. Those counts include every mounted layer and are a
snapshot, not a target.

**What is missing**, each filed as a work item under the epic named in §5:

1. no check that two skills' descriptions do not claim the same trigger (an overlap check);
2. no check that every request class in the classification table reaches a process or a skill (a coverage check);
3. no "which skill applies to this?" lookup that an agent can ask instead of matching descriptions from memory;
4. `routingPatterns` is declared and unread: either a consumer is written or the field goes to the bin;
5. the skill an agent chose outside a process is not recorded anywhere a later check could read.

## 4. What this explains, and what it does not claim

**It explains** why the harness invests in gates rather than in better
prompts alone (statements 1–3: the gate fixes what is accepted, whatever the
proposal distribution), why a check that saw nothing is treated as a defect
(statement 7), why a producer may not grade its own output (an agent's
verdict on its own proposal is not independent of the proposal), and why
baselines only shrink (statement 8).

**It does not claim** that the accepted output is correct. It is correct
exactly where the culls encode correctness, and the harness's own history
records gates that passed over defects (statement 6). It does not claim the
proposals are independent — usually they are not (statement 5) — so no
acceptance rate measured here is a probability of anything without that
caveat. It does not put a number on any LLM's proposal distribution. It does
not say how much of a process should be deterministic; that agenda is
`deterministic-and-agentic`, which records it as open. And it is not a formal
semantics of the harness: the probabilistic-programming vocabulary is used
where the correspondence is exact (rejection by an indicator) and labelled a
**Reading** everywhere else.

## 5. Sources and follow-up

The literature, each entry checked against the page it came from, with what
it supports and what it does not, is
[`docs/research-and-analysis/propose-then-cull-literature.md`](../docs/research-and-analysis/propose-then-cull-literature.md).
Follow-up skills, tools, process changes and gates suggested by that reading
are work items under one epic, listed at the end of that page.
