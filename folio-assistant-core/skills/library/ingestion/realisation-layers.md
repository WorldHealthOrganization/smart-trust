---
name: realisation-layers
description: >
  Take a statement from a library source (L1) to a precise reading in words
  (L2) and an executable form (L3), and show all three side by side wherever
  the source is shown: the library entry's page and the bibliography. The
  same process for every content type: a math paper's theorem to a Lean doc
  comment and a Lean declaration, a guideline's decision-tree figure to a
  decision table (DMN) and CQL. Producers write one `library-realisation/v1`
  file per entry; the viewers read it. Executable form:
  `processes/library/realise-statements.bpmn`.
graph-typologies:
  - library
input: https://litlfred.github.io/folio-assistant/cat-harness/skills/shared/target.schema.json
output: https://litlfred.github.io/folio-assistant/cat-harness/skills/shared/change-set.schema.json
---

# Realisation layers: a source's statement beside its L2 and L3 forms

**A statement is only as checkable as its most precise form, and only as
trustworthy as its link back to the source.** So when a folio takes a
statement from a library source further, the reader sees the source's words
and every form the folio gave them together, one click from each other.

Owner, 2026-11-28: *"when looking a biblio index should also show lean and
snapshot (fair use) of paper result and its computable (lean) format. same
general process [as] who smart guidelines and figure of decision tree in L1
to DMN in L2. in math, lean = L3, lean comments proof is kinda like an L2.
update process, make reusable/generalized"*.

## The three layers

| layer | what it is | a math paper folio | a guideline folio (SMART) |
|---|---|---|---|
| **L1** | the source as published: its own statement, figure or table | the theorem as printed in the paper | the recommendation; the decision-tree figure |
| **L2** | the statement made precise, still read by people | the Lean doc comment; the proof sketch | the decision table (DMN); the data dictionary |
| **L3** | the executable form, checked by a machine | the Lean declaration (`proved`, `stated`, `defect`) | CQL; the FHIR PlanDefinition |

Each layer cites the one below it. The L3 form says which statement it
realises (a Lean doc comment's `Cited result: <claim id>`; a decision
table's source reference). The L2 text sits beside the L3 form it reads,
so a reader can check one against the other.

A layer may be missing, and that is shown, never filled in: a statement with
no L3 form has none yet, and a form no folio block uses says *"no folio block
formalises or cites it yet"*.

## What a producer writes

One file per library entry, `library-realisation/v1`
(cat-harness-tools `schemas/library/library-realisation.ts`), at
`<site>/assets/library/realisations/<entry id>.json`:

- each **statement**: its claim id (`<entry>#<kind>:<number>`, the source's
  own number, which may be a Roman numeral or a letter), its section and
  pages, the entry block it was extracted to, an **excerpt** of the
  source's text, and a **snapshot**: the statement as printed, a PNG cropped
  from its page;
- each **realisation** of it: layer, form (`lean`, `dmn`, `cql`), name,
  status, its page on the site, its L2 reading, and the folio blocks that
  **formalise** it or **cite** it, each with its page.

| content type | producer |
|---|---|
| math paper (Lean) | folio-assistant-sci `cited-result-audit.py --realisations` (its `cited-result-escalation` skill) |
| guideline (DMN, CQL) | the guideline adapter's own producer, writing the same shape |

Links in the file are site-root routes, so one file is right on every page
that reads it. Nothing in it names a content type the viewer must know.

## The excerpt and the snapshot are for identification

The L1 text shown is a **short excerpt**: enough to identify the result
beside its forms, cut at a fixed length (400 characters for a theorem), and
said to be an excerpt. It is never the source's full text, and an entry
whose text the site withholds for rights reasons shows no excerpt. The
source itself is reached through the entry's page and its view panel.

The **snapshot** shows the same statement as printed, because a formula
seldom survives text extraction. It is cropped to that one statement on one
page, with about five lines of the page above and below it for its setting
(as `grep -B 5 -A 5` shows a match) and bars in both margins marking the
statement's own lines. The statement never takes more than half the page's
height (a longer one is cut, and said to be), and the whole never more than
70% of it: the context gives way first. Where the statement cannot be found on the page with confidence
there is no snapshot, since a wrong crop would show another result under this
one's name. Only a statement with an excerpt gets one, so a withheld entry
shows neither. The producer crops from a PDF the library holds, or from the
entry's open-access copy. Owner, 2026-11-29: *"i also want to see png
snapshot from sourc"*, and *"make the snapshot bigger... need to see statement
close a bit of content. equvlaent of grep -A 5 -B 5 or so"*.

## Where the reader sees it

| page | what it shows |
|---|---|
| the library entry's page | a "Formal and computable forms" section above the document, and an `L3` badge on each realised statement's row |
| the bibliography's reference page | the same statements, under the reference's sources, when the reference has a library copy |

Both draw with the same code (cat-harness-tools
`scripts/lib/library-realisation-view.ts`). An entry with no file shows
nothing; a file that could not be read says so, because "not realised yet"
and "could not read" must never look the same.

## The source beside it: the view panel

The same pages offer the source itself in a **closed** panel: nothing of the
PDF viewer or the PDF loads until the reader opens it. The panel opens a copy
the site holds, or an **open-access** copy named by the reference
(`sources[]` with `format: application/pdf`, `access: open`; an arXiv id
names two). Several copies are tried **in order, as mirrors**: the panel says
which one is loading, passes over one that fails with its reason, and if none
opens lists them all with what went wrong and a link to each. A restricted
copy is never offered.

## Steps

The executable form is
[`realise-statements.bpmn`](../../../processes/library/realise-statements.bpmn).

1. **Cite the statement, not the source.** The folio names the statement by
   its claim id (`\cite[Thm. I]{kirillov1995}`, `Cited result:
   arxiv-hep-th-9408113v2#theorem:I`). A citation of the whole work is not
   realised by anything.
2. **Write the L2 reading** beside the form: a doc comment that states the
   result in words and names its hypotheses; a decision table whose rows
   are the figure's branches.
3. **Write the L3 form** and link it to the statement. It starts as
   `stated` (a named hypothesis, a draft table) and ends `proved`
   (`validated`). A `sorry` or an `axiom` is a `defect`, not a statement.
4. **Produce the file** at site build, after the library pages, with each
   statement's snapshot cropped from its source page.
5. **Check the pages**: the entry shows the statement with all three layers,
   each form links to its page and to the blocks that use it.
