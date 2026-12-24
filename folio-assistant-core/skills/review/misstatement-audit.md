---
name: misstatement-audit
description: >-
  Ask of one KG node "are there misstatements in this node?" and answer it
  thoroughly: list every assertion the node makes (identities, values,
  attributions, scope words, status words, comparisons, inputs), check each
  against an authority, and code it correct, false, overclaim, loose or
  unverifiable, for QA criterion `misstatement`, by a reviewer who did not
  write the node. The general process; instances add overlays naming their
  authorities and mechanical checks. Use when auditing a node, an abstract, a
  chapter or a corpus for false, overclaimed or loose statements.
user_invocable: true
allowed-tools: Read Grep Glob Bash WebFetch
input: https://litlfred.github.io/folio-assistant/cat-harness/skills/shared/target.schema.json
output: https://litlfred.github.io/folio-assistant/cat-harness/skills/shared/findings.schema.json
---

# Misstatement audit

The question is the owner's (2026-12-15): **are there misstatements in this KG
node?** It is QA criterion `misstatement` (cat-harness-tools,
`pipeline/qa-criteria-registry.ts`, domain `misstatement`), agent-adjudicated.

A misstatement is an assertion that says more, less or other than what is
true of the thing it names. That covers three degrees, and the review is
thorough about all three:

- **false**: the authority contradicts it;
- **overclaimed**: true of something narrower than what the sentence says, so a
  quantifier, a status or a comparison is stronger than the evidence;
- **loose**: a reader can take it in a sense that is false, because a word is
  doing less work than it seems to (*is* for *is represented by*, a result
  stated without the equivalence it holds up to).

The cases that started this: a paper called a two-component link a
"Whitehead-pair", and a census lookup returns a different 2-bridge link; and an
abstract review found ten loose statements in one paragraph, among them "no
fitted constants" where one constant is fitted, a "closer match" that is 9.7σ
off and was not an independent test, "particles are braids on the surface"
where they are braids that interact on it, a conditional result with no status
word, and a result that holds only up to scale stated without the qualifier. Every
other criterion passed that node, because each reads a node against its own
declarations, and a wrong name agrees with all of them. Only an outside
authority catches it.

## What counts as an assertion

Read the node's prose (`.md`) and its declarations (`.ts`: title, fields,
captions, `uses[]` labels). Write down every sentence or field that says
something checkable about something other than the node itself. The kinds:

| kind | example | the authority is |
|---|---|---|
| identity | "this link is the Whitehead link"; "code X is *fever*" | a census, registry or code system, looked up |
| value | a quoted number, volume, constant, threshold | a computation re-run, or the dataset it came from |
| attribution | "Theorem 3 of [Smith 2004]"; "WHO recommends …" | the cited source, opened at the place cited |
| count or date | "seven chapters", "adopted in 2019" | the thing counted, or the record dated |
| cross-node | "as shown in §4.2", "by Lemma 7" | the other node, read |
| definition use | a term used in a sense other than the glossary's | the glossary term |
| scope | "no fitted constants", "nothing else is tuned", "all", "only", "unique" | the inputs actually used: the calibration list, the script, the `uses[]` chain |
| status | a result stated with no status word, or a stronger one than it has | the node's own status and every upstream node's: a claim downstream of a conditional or a conjecture carries that word |
| comparison | "a closer match", "agrees with", "independent test" | the numbers and their uncertainties: the deviation in σ, and whether the compared value was an input |
| identification | "X *is* Y" where the node shows X is represented by, acts on, or is a class of Y | the construction in the node or the node it cites |
| inputs | "predicts", "derives", "with no free parameter", where the computation has inputs the sentence does not name | the computation's own input list |
| currency | a condition, ruling or status that a later one replaced | the folio's current rulings and the current upstream node |
| landed | a result cited as established that exists only in an unmerged draft | the default branch: the node, merged |
| vocabulary | a word that, in the subject's usual sense, names something the folio rejects or does not mean ("loop corrections" read as virtual-particle loops) | the folio's glossary and its excluded terms |
| qualification | a result true only up to scale, sign, conjugacy, or on a range that starts somewhere other than stated | the statement it rests on, with its qualifiers |

Leave out the node's own definitions (they stipulate, they do not report).
A conjecture or an opinion is in scope only for its marking: if it is marked
as such, it passes; if it reads as a result, it is an `overclaim`. Read
summaries, abstracts and introductions with the most care: they restate
results in fewer words, and the qualifiers are what gets dropped. The node's principal proposition is in scope, but if its
falsity is a mathematical question it is also `da-false-claim`: record it here
and name that id, so it is not adjudicated twice. Likewise a citation that
does not support its use is also `da-citation-misuse`.

## The process

It runs as the QA-criterion case of adjudication,
`cat-harness/processes/process/criterion-adjudication.bpmn`, in this order:

1. **Run the mechanical checks first.** Every automated criterion an overlay
   declares for this node's instance runs, and its result goes to the
   adjudicator as evidence. Run, not passed: a check that fails or cannot run
   is evidence too, recorded as such and never as a pass.
2. **List the assertions** in the table above, one row each: the quoted text,
   its line, its kind.
3. **Check each one against its authority**, using the overlay for the node's
   instance where one exists. Record what was consulted (a URL, a command and
   its output, a file and line) and what it returned. A lookup you did not
   run is not evidence; say "not checked" rather than infer.
4. **Give each assertion a code**: `correct`; `false` (the authority
   contradicts it); `overclaim` (a quantifier, status word or comparison is
   stronger than the authority supports, including a missing status word);
   `loose` (true only under a reading the text does not state: an *is* that
   should be *is represented by*, a dropped "up to"); or `unverifiable` (no
   authority could be reached; name what was tried).
5. **Give the node a verdict** from those codes: `fail` if any assertion is
   `false` or `overclaim`, `warn` if any is `loose` or `unverifiable`, `pass`
   if all are `correct`, `n/a` if the node asserts nothing checkable.
6. **Record it** in the instance's QA attestation store
   (`<instance>/test/attestations/block-qa/…`, `qa-attestations/v1`), as a
   `criteria.misstatement` entry whose `reviewer.kind` is `agent` or `human`.
   Never a `.qa.json` sidecar beside the block. A folio's own verdict tool,
   where it has one, writes this entry; use it rather than writing JSON by
   hand.

Each finding states the fix in a sentence: the assertion as it should read,
with the authority that says so. The finding does not edit the node; the
author or the editor does.

## Independence

The reviewer is never the author. A node is audited by an agent or person
other than whoever last changed its text, and the entry names both. A session
that wrote or edited a node in the same change set does not adjudicate it,
however obvious the answer; it hands the node to another reviewer. An
author's own check is welcome as evidence in step 1, never as the verdict.

## Overlays: one per subject

This process is the same for every instance. What differs is which authority
answers which assertion kind, and which of those lookups a script can do. An
instance that knows its subject ships an **overlay**: a skill named
`misstatement-audit-<instance>` beside its other skills, which gives

- the authorities for its subject, per assertion kind, with how to query each;
- the patterns that mark an assertion of each kind in its prose;
- any **mechanical seed checks**: an automated criterion
  `misstatement-<what>` declared in the QA registry with
  `checker_contributed: true` and scoped by `adapters` or `profiles`, whose
  checker the instance contributes through a `qa-checkers/` node. A seed check
  flags candidates; it never writes the `misstatement` verdict itself.

Overlays planned with this skill:

| instance | subject | authorities | seed check |
|---|---|---|---|
| `folio-assistant-sci` | mathematics and physics | knot and link censuses (KnotInfo, LinkInfo, SnapPy), OEIS, LMFDB, CODATA | braid word, link name and hyperbolic volume agree (SnapPy) |
| `smart-base` | WHO SMART Guidelines | the code systems and value sets a DAK names, the WHO guideline it cites | each code cited in prose resolves in its system with the display given |

An instance without an overlay is still audited: the reviewer finds an
authority per assertion as step 3 says, and notes that the instance has no
overlay yet.

## Why a judgement and not a script

A lookup can say what a link is. Only a reader can say that a sentence called
it something else, because the sentence may name it by a nickname, a
notation, or a description. So `misstatement` stays `automated: false`, and
the scripts it can use are its overlays' seed checks.
