---
name: structured-submission
description: >
  Hand a structured record (feedback on a block, a reference review, a
  translation review) to the folio process that acts on it, through one
  contract whatever carries it: the record is captured against its kind's
  schema, filed by a transport Tool (GitHub issues today: a prefilled issue
  from a page, `gh issue create` from an agent, or the kind's issue form on
  GitHub), and read back into the same record with who filed it. Use when
  adding a new kind of feedback or review form, filing a review as an agent,
  installing a folio's issue forms, or reading a submission in a workflow.
input: schemas/skills/structured-submission/input.schema.json
output: schemas/skills/structured-submission/output.schema.json
---

# structured-submission

> Skill id: `structured-submission` · Package: `folio-document-adapter` ·
> Process: `folio-assistant-core/processes/content/structured-submission.bpmn`
> (`Process_StructuredSubmission`) · Tool: `structured-submission`
> (`scripts/github-issue-transport.ts`) · Contract:
> `schemas/structured-submission.ts` · Kinds: `schemas/submission-kinds.ts`.

Owner, 2026-12-10: *"a common infrastructure for handling templates for
GitHub issue submission. It should be a process with a skill and IO
contract, and then GitHub issue is just the tool for submission."*

## The three parts

| part | what it is | where |
|---|---|---|
| **contract** | a *kind*: its name, its Zod schema (published as JSON Schema), its title, the summary a person reads, and its form | `SubmissionKind` in `schemas/structured-submission.ts` |
| **record in transit** | the summary, then the record in a fenced block whose info string is `json <kind>`; only the fence is authoritative | `submissionBody` / `parseSubmission` |
| **transport** | GitHub issues, as a Tool | `scripts/github-issue-transport.ts` |

A person who opens an issue on GitHub instead of from a page fills the
kind's **issue form**, generated from the kind; the submitted form (GitHub
renders it as `### <label>` sections) is read back through the form's field
paths into the same record and validated by the same schema. Two ways in,
one record.

## The kinds

| kind | process it reaches | filed from |
|---|---|---|
| `block-question` | `contributor-feedback.bpmn` | the panel's ❓ button, or its form (skill `block-question`) |
| `block-error` | `contributor-feedback.bpmn` | the panel's ⚠ button, or its form (skill `block-error`) |
| `block-reproducer` | `contributor-feedback.bpmn` | the panel's 🧪 button (any language: a tag, not a kind), or its form (skill `block-reproducer`) |
| `block-suggestion` | `contributor-feedback.bpmn` | the ✍ suggest editor, which fills its form when the folio installed it (skill `block-suggestion`) |
| `block-feedback` | `contributor-feedback.bpmn`, `public-comment.bpmn` | the panel's 📣 button (the one 📣 link on a folio without kinds), or its form (skill `block-feedback`) |
| `bib-review` | `reference-adjudication.bpmn` | a block's ⋮ → 📚 References, the Tool, or its form (skill `bib-review`) |
| `translation-adjudication` | the harness's `translation-review-adjudication.bpmn` | the 🌐 pane and the translation review page; the harness writes it, this parser reads it |

Which content kind each serves, and through which adjudication instance, is
`schemas/review-binding.ts`; `check-review-bindings` fails a content kind with
none (see *The QA check* below).

## Adding a kind

1. Define the record's Zod schema beside the content it is about (a schema
   is content vocabulary: this layer's).
2. Add a `SubmissionKind` to `schemas/submission-kinds.ts`: `name` (the fence
   and the form's file), `label` (what the workflow listens for),
   `titlePrefix`, `recordTitle`, `summary`, and a `form` if a person may start
   on GitHub. A `summary` a page also runs names only its arguments and the
   module's constants.
3. Run `bun run folio-assistant-core/scripts/issue-forms.ts --write`: the form
   goes to `templates/issue-forms/<name>.yml`, the IO contracts to
   `schemas/skills/`. With no flag it fails when either is stale.
4. Bind the content kind to its process in `schemas/review-binding.ts`.

Never hand-write an issue form or a `issues/new?` URL for a kind: one recipe,
so a change reaches every page, agent and form at once.

## Filing as an agent

```sh
# the plan a page follows: a prefilled URL, or a short URL and the body to paste
bun run folio-assistant-core/scripts/github-issue-transport.ts --kind bib-review --record review.json --repo owner/folio
# file it now, with gh (the body is written to a file, never put on the command line)
bun run folio-assistant-core/scripts/github-issue-transport.ts --kind bib-review --record review.json --repo owner/folio --create
```

An agent's judgement is filed under the account of the person running it and
says so in the record (`actor: [{ kind: "agent", name: … }]`).

## Reading one in a workflow

```sh
bun run folio-assistant-core/scripts/github-issue-transport.ts --event "$GITHUB_EVENT_PATH" [--kind bib-review]
```

prints `{ kind, from, record, issue: { number, login, association, at } }`,
or exits 3 with the reason. The filer comes from the event
(`author_association`), never from the body. The body is untrusted: it is
parsed as JSON, never put in a shell variable or an expression.

## Installing a folio's forms

```sh
bun run folio-assistant-core/scripts/issue-forms.ts --install <folio root>
```

copies every kind's form into `.github/ISSUE_TEMPLATE/`. The 📣 feedback link
uses `block-feedback.yml` when it is there, and a block's panel shows one
button per kind that has a `panel` entry and whose form is installed
(`defaultBlockActions` → `feedbackKinds`), each opening its own form with the
block's facts prefilled.

A folio adds buttons for issue forms of its own in
`.github/feedback-panel.json`: an array of `{ form, heading, explain, word,
order, prefill? }` (`FolioPanelEntrySchema`). There the form is the
contract, since the kind is the folio's; `prefill` maps a form field to the
block fact it takes (`{ "declaration": "block" }`). `order` places the
button among the kinds' (question 10, error 20, reproducer 25, comment 30).

## The QA check

`bun run folio-assistant-core/scripts/check-review-bindings.ts [--strict] [--json]`
reads every content kind this layer's knowledge graph holds and fails when
one has no binding, or its binding names a diagram, process, code list,
submission kind or skill that does not exist, or its adjudication instance
asks for answers its code list does not hold. A kind bound as `pending` is
listed with its reason, and fails only with `--strict`.

## The kinds that predate this

Translation review is the harness's and may not import this layer; it
already writes the same shape, so it is registered here by its fence, and a
test holds the harness's issue body readable. Moving the contract down into
the harness, so the harness's own kinds use it, changes no record's shape.
