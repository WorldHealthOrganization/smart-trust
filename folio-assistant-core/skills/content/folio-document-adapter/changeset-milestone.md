---
name: changeset-milestone
description: >
  Find which milestone a change-set sits under, or file it under one: an
  existing milestone or a new one. A change-set is an open question, and
  every open question sits under a milestone. Choosing it is the editor's
  step (Task_FileUnderMilestone in Process_PublicComment); an agent lists
  the milestones in use and proposes one, and the change-set watcher files
  the change-set's GitHub issue under the editor's choice, creating the
  milestone when it is new. Use when a change-set is opened, split or
  re-scoped, when the check reports one under no milestone, or when a
  review round starts a new milestone.
input: schemas/skills/changeset-milestone/input.schema.json
output: schemas/skills/changeset-milestone/output.schema.json
---

# changeset-milestone

> Skill id: `changeset-milestone` · Package: `folio-document-adapter` ·
> Process: `Process_PublicComment` (`Task_FileUnderMilestone`, editor lane) ·
> Tool: `folio-assistant-core/scripts/public-comment-changesets.ts` ·
> Schema: `ChangeSet.milestone` in `folio-assistant-core/schemas/public-comment.ts`.

A change-set is an open question: should the document change this way? An
open question belongs to a milestone, the piece of work that closes when all
its questions are answered (cat-harness skill `decision-log`, "Every open
question sits under a milestone"). This skill says how a change-set gets one
and who decides.

## Who decides

**The editor.** The milestone says which round of work answers the question,
which is a scope call. A committee member or an agent may propose one; only
an editor's step records it. The watcher refuses `cs-milestone` from anyone
else and says so in its log.

## Where the milestone comes from

1. **The store's default.** `config.json` `milestone` (for SMART-RA,
   "Public Comment Review") is written onto every new change-set: proposed,
   split or opened with `cs-new`. This is the usual case and needs nobody.
2. **The editor's choice.** On the change-set's issue, an editor writes
   `cs-milestone: <title>`. The title is an existing milestone or a new
   one. Outside GitHub: `public-comment-changesets milestone CS-012 --to
   "<title>" --by <editor>`.
3. **Nothing yet.** With no default and no choice, the watcher comments on
   the issue it opens, asking the editor for `cs-milestone: <title>`. The
   issue section reads "None yet", and `public-comment-changesets check`
   warns about every live change-set under no milestone when the store names
   a default.

## What the watcher does with it

- An issue it opens for a change-set is filed under the change-set's GitHub
  milestone. A title the repository does not have is created first.
- The nightly reconcile files existing issues the same way, so a change made
  in the record reaches GitHub.
- The issue's change-set section names the milestone, under "Milestone".
- The record's `history` gets one entry per change: `milestone "A" → "B"`,
  with who and where.

## Steps for an agent

1. `list`: run `public-comment-changesets milestones`. It shows each
   milestone open change-sets sit under, with counts, and `(none)`.
2. `propose`: when a change-set looks like it belongs to another round (a
   new review cycle, a deferred topic), comment on its issue with the
   proposed title and why. Record nothing yourself.
3. `check`: run `public-comment-changesets check` and report the change-sets
   under no milestone to the editor.
4. Never write `cs-milestone` yourself, and never pass an agent login to
   `milestone --by`. Both are refused.

## The decision log

Each change-set is also a decision record (kind `change-set`) in the
folio's decision log. Its `milestone` field is this one, so the log's
open-question view groups change-sets by milestone and closes a milestone
when every change-set under it is closed.
