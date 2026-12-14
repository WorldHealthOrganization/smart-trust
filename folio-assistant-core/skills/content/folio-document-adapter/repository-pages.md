---
name: repository-pages
description: >-
  A folio site's landing page and README.md come from one source, INDEX.md,
  through one pipeline (HTML for the landing, Markdown for README.md); every
  standard repository file (CONTRIBUTING, LICENSE, CODE_OF_CONDUCT, SECURITY,
  CHANGELOG, GOVERNANCE, CITATION.cff, …) present in the repository is
  rendered as a site page with edit, source and feedback links and listed on
  the landing. Use when editing the landing or README, adding a standard
  file, or when the check reports a stale README or a missing page.
input: https://litlfred.github.io/folio-assistant/cat-harness/skills/shared/target.schema.json
output: https://litlfred.github.io/folio-assistant/cat-harness/skills/shared/findings.schema.json
---

# Repository pages

The owner's rulings (qou project, 2026-12-04, issue
[folio-assistant-core#940](https://github.com/litlfred/folio-assistant-core/issues/940)):

- Standard repository files are reachable from the landing, as rendered
  pages that link back to their source through the usual edit and feedback
  links. An absent file shows nothing.
- `INDEX.md` is the owner's. `README.md` is **generated** from it and looks
  like the landing: one source, two outputs.
- A page never says in words where its source is ("This preamble is the
  file INDEX.md … edit it to change this text"). The ✎ Edit · Source ·
  📣 Feedback chrome says it.
- "What changed from main" appears on a feature build only. Main's landing
  links the list of feature builds instead.

## Input and output

- **Input** (`target`): the repository root, and for the site check the
  built site directory.
- **Output** (`findings`): one finding per defect, each naming the file, the
  line when there is one, what is wrong, and the command that clears it.

## What the tool does

`scripts/standard-pages.ts` holds the one landing model
(`landingModel`) and its two renderers (`landingHtml`, `readmeMarkdown`).
`build-document-site.ts` renders the landing and the pages; `--write`
renders README.md.

| Step | Command |
|---|---|
| Edit the front page text | edit `INDEX.md` only |
| Regenerate README.md | `bun run folio-assistant-core/scripts/standard-pages.ts --write` |
| Check README, INDEX.md prose and a built site | `bun run folio-assistant-core/scripts/standard-pages.ts --check [--site _site]` |

The standard files, in landing order: CONTRIBUTING, CODE_OF_CONDUCT,
GOVERNANCE, SECURITY, SUPPORT, CHANGELOG, CONTRIBUTORS, AUTHORS,
CITATION, LICENSE, NOTICE. Each is looked for at the root, then in
`.github/`, then in `docs/`, as GitHub does. A page is written at
`about/<id>/`. Markdown is rendered; any other file is shown as text.
A relative link in a standard file goes to the other file's page when it
names one, and to the file on GitHub otherwise.

## The checks

| Check | Fires when | Action it names |
|---|---|---|
| `readme-generated` | README.md is missing, hand-written, or differs from what INDEX.md generates | move wanted text into INDEX.md, run `--write`, commit |
| `source-pointer-prose` | a line of INDEX.md tells the reader in words which file to edit | delete the line; the chrome links the file |
| `standard-page-rendered` | a present standard file has no page in the built site | rebuild; report if the build ran |
| `standard-page-linked` | the built landing does not link that page | rebuild |

A repository with no `INDEX.md` is not opted in: no README is generated
and the README checks do not run.

## Process

This is a step of document publishing
([`document-publishing`](document-publishing.md)): run `--write` when
INDEX.md or the documents change, and `--check --site` after the site
build, before asking for merge.
