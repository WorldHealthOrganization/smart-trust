---
name: negative-voice-and-audience-review
description: >
  Review narrative content blocks for negative-voice hygiene (zero agent-to-author,
  agent-to-editor, or agent-to-coder discussions), warn against agent audit updates
  in prose, verify author's voice calibrated to the reader audience set by the
  subject matter (e.g. physicist, mathematician, digital-health-technician), and
  check consistent KG-kind-bound empirical and trusted-data-observatory references.
user_invocable: true
allowed-tools: Read Edit Bash Grep Glob
input: schemas/skills/shared/target.schema.json
output: schemas/skills/shared/findings.schema.json
---

# Negative-Voice, Subject-Matter Audience & Empirical Reference Review

## Purpose

Published narrative content blocks speak in **the author's voice** to **the reader determined by the subject matter** — never as an agent reporting back to an author, an editor, or a coder, and never narrating an internal QA or audit pass.

This skill pairs the three automated checks in `pipeline/qa-checkers-voice.ts` with the human/agent review step in `processes/content/review-narrative.bpmn` (`Task_AuditNegativeVoiceAndAudience`).

## 1. Negative-Voice Audit (`voice-no-internal-discussion` — `critical`, `fail`)

Narrative `.md` prose and `.ts` block `title` fields MUST NEVER contain internal role-to-role discussions:

1. **No agent-to-author discussions:**
   - Never write `"per owner ruling"`, `"the author chose/decided/ruled"`, `"as requested in the prompt"`, `"left for the author to decide"`, or `"per user instruction"`.
   - Decisions made by the author govern *what the text states*; the published narrative states the resulting mathematics, physics, clinical guidance, or engineering specification directly.
2. **No agent-to-editor / reviewer discussions:**
   - Never write `"for the editor"`, `"moved out of Chapter 3"`, `"split from the earlier remark"`, `"promoted to a proposition"`, `"during the editorial pass"`, `"QA sweep/sidecar/gate"`, `"voice-leak audit"`, or `"detangler pass"`.
   - Editorial provenance belongs in `authorNotes`, `.prov.jsonld`, commit messages, or QA sidecars — never in reader-facing narrative.
3. **No agent-to-coder / implementer discussions (outside `code-by-design` reference sections):**
   - Never write `"for the coder/implementer"`, `"the producer script"`, `"in the test suite"`, `"unit tests pass"`, `"CI gate"`, `"JSON sidecar"`, `"float64"`, `"mp.dps"`, `"we refactored"`, or `"CLI flag"` inside domain narrative prose.
   - Code-contract appendices (such as algorithm-to-API reference appendices or `software-engineer` documentation) declare that scope explicitly via container `audience` or `code-by-design` partition; everywhere else, implementation mechanics stay out of the narrative.

## 2. Warn Against Agent Audit Updates in Prose (`voice-agent-audit-update` — `minor`, `warn`)

Narrative prose must state timeless domain claims rather than narrating audit passes:

- Flagged with `result: "warn"`: `"updated after the audit"`, `"audit pass/sweep/update"`, `"post-audit"`, `"re-audited"`, `"audit confirmed"`, `"verified against the witness"`, `"reconciled against the script"`, `"per the 2026-… audit"`.
- Remediation: keep the verified domain statement and witnessed value (`{{ … }}`), and move the audit-update log to `authorNotes`, the QA sidecar, or `docs/audits/`.

## 3. Author's Voice & Subject-Matter Audience (`voice-subject-audience` — `major`, `fail`)

While workflow swimlanes bind operational roles (`author`, `editor`, `reviewer`, `ingestion-agent`), **published narrative blocks address a reader audience set by the subject matter**, inherited down the container hierarchy without per-block duplication:

```
Paper / Document (audience) → ChapterRef / Chapter (audience) → Section (audience) → Block (audience)
```

Canonical subject-matter audiences include:

| Subject-matter `audience` | Domain | Expected author's voice & register | Disallowed drift |
|---|---|---|---|
| `mathematician` | Pure & algebraic mathematics | Precise definitions, statements, proofs, and structural remarks in authoritative mathematical prose | Unanchored empirical fitting talk, second-person CLI/UI imperatives, FHIR/REST/CI jargon |
| `physicist` | Theoretical & experimental physics | Model constructions stated mathematically; empirical claims stated cleanly at measurement boundaries with explicit units, uncertainties, and cited sources | Repo/witness/solver plumbing, uncalibrated numerology, second-person UI imperatives |
| `digital-health-technician` | Digital health & interoperability (HL7 FHIR, WHO SMART, IHE) | Clear operational & standards-conformance guidance with unambiguous actor/system responsibilities | Authoring-harness internals, Lean/skein formalism, agent session chatter |
| `clinical-practitioner` | Clinical & public-health practice | Evidence-graded clinical recommendations and care workflows in plain clinical terminology | Schema/Zod/compiler/git/CI jargon, internal editorial notes |
| `scientific-visualization-user` | Interactive scientific visualizers | Clear explanation of the mathematical/physical object being rendered and its interactive controls | Internal build/pipeline/agent chatter |

## 4. Consistent Empirical & Trusted-Data-Observatory Referencing

Whenever narrative prose quotes an empirical measurement from a paper or an indicator/constant from a dataset:

1. **Every reference is bound to a KG node kind** (`references` / `folio-reference`, `library`, `observatory-datasets`, `empirical-results`, `extracted-statements`, `glossary`, `computation-witness`).
2. **Single content source node, multiple overlaid KG kinds:** Ingested sources live once at `library/<slug>/` with Dublin Core (`dublin-core.jsonld`) and bibliographic (`folio-reference/v1`) provenance, and overlay additional extracted KG node kinds (`empirical-results`, `observatory-datasets`, `extracted-statements`, `glossary`) onto that same content source node.
3. **Consistent prose citation:** Cite the work (`\cite{<key>}` / `[<key>]`) and address extracted empirical or observatory values via canonical Liquid references (`{{ <instance>.library.<slug>.<metric> }}` or `{{ <instance>.library.<bib-slug>.empirical.<id> }}`) rather than unpinned hand-copied literals.
