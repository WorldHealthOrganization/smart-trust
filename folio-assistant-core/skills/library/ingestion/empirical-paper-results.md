---
name: empirical-paper-results
user_invocable: true
description: >-
  Extract and consistently reference empirical measurements, clinical endpoints,
  and benchmark table entries from ingested papers (`folio-empirical-results/v1`),
  overlaid as KG node kind `empirical-results` onto `library/<bib-slug>/` beside
  Qualified Dublin Core and `references/<bib-slug>`.
allowed-tools: Bash Read Edit Grep Glob
input: https://litlfred.github.io/folio-assistant/cat-harness/skills/shared/target.schema.json
output: https://litlfred.github.io/folio-assistant/cat-harness/skills/shared/change-set.schema.json
---

# Empirical Results from Papers — Extraction & Consistent Referencing

## Why This Exists

Empirical values taken from published papers — experimental measurements, clinical-trial endpoints, epidemiological rates, or benchmark table entries — must never appear in narrative prose as unpinned literals disconnected from their table/equation locator and bibliographic node.

## 1. Overlay onto the Paper's Content Source Node

An ingested paper at `library/<bib-slug>/` carries:

| File | Schema / Kind | Role |
|---|---|---|
| `dublin-core.jsonld` | `folio-dublin-core/v1` | Qualified Dublin Core metadata record of truth |
| `references/<bib-slug>.json` | `folio-reference/v1` (`references`) | CSL-JSON bibliographic node (`heldAt: "library/<bib-slug>"`, `overlaidNodeKinds: ["empirical-results", …]`) |
| `empirical-results.json` | `folio-empirical-results/v1` (`empirical-results`) | Extracted measurements with exact string `value`, `unit`, structured `uncertainty` (`combined`, `statistical`, `systematic`), `conditions`, and `sourceLocator` (`sectionId`, `page`, `locator`) |
| `overlays.json` | `folio-source-overlays/v1` (`source-overlays`) | Binds `empirical-results` (and any sibling overlays such as `observatory-datasets`, `extracted-statements`, `glossary`) onto `library/<bib-slug>` |

## 2. Canonical Prose & Block Reference Form

Every empirical value extracted from a paper is referenced in narrative prose by pairing its canonical Liquid address with its bibliographic citation:

```markdown
The measured value is ${{ <instance>.library.<bib-slug>.empirical.<slug> }}$ {{ <instance>.library.<bib-slug>.empirical.<slug>.unit }} \cite{<bib-slug>}.
```

`findUncitedEmpiricalAddresses(markdown, block.cites)` verifies that every `*.empirical.<slug>` address in prose is backed by a citation to `<bib-slug>` and associated to KG node kind `empirical-results`.
