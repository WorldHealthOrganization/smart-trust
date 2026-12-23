---
name: content-block-conventions
description: >
  Field-level conventions every content block follows and agents keep getting
  wrong: formalization status is derived, never stored; uses[] lists
  immediate neighbours only, in three reference scopes; author-tracking notes
  go in authorNotes, never in the prose; and content to-dos live outside the
  content, where only a human closes them.
input: https://litlfred.github.io/folio-assistant/cat-harness/skills/shared/target.schema.json
output: https://litlfred.github.io/bootstrap/v0/schemas/skills/shared/message.schema.json
---

# Content-block conventions

Origin: litlfred/qou `AGENTS.md` §"Writing `.lean` proofs" §4, §4a and §4d,
and §"Content-object architecture" (dependency graph, cross-paper
references), moved here under qou#10342. The types named below are in
cat-harness-tools `schemas/types.ts`.

## 1. Formalization status is derived, not stored

Formalization status (`not_started`, `stated`, `has_sorry`, `proved`,
`mathlib_ok`) is computed at build time from the formal sibling and its build
output, and written to the folio's proof-objects manifest. **Never** add a
`status` field to a block's `.ts` manifest.

## 2. `uses[]` lists immediate neighbours only

`uses[]` holds **direct** dependencies only. If A uses B and B uses C, then A
lists only B, and C is reached by walking the graph. Prune transitive entries
with the pipeline's prune step. `uses[]` is editorial: it is never populated
from the formal dependency graph (cat-harness memory
`uses-is-editorial-and-immediate-neighbours-only`).

A reference in `uses[]` takes one of three scopes:

| Scope | Syntax | Example |
|---|---|---|
| same paper | bare label | `"def:quantum-universe"` |
| same folio | `"paper-dir:label"` | `"unital-groebner-bases:cor:pbw"` |
| external folio | full URL | `"https://folio.example.org/viewer/#/view/paper-id"` |

Qualified references are validated at folio level, so per-paper
`uses-resolve` skips them.

## 3. Author notes go in `authorNotes`, never in the prose

Author-tracking material (status, caveats, refined framing, deprecation
pointers) belongs in the block manifest's `authorNotes` field, never in the
scholarly prose of the `.md`. A status banner in the prose is a one-voice
violation.

```ts
interface AuthorNote {
  kind: "status" | "caveat" | "note" | "refined-framing" | "deprecated";
  date?: string;   // ISO YYYY-MM-DD
  body: string;    // markdown
  see?: string;    // link to the follow-up
}
// BlockBase.authorNotes?: AuthorNote[] — every block kind accepts it
```

Notes render only when they are asked for (`WITH_AUTHOR_NOTES=1`).

## 4. Content to-dos live outside the content

To-dos about content are not part of it. They live in a gitignored `todos/`
directory and point at blocks by `targetLabel`; no block type has a `todos`
field.

| Action | Who |
|---|---|
| create a to-do | agent or human |
| move it to `in_progress` | agent or human |
| resolve or close it (`resolved`, `wontfix`) | **human only** |
| delete it | **human only** |

The author checks completion, even after a commit has landed, and closes the
item themselves.

## 5. Prose links what it names

A reference to another part of the paper is a link whose text says what is
there, never a bare "Chapter 3": the numbers move when the chapters do. A term
is introduced before it is used; where a block must look ahead, it links the
block that introduces the term. Tool `prose-references` lists the places that
break either rule. It is a reading list, not a source of `uses[]` entries: a
block can name a thing without needing it (section 2).

## Related

- [`content-author`](content-author.md): writing a block.
- [`quality-control`](quality-control.md): the checks a block passes.
