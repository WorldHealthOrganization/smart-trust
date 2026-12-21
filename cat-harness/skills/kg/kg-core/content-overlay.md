---
name: content-overlay
description: >
  Harness or ingest content that already exists — a repository, a formal
  library, a dataset, a standard — by OVERLAYING knowledge-graph information
  on it, never by editing it. The source stays byte-for-byte as its owners
  wrote it; the graph lives beside it and points in. The overlay reuses an
  existing schema, or generalises one, before it invents a new one. Read
  before ingesting a new content type, adding KG fields to someone else's
  files, or writing a schema for overlay data.
input: https://litlfred.github.io/bootstrap/v0/schemas/skills/shared/message.schema.json
output: https://litlfred.github.io/bootstrap/v0/schemas/skills/shared/message.schema.json
---

# Overlay, never modify — and reuse the schema you already have

Process: [`processes/kg/content-overlay.bpmn`](../../../processes/kg/content-overlay.bpmn).

## The rule

Owner, 2026-12-03, verbatim: *"We overlay knowledge [graph] on top of
existing content. That should also be a general processes and skills. If
there's a new content type that we want to harness and ingest as a repo and we
need to provide additional information, don't change that existing content,
only overlay. You may need to describe new schemas to or better reuse existing
schemas as overlay schemas. If there's an existing schema that can be used or
generalized use that, don't invent new schemas to describe your content types
as possible."*

Two rules, in this order:

1. **The source is read-only.** A file the harness did not author is not
   edited to carry graph information: no tag added to a docstring, no field
   added to its YAML, no new file dropped into its tree, no reformatting. It
   is still used for whatever it is used for upstream (its own build, its own
   docs render), unburdened.
2. **The overlay reuses a schema.** Overlay records are instances of a schema
   the harness already has. Only when none fits does the overlay *generalise*
   the nearest one ([`schema-management`](schema-management.md),
   [`data-modelling`](data-modelling.md) §7: variation is inheritance). A new
   schema is the last resort, and its PR says which existing schemas were
   tried and why each did not fit.

## What goes where

| | lives | example (a Lean library) |
|---|---|---|
| the source | its own tree, pinned at a revision | `Mathlib/**/*.lean`, `docs/overview.yaml`, `docs/references.bib` |
| the overlay | beside it, under the instance's own directory (`folio/`, `library/`, …) | volume manifests, `structure.md`, narrative blocks, glossary entries, QA sidecars |
| the link | in the overlay, pointing in | `lean.ref: "mathlib:InformationTheory.klFun"`, a module path, a `library/<doc-id>` entry |

The link always runs **overlay → source**. A source that has to name its
overlay has been modified.

## Which schema to reuse — ask in this order

| the overlay says | reuse |
|---|---|
| a definition, result, proof or remark *about* something in the source | a content block of the existing kinds, with a typed reference (`lean.ref`, a `uses[]` edge) |
| a term the source introduces | a glossary entry / a block's `defines` |
| that the source *is* a citable thing | a library entry (`structure.json`, CSL-JSON reference) |
| a quality verdict on a source item | the existing QA sidecar shape |
| a measured value the source publishes | the reference-dataset / empirical-result entries |

If the new content type has a node kind none of these cover, first try
`extends` on the closest one, adding only the fields that carry new
behaviour.

## Checking it

The process ends with a check that the source is unchanged: the pinned
revision of every source tree touched by the run has an empty diff
(`git -C <source> diff --exit-code <pin>`), and no file under the source's
paths appears in the overlay's commit. A failed check reverts the source edit
and moves the information into the overlay; it never widens what the overlay
may write.

## Anti-patterns

1. A KG tag, slug or ID written into a source file "so the graph can find it".
2. Copying source files into the overlay and editing the copies — that is a
   fork, not an overlay. Copy only fair-use excerpts, as library entries.
3. A new schema whose fields are an existing schema's fields renamed.
4. Letting the source's own organising files (a curriculum map, a TOC) decide
   the overlay's structure because they were convenient; link them instead.

## See also

- [`repo-conversion`](../../conduct/conduct-core/repo-conversion.md): laying
  the harness over a repository the person owns, where moving files is an
  option the person chooses. Here the source belongs to someone else, so it
  is never one.
- [`placement`](placement.md), [`associate-harness`](associate-harness.md):
  where an overlay instance sits relative to the repository it describes.
