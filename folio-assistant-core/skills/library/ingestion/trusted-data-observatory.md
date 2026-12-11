---
name: trusted-data-observatory
user_invocable: true
description: >-
  Ingest general datasets from trusted data observatories (WHO GHO, World Bank,
  Eurostat, UN Data, CDC/ECDC, NIST/CODATA, IAEA/AME, PDG, clinical registries)
  into `library/<slug>/` under `folio-observatory-dataset/v1`, preserving
  Qualified Dublin Core and CSL-JSON bibliographic records, associating every
  reference to its KG node kind, and overlaying extracted KG onto the same
  content source node.
allowed-tools: Bash Read Edit Grep Glob
input: https://litlfred.github.io/folio-assistant/cat-harness/skills/shared/target.schema.json
output: https://litlfred.github.io/folio-assistant/cat-harness/skills/shared/change-set.schema.json
---

# Trusted Data Observatory Protocol for General Datasets

## Scope

Any general dataset published by an authoritative observatory — public-health surveillance (WHO Global Health Observatory, ECDC, CDC), economic and demographic series (World Bank WDI, Eurostat, UN Data), metrological or physical tables (NIST CODATA, IAEA AME, PDG), or clinical registries — follows one domain-generic ingestion and referencing protocol owned by `folio-assistant-core` (`schemas/trusted-data-observatory.ts`, typology `observatory-datasets`).

## 1. Keep Bibliographic & Qualified Dublin Core Records Intact

1. Every ingested observatory source sits once at `library/<slug>/` with its Qualified Dublin Core record (`dublin-core.jsonld`, `folio-dublin-core/v1`) and bibliographic reference node (`references/<slug>.json`, `folio-reference/v1`, `nodeKind: "references"`, `overlaidNodeKinds: ["observatory-datasets", …]`).
2. Never duplicate or fork `library/<slug>/` per extracted layer. Additional KG node kinds (`observatory-datasets`, `empirical-results`, `extracted-statements`, `glossary`) are **overlaid onto the same content source node** via `library/<slug>/overlays.json` (`folio-source-overlays/v1`).

## 2. Five Trust & Provenance Rules

1. **Exact string values (`0` IEEE-754 float drift):** Store every indicator or constant `value`, `uncertainty`, and `interval` bound as an exact decimal/textual string (`"137.035999177"`, `"42.8"`).
2. **Defined exactness vs measurement:** Only values exact by definition carry `exact: true` and `uncertainty: null` — never `0`, which asserts a zero-width measurement error.
3. **Acquisition honesty (`primaryUrl` vs `obtainedFrom`):** `primaryUrl` records the observatory's canonical endpoint; `obtainedFrom` records the exact archive, SDMX/OData/REST response, or versioned package distribution actually read, pinned by `sha256`.
4. **Edition isolation:** One edition or release snapshot per entry (`who-gho-2024`, `codata-2022`, `ame-2020`) so cross-edition diffs remain explicit and auditable.
5. **Explicit licence state:** Record `"open"`, `"stated"`, `"restricted"`, or `"unknown"` with `licenceNote` naming what was checked; never guess a licence.

## 3. Canonical Addressing in Narrative & Blocks

Every reference to an observatory record is associated to KG node kind `observatory-datasets` and addressed consistently in prose:

```markdown
{{ <instance>.library.<entry>.<slug> }}
{{ <instance>.library.<entry>.<slug>.uncertainty }}
{{ <instance>.library.<entry>.<slug>.unit }}
{{ <instance>.library.<entry>.edition }}
```
