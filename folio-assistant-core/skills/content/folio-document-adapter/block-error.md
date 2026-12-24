---
name: block-error
description: >
  File, or read back, an error report on one block of a document as a structured `block-error` record: the block's facts, the kind of error, and what is wrong, through the GitHub issue transport. Use when a reader or an agent finds an error in a section (mathematics, data, a reference, wording, a broken link or formula), or when a workflow reads an error-report issue.
input: schemas/skills/block-error/input.schema.json
output: schemas/skills/block-error/output.schema.json
---

# block-error

> Skill id: `block-error` · Package: `folio-document-adapter` · Kind:
> `block-error` in `schemas/submission-kinds.ts` · Contract: the kind's Zod
> schema, published as `schemas/skills/block-error/input.schema.json` · Tool:
> `structured-submission` (`scripts/github-issue-transport.ts`) · Form:
> `templates/issue-forms/block-error.yml`. The general rules are the
> `structured-submission` skill; this one says only what is particular to
> the kind.

Owner, 2026-12-11: *"use templates … a nicer interface to collect feedback
for issue. each feedback type skill w/ contract, tool github issue."*

## What it carries

An error in one block: a wrong step, value, reference or word, or a broken link or formula. The record holds the block's facts
(`content`, `section`, `block`, `url`, `source`, all prefilled by the
panel) and `category` (required, one of `BLOCK_ERROR_CATEGORIES`), and `what` (required), after the block facts. There is no correction field: this reports a problem, and a fix goes in a pull request.

## Where a reader meets it

On the site, a block's panel (✎ Improve) shows **⚠ Report an error** once the
folio has installed the kind's form (`issue-forms.ts --install`). The button
opens the form on GitHub with the block's facts filled in; the reader writes
only their part. A person who starts on GitHub picks the same form from the
new-issue chooser. Both are read back into the same record.

## Filing as an agent

```sh
bun run folio-assistant-core/scripts/github-issue-transport.ts --kind block-error --record record.json --repo owner/folio [--create]
```

The record must meet `schemas/skills/block-error/input.schema.json`. An agent
files under the account of the person running it, and says so in the text.

## What happens next

An editor checks the report. A confirmed error is fixed in a change set that links the issue and closes it; one that is not is answered and closed with the reason.

## Changing it

Change the kind in `schemas/submission-kinds.ts`, never the form or the
contract: `bun run folio-assistant-core/scripts/issue-forms.ts --write`
regenerates both, and with no flag fails when either is stale. Re-install
the form in each folio that uses it.
