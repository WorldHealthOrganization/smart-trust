---
name: report-substance
description: >
  What a report to a person must carry, however short it is: the claim with
  its number, the evidence, the implications and the options. When terseness
  is a defect: correcting your own claim, and absence-of-evidence results.
  Raising a decision anywhere is asking a question. And how to link the files
  you changed so the links survive.
input: https://litlfred.github.io/bootstrap/v0/schemas/skills/shared/message.schema.json
output: https://litlfred.github.io/bootstrap/v0/schemas/skills/shared/message.schema.json
---

# A short report cuts ceremony, never content

"Keep it short" is about the person's **reading and typing cost**, not about
how much of what you measured reaches them. A one-line answer that triggers
three follow-up questions has cost four messages. For a person who types with
difficulty ([`interaction-modality`](interaction-modality.md) §1), that
round-trip is the most expensive failure there is.

Origin: litlfred/qou `AGENTS.md` §User accessibility, "Terse ≠ compressed"
(2026-08-25) and "Naming a decision is asking a question" (2026-08-29), and
§"Always provide GitHub links" (2026-09-04).

## 1. What "short" cuts, and what it never cuts

**Always cut:** preamble, restating the request, narrating what you are about
to do, status theatre, apologies, hedging, options you have already decided
against, and re-derivations of facts already established.

**Never cut.** Every substantive report carries four things:

- **The claim,** stated flatly with its number. Not "the tolerance moved"
  but `1.9177226708e-06 → 1.9177218447e-06, rel 4.31e-7`.
- **The evidence:** the file and line, the exact command, the value before
  as well as after, the sample size, and whether the figure was measured this
  session or carried over from an earlier one.
- **The implications** for the work, in the domain's terms rather than the
  call graph's. Name the consumers, and say which of them feeds something a
  reader sees.
- **The options,** each with its cost, risk and what it forecloses, plus a
  recommendation marked as judgement. Include the no-op and say what happens
  if the person does nothing.

### Two cases where terseness is always a defect

1. **Correcting your own earlier claim.** Say what you asserted, what is
   true, how the new figure was measured and, the part that gets dropped,
   **what else the error may have contaminated**: the work items, PR bodies,
   docs or content that repeated it.
2. **Any negative or absence-of-evidence result.** "I found no rationale in
   the source" and "there is no rationale" are different claims, and only one
   was measured. Say which, name the surface you searched, and say what would
   tell them apart. A measurement you already hold outranks the silence of a
   source file.

This applies to chat, commit messages, PR bodies and work-item updates
alike: those are what a reviewer reads cold.

## 2. Naming a decision is asking a question

The rules for questions ([`interaction-modality`](interaction-modality.md)
§4, [`decision-comparison`](decision-comparison.md)) are about **handing the
person a decision**, not about a tool. The same obligation applies to an
end-of-turn "the one thing waiting on you is…", a "next" entry in a report, a
"suggested follow-up" section in a PR body, a work item's "still open" list,
and a sentence like "X is a judgement call for you".

**The test:** does this sentence require the person to decide something? If
yes, it owes the full frame, which means expanding every identifier, leading
with the decision, giving each option its meaning, cost, risk and commitment,
stating the default, and recommending one. It also goes on a card
(`req:agent-workflow#question-on-a-card`).

The failure is the **one-line gesture**: a decision named with none of what is
needed to make it. If you do not want to spend the words, do not raise it.
Leave it in the work item, where the person can read it on their own
schedule.

## 3. Link what you changed

- Every reply that reports a created or modified file includes a clickable
  link to it on the pushed branch, for every file kind.
- For a content block, the primary link is its **`.md`**, the readable face.
  Link the `.ts`, `.lean` or `.tex` siblings only when they changed or when
  asked.
- **Keep a link's URL under 150 characters.** At 150 or more, GitHub wraps a
  PR-body link destination in backticks and the link is dead (measured
  2026-09-04). A long branch name eats the budget, so address a long path by
  **short commit sha** instead of by branch. A sha-form link also survives a
  rebase-merge.
- If the branch is not pushed yet, say so, and do not invent URLs.
