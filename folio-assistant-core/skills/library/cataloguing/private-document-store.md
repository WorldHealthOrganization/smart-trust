---
name: private-document-store
description: >
  Set up and run a folio's PRIVATE document store: the private repository
  that holds the works the public folio may not redistribute, by convention
  named <folio>-private (litlfred/qou-private for litlfred/qou). Declare it
  (private-store.json), give each held entry a pointer (private-copy.json:
  path, SHA-256, retrieved, licence status), move a copy out of the public
  folio, review the store's upload inbox, give an agent read access, and
  ingest only located parts of a held work deeply, in the folio's own words.
  check:private-store holds a folio to it. Use when a source is not open
  access or reusable under its licence, when setting up or auditing a
  private store, or before ingesting from a privately held copy.
---

# private-document-store

> Skill id: `private-document-store` · Package: `cataloguing` · Process:
> `folio-assistant-core/processes/library/private-document-store.bpmn`
> (`Process_PrivateDocumentStore`) · Schema: `schemas/private-store.ts`
> (`folio-private-store/v1`, `folio-private-copy/v1`) · Check:
> `bun run cat check:private-store` (`scripts/check-private-store.ts`) ·
> Related: `bib-review` (provenance as a locator), `document-intake`
> (licence check: full text or fair use), `l1-document-ingestion`

Owner, 2026-12-10: *"If a user has a private non-open access / not covered
under fair use [document] then they should keep the remote document in
their private document store. … Their documents that are not open access
reusable are stored in a private [repository], and only used when deeply
ingesting particular bits."*

## The rule

A folio publishes a work's full text only when it is **open**: CC BY, CC0,
public domain, an open licence the work states, or the rights holder's
written permission. Everything else, **an unknown licence included** (an
unanswered licence is not a licence), is:

- **held** in the private store, never in the public repository, its site,
  or an issue;
- **catalogued** publicly as a `referenced` library entry (its
  `referenced.json`, `licence.json` and `manifest.jsonld`, no `sections/`,
  `blocks/`, `structure.json` or images; `document-intake`'s licence check);
- **pointed at** from that entry by `private-copy.json`;
- **ingested** only in located parts, as a statement in the folio's own
  words or an excerpt of at most a sentence or two with a `fair_use` note,
  never a proof, an example or a remark, and never the abstract.

Provenance into such a work is a locator, not a copy (`bib-review`): page,
coordinates, first and last words, when the copy was retrieved and its
SHA-256. A reviewer with access re-opens the same copy and, if the digest
matches, finds the same words.

## Set up a store

1. **Create the repository**, private, named `<folio>-private` in the same
   owner. Give it its OWN `README.md` and `LICENSE` notice: its contents are
   third parties' works held for private study and review, NOT under the
   folio's licence (the default `notice` in `PrivateStoreSchema`). Do not
   copy the folio's `LICENSE` into it: a CC BY file there says the opposite
   of what is true.
2. **Declare it** in the public folio, at the root, `private-store.json`:

   ```json
   { "$schema": "folio-private-store/v1", "repo": "litlfred/qou-private", "layout": "mirror", "inbox": "uploads/" }
   ```

   `mirror` (the default) holds a copy at the same path as its public
   entry (`library/<slug>/<file>.pdf`); `flat` holds it under `root`.
3. **Guard the public repository** against a copy slipping in: a
   `.gitignore` that whitelists `!library/**/*.pdf` will commit any PDF
   placed under `library/`. Keep PDFs whitelisted only where the folio
   renders its own (`folio/**/rendered/*.pdf`), and run
   `check:private-store` in CI.
4. **Grant access** by person: add readers as collaborators of the private
   repository (or a team), and list them in `readers` so the folio says who
   may see it. An agent reads it only through a session the owner attached
   it to (a cloud session's repository list, or a local checkout); no token
   for it is ever stored in the public folio or its workflows.

## Move a copy out of the public folio

1. Put the file in the store at its path (`storePathFor`), by a pull
   request on the store or the owner's upload.
2. Write the entry's `private-copy.json`:

   ```json
   {
     "$schema": "folio-private-copy/v1",
     "store": "litlfred/qou-private",
     "path": "library/kim-song2018/kim-song2018.pdf",
     "sha256": "…",
     "from": "https://…",
     "retrieved": "2026-11-27T10:00:00Z",
     "licence": { "status": "unknown" },
     "by": "litlfred"
   }
   ```

3. Remove the file from the public folio. Its git history is not rewritten
   (owner ruling, qou 2026-11-25); a work that must be purged from history
   is the owner's decision, made separately.
4. Run `check:private-store`: `public-copy` fails while the copy is still
   committed publicly.

## Review the inbox

New third-party files are dropped in the store's `inbox` (`uploads/`). For
each: identify the work, record its licence (`licence.json`, stated with
its basis, or unknown with where it was searched), and either

- **open**: move it to the public folio and ingest it fully
  (`l1-document-ingestion`); or
- **not open**: catalogue it publicly as `referenced`, move the copy to its
  `library/<slug>/` path in the store, and write its pointer.

Keep a dated note of each review pass (qou keeps them in `docs/audits/`).

## Ingest particular bits

From a held copy, only what the folio formalises or cites, located first:

1. Open the copy in the store; locate the passage (page, region, first and
   last words), as `bib-review` captures it.
2. Write the statement in the folio's own words, or an excerpt of at most a
   sentence or two with its `fair_use` note, in the public entry
   (`candidates.json` result index).
3. Append the located part to the pointer's `ingested` list, with its
   `purpose` (the statement id or block label it became) and `at`.

A reference review that asks for a deep ingest of a source that is not open
is routed here by `bib-review`'s recording step.

## Verify

```bash
bun run cat check:private-store
```

Adding `--store <checkout of the private repository>` checks that every
pointer's path is there and its bytes match the SHA-256 recorded. A changed
copy fails `digest-differs`: the coordinates recorded against the old copy
may no longer point at the same words, so re-locate them. Adding
`--ledger uploads/PDFS-IN-QOU-PRIVATE.md` reports every document a prose
ledger lists that has no pointer yet (`ledger-only`), until the ledger can
be retired. `--strict` fails on those, and on a public PDF whose licence is
unknown.

## Where qou stands (2026-12-10)

`litlfred/qou-private` predates this skill. What it does today, by hand:

| process | today | with this skill |
|---|---|---|
| naming the store | prose in `qou.json`'s `uploads` description | `private-store.json` |
| pointing an entry at its copy | `source.private_location` in `structure.json` until 2026-11-27 (dropped: the strict `pdf-structure/v1` schema refused it), now free-text `note`s | `private-copy.json`, beside the entry, under no other schema |
| listing what moved | `uploads/PDFS-IN-QOU-PRIVATE.md`, hand-kept | the pointers; `--ledger` reports what is left |
| moving a copy | an agent removes it publicly and adds a ledger line; the owner uploads it | as above, checked by `public-copy` |
| reviewing the upload backlog | audit notes (`docs/audits/2026-12-05-…`, `2026-12-06-…`) | "Review the inbox" |
| keeping the store current | a single "Add files via upload" commit, an older full copy of the folio tree | the store holds copies, not a copy of the folio; `--store` verifies them |
| agent access | not written down | "Grant access" |
| the store's own README and LICENSE | the folio's, unchanged (CC BY 4.0) | its own notice |

Two older rules disagree with the one above and should be reconciled by the
owner: qou's `evidence-gathering-and-provenance.md` (2026-12-01) still
allows "a focused section/theorem excerpt + page snapshot", and several
older public entries (`library/arxiv-2202.03067v4` among them) keep
`sections/` and `blocks/` while their PDF is held privately, under the
2026-11-30 ruling that made the essay-review papers' sections public.
