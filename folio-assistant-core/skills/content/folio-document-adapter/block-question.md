---
name: block-question
description: >
  File, or read back, a reader's question about one block of a document as a structured `block-question` record: the block's facts and the question, through the GitHub issue transport. Use when a reader asks something about a section, when an agent files a question it could not answer from the text, or when a workflow reads a question issue.
input: schemas/skills/block-question/input.schema.json
output: schemas/skills/block-question/output.schema.json
---

# block-question

> Skill id: `block-question` · Package: `folio-document-adapter` · Kind:
> `block-question` in `schemas/submission-kinds.ts` · Contract: the kind's Zod
> schema, published as `schemas/skills/block-question/input.schema.json` · Tool:
> `structured-submission` (`scripts/github-issue-transport.ts`) · Form:
> `templates/issue-forms/block-question.yml`. The general rules are the
> `structured-submission` skill; this one says only what is particular to
> the kind.

Owner, 2026-12-11: *"use templates … a nicer interface to collect feedback
for issue. each feedback type skill w/ contract, tool github issue."*

## What it carries

A question about one block: a step the reader did not follow, a term, or why something holds. The record holds the block's facts
(`content`, `section`, `block`, `url`, `source`, all prefilled by the
panel) and `question` (required) and `tried` (optional), after the block facts.

## Where a reader meets it

On the site, a block's panel (✎ Improve) shows **❓ Ask a question** once the
folio has installed the kind's form (`issue-forms.ts --install`). The button
opens the form on GitHub with the block's facts filled in; the reader writes
only their part. A person who starts on GitHub picks the same form from the
new-issue chooser. Both are read back into the same record.

## Filing as an agent

```sh
bun run folio-assistant-core/scripts/github-issue-transport.ts --kind block-question --record record.json --repo owner/folio [--create]
```

The record must meet `schemas/skills/block-question/input.schema.json`. An agent
files under the account of the person running it, and says so in the text.

## What happens next

An editor answers on the issue. A question that shows a gap in the text becomes a change: the editor links the change set and closes the issue with it.

## Changing it

Change the kind in `schemas/submission-kinds.ts`, never the form or the
contract: `bun run folio-assistant-core/scripts/issue-forms.ts --write`
regenerates both, and with no flag fails when either is stale. Re-install
the form in each folio that uses it.
