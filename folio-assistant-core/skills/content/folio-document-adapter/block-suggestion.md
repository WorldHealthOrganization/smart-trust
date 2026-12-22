---
name: block-suggestion
description: >
  File, or read back, new wording for one block of a document as a structured `block-suggestion` record: the block's facts, the change as a diff, and why, through the GitHub issue transport. Use when the ✍ suggest editor files a change, or when a workflow reads a suggestion issue to make the change in a pull request.
input: schemas/skills/block-suggestion/input.schema.json
output: schemas/skills/block-suggestion/output.schema.json
---

# block-suggestion

> Skill id: `block-suggestion` · Package: `folio-document-adapter` · Kind:
> `block-suggestion` in `schemas/submission-kinds.ts` · Contract: the kind's
> Zod schema, published as `schemas/skills/block-suggestion/input.schema.json`
> · Tool: `structured-submission` (`scripts/github-issue-transport.ts`) ·
> Form: `templates/issue-forms/block-suggestion.yml`. The general rules are
> the `structured-submission` skill; this one says only what is particular
> to the kind.

Owner, 2026-12-11: *"each feedback type skill w/ contract, tool github
issue"* and *"this is to report an issue, not a fix. a fix goes in a PR."*

## What it carries

New wording for one block, made in the ✍ suggest editor: the block's facts
(`block`, `url`, `source`, filled in by the editor), `change` (required, the
diff the editor computed against the block's source) and `why` (required,
the reader's reason). It is a proposal: the change itself is made by an
editor in a pull request that closes the issue.

## Where a reader meets it

On the site, ✍ Suggest a change opens the editor over the block's source.
**Submit as an issue** opens this form on GitHub with every field filled in,
once the folio has installed it (`issue-forms.ts --install`): the page
config then names it as `suggestTemplate`. Past GitHub's link limit the diff
moves to the clipboard, to paste into its field. A folio without the form
gets a plain issue instead, which a repository with blank issues turned off
refuses: install the form there. It has no button of its own in the panel.

## Filing as an agent

```sh
bun run folio-assistant-core/scripts/github-issue-transport.ts --kind block-suggestion --record record.json --repo owner/folio [--create]
```

The record must meet `schemas/skills/block-suggestion/input.schema.json`. An
agent that can push makes the change in a pull request instead, and files
this only when asked to propose rather than change.

## What happens next

An editor reviews the diff and the reason. An accepted suggestion is made in
a change set that links the issue and closes it; one that is not is answered
and closed with the reason.

## Changing it

Change the kind in `schemas/submission-kinds.ts`, never the form or the
contract: `bun run folio-assistant-core/scripts/issue-forms.ts --write`
regenerates both, and with no flag fails when either is stale. Re-install
the form in each folio that uses it. The field ids `block`, `source`, `url`,
`change` and `why` are what cat-harness-tools `edit-links.ts` fills: keep them.
