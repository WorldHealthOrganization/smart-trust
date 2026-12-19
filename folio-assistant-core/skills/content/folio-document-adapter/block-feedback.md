---
name: block-feedback
description: >
  File, or read back, a general comment on one block of a document as a structured `block-feedback` record (general, technical or editorial), through the GitHub issue transport. Use when a reader's comment is neither a question nor an error report, or when the review sheet or a workflow reads a feedback issue.
input: schemas/skills/block-feedback/input.schema.json
output: schemas/skills/block-feedback/output.schema.json
---

# block-feedback

> Skill id: `block-feedback` · Package: `folio-document-adapter` · Kind:
> `block-feedback` in `schemas/submission-kinds.ts` · Contract: the kind's Zod
> schema, published as `schemas/skills/block-feedback/input.schema.json` · Tool:
> `structured-submission` (`scripts/github-issue-transport.ts`) · Form:
> `templates/issue-forms/block-feedback.yml`. The general rules are the
> `structured-submission` skill; this one says only what is particular to
> the kind.

Owner, 2026-12-11: *"use templates … a nicer interface to collect feedback
for issue. each feedback type skill w/ contract, tool github issue."*

## What it carries

Any other comment on one block: general, technical or editorial. The record holds the block's facts
(`content`, `section`, `block`, `url`, `source`, all prefilled by the
panel) and `type` (required: General, Technical or Editorial), and `comment` (required), after the block facts. The form no longer asks for a proposed change (2026-12-11): new wording goes through the ✍ editor and its `block-suggestion` form. `proposed` stays in the record so that older issues still read back.

## Where a reader meets it

On the site, a block's panel (✎ Improve) shows **📣 Leave a comment** once the
folio has installed the kind's form (`issue-forms.ts --install`). The button
opens the form on GitHub with the block's facts filled in; the reader writes
only their part. A person who starts on GitHub picks the same form from the
new-issue chooser. Both are read back into the same record.

## Filing as an agent

```sh
bun run folio-assistant-core/scripts/github-issue-transport.ts --kind block-feedback --record record.json --repo owner/folio [--create]
```

The record must meet `schemas/skills/block-feedback/input.schema.json`. An agent
files under the account of the person running it, and says so in the text.

## What happens next

Editors gather feedback into change sets in the contributor log (`contributor-feedback.bpmn`, `public-comment.bpmn`); this issue tracks the reader's.

## Changing it

Change the kind in `schemas/submission-kinds.ts`, never the form or the
contract: `bun run folio-assistant-core/scripts/issue-forms.ts --write`
regenerates both, and with no flag fails when either is stale. Re-install
the form in each folio that uses it.
