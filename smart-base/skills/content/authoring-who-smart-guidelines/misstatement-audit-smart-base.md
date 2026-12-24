---
name: misstatement-audit-smart-base
description: >-
  The WHO SMART Guidelines overlay of core's `misstatement-audit`: which
  authority answers each kind of assertion in a guideline, a DAK or an IG
  page (a recommendation and its strength, a code and its display, a dose or
  schedule, a FHIR artefact named in prose, a publication and its edition),
  how to query it, and the loose wording these documents fall into. Use with
  `misstatement-audit` when auditing smart-base or any IG built on it for QA
  criterion `misstatement`.
input: https://litlfred.github.io/folio-assistant/cat-harness/skills/shared/target.schema.json
output: https://litlfred.github.io/folio-assistant/cat-harness/skills/shared/findings.schema.json
---

# Misstatement audit: the WHO SMART Guidelines overlay

Core's `misstatement-audit` is the process: list a node's assertions, check
each against an authority, code it correct, false, overclaim, loose or
unverifiable, and record a verdict for criterion `misstatement` by a reviewer
who is not the author. This overlay says which authority to use in a WHO
SMART Guideline, from the L1 narrative through the L2 DAK to the L3 IG.

## Authorities by assertion

| assertion | where it appears | authority | what to compare |
|---|---|---|---|
| "WHO recommends …" | L1 nodes, DAK requirements, IG pages | the L1 recommendation node and the source publication it was extracted from, at the page cited | the wording, the population and the setting; a good-practice statement or an implementation remark is not a recommendation |
| strength and certainty | "strong recommendation", "high-certainty evidence" | the recommendation's GRADE fields, as code list `grade-recommendation-strength` (core) resolves them | the strength word against the code, and the certainty against the evidence profile |
| a code and its display | "ICD-11 1F40", "LOINC 8302-2", a SNOMED CT concept | the code system, looked up through a FHIR terminology server (`CodeSystem/$lookup`) or the IG's own CodeSystem | that the code exists in the version cited and its display means what the prose says |
| a value set's contents | "the danger signs value set includes …" | the ValueSet as built (`$expand`) | the members named against the expansion |
| a dose, an interval, a schedule | decision tables, scheduling logic, prose | the L1 source table, read where it was transcribed (`transcription-verbatim`) | every number and unit, and the age or interval bounds, open or closed |
| a FHIR artefact named in prose | "the Immunization profile", "PlanDefinition X" | the IG's artefact index, built from its AST | that it exists, under that title, and does what the sentence says it does |
| L1 to L2 to L3 traceability | "this decision table implements recommendation 4" | the decision table's source reference and the recommendation node | that the link is declared, not only asserted in prose |
| a publication | "the 2023 guideline", "WHO/MCA/…", an ISBN | the WHO IRIS record (instance `who-iris`) | the year, the edition, the handle, and that it is the version the DAK was built from |
| a dependency | "builds on smart.who.int.base 1.0.0" | `sushi-config.yaml` and the package registry | the package and the pinned version |

## Loose statements in a guideline or a DAK

| wording | check |
|---|---|
| "WHO recommends" in front of a remark or a good-practice statement | the node's kind: only a recommendation node is a recommendation |
| SHALL / MUST (RFC 2119) for a conditional recommendation | the strength code: a conditional recommendation is SHOULD or MAY, and the requirement level must not be stronger than the guidance |
| "all", "every", "never" about a population | the recommendation's population and exclusions |
| a DAK, an IG or a component called published, final or validated | its publication status and the review it went through |
| a decision table called complete | the inputs it covers against the inputs the recommendation names |
| a value with no unit, or a range with no bound stated | the source table |

## Mechanical seed checks

None is built yet. The first planned one checks that each code cited in
prose resolves in its code system with the display given. It would be an
automated criterion `misstatement-code-resolves`, scoped with
`adapters: ["dak"]` and contributed by this layer. Like every seed check, it
would flag candidates and never write the `misstatement` verdict.
