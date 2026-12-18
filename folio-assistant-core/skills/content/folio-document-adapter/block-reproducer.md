---
name: block-reproducer
description: >
  File, or read back, a problem in one block of a document shown by code, as a
  structured `block-reproducer` record: the block's facts, a language tag
  (Lean, Python, Rust, TypeScript, Shell, Other), what is wrong, the code and
  its command and output, through the GitHub issue transport. One kind for
  every language. A report, never a fix. Use when a reader or an agent shows a
  problem with a Lean counterexample, a failing test or a wrong number.
input: schemas/skills/block-reproducer/input.schema.json
output: schemas/skills/block-reproducer/output.schema.json
---

# block-reproducer

> Skill id: `block-reproducer` · Package: `folio-document-adapter` · Kind:
> `block-reproducer` in `schemas/submission-kinds.ts` · Contract: the kind's Zod
> schema, published as `schemas/skills/block-reproducer/input.schema.json` · Tool:
> `structured-submission` (`scripts/github-issue-transport.ts`) · Form:
> `templates/issue-forms/block-reproducer.yml`. The general rules are the
> `structured-submission` skill; this one says only what is particular to
> the kind.

Owner, 2026-12-11: *"use templates … a nicer interface to collect feedback
for issue. each feedback type skill w/ contract, tool github issue."*

## What it carries

A problem in one block, shown by code. The record holds the block's facts
(`content`, `section`, `block`, `url`, `source`, all prefilled by the panel)
and `language` (a tag from `REPRODUCER_LANGUAGES`), `problem`, `code` and
`output`, all required. Owner, 2026-12-11: *"coding languages are just tags
… why need separate form? this is to report an issue, not a fix. a fix goes
in a PR."* So there is one form for every language, and no field for a fix.

## Where a reader meets it

On the site, a block's panel (✎ Improve) shows **🧪 Show it with code** once the
folio has installed the kind's form (`issue-forms.ts --install`). The button
opens the form on GitHub with the block's facts filled in; the reader writes
only their part. A person who starts on GitHub picks the same form from the
new-issue chooser. Both are read back into the same record.

## Filing as an agent

```sh
bun run folio-assistant-core/scripts/github-issue-transport.ts --kind block-reproducer --record record.json --repo owner/folio [--create]
```

The record must meet `schemas/skills/block-reproducer/input.schema.json`. An agent
files under the account of the person running it, and says so in the text.

## What happens next

An editor runs the code on main first. A confirmed problem is fixed in a pull
request that links the issue and closes it; the fix is never made by
loosening a test or weakening the claim's check.

## Changing it

Change the kind in `schemas/submission-kinds.ts`, never the form or the
contract: `bun run folio-assistant-core/scripts/issue-forms.ts --write`
regenerates both, and with no flag fails when either is stale. Re-install
the form in each folio that uses it.
