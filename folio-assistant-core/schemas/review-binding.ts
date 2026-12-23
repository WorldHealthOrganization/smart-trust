/**
 * Which process reviews and adjudicates each kind of content this layer's
 * knowledge graph holds, and which submission kind (the tool a reviewer
 * files with) reaches it.
 *
 * Owner, 2026-12-10: *"Review and reuse existing processes in the knowledge
 * graph for adjudication and review for different types of content.
 * Generalize this and have these as specific instances. Make it a QA check
 * whether content in the KG has specific adjudication process and tool."*
 *
 * ## One general shape, specific instances
 *
 * The general process is the harness's: `adjudication.bpmn` (the judgement,
 * its untainted dispatch and its person-or-agent restriction), entered only
 * when reviews disagree, with each caller declaring its own answers as a code
 * list. A content kind's binding names its INSTANCE of that shape:
 *
 * | content | review | adjudication (instance of adjudication.bpmn) | submitted as |
 * |---|---|---|---|
 * | document blocks | `contributor-feedback.bpmn` | `criterion-adjudication.bpmn` (`adjudication-criterion`) | `block-feedback` |
 * | references | `reference-adjudication.bpmn` | its own call (`adjudication-reference-support`) | `bib-review` |
 * | glossary (its translations) | `translation-review-adjudication.bpmn` | `translation-workflow.bpmn`'s call (`adjudication-translation-passage`) | `translation-adjudication` |
 *
 * A kind nobody has drawn a process for yet is bound as `pending`, with the
 * reason: the gap is listed by the check rather than hidden by an absent row.
 * A content kind with NO binding fails it.
 *
 * Process files are named from the index root (`<layer>/<path>`), because a
 * binding may reuse a process another layer owns. Checked by
 * `scripts/check-review-bindings.ts`.
 *
 * @module folio-assistant-core/schemas/review-binding
 * @graphNode schema
 */

export interface ProcessRef {
  /** The `<bpmn:process id>`. */
  process: string;
  /** `<layer>/<path>` of the diagram, from the index root. */
  file: string;
}

export interface BoundReview {
  /** A content typology's `kind`, or `document-block` for the document adapter's blocks. */
  contentKind: string;
  /** What of the kind the binding covers, when it is not all of it. */
  scope?: string;
  /** The process a review of this content goes through. */
  review: ProcessRef;
  /** The instance of the shared adjudication that settles a disagreement, and the answers it declares. */
  adjudication: ProcessRef & { codeList: string };
  /** The submission kinds a reviewer files with (`schemas/submission-kinds.ts`): the tool. */
  submission: string[];
  /** The skills that carry it. */
  skills: string[];
}

export interface PendingReview {
  contentKind: string;
  /** Why there is no process yet, and where review of it happens meanwhile. */
  pending: string;
}

export type ReviewBinding = BoundReview | PendingReview;
export const isBound = (b: ReviewBinding): b is BoundReview => "review" in b;

/** The content kinds a binding names that are not a typology. */
export const DOCUMENT_BLOCK = "document-block";

export const REVIEW_BINDINGS: readonly ReviewBinding[] = [
  {
    contentKind: DOCUMENT_BLOCK,
    review: { process: "Process_ContributorFeedback", file: "folio-assistant-core/processes/content/contributor-feedback.bpmn" },
    adjudication: { process: "Process_CriterionAdjudication", file: "cat-harness/processes/process/criterion-adjudication.bpmn", codeList: "adjudication-criterion" },
    submission: ["block-feedback"],
    skills: ["block-actions", "review-sheet-script"],
  },
  {
    contentKind: "references",
    review: { process: "Process_ReferenceAdjudication", file: "folio-assistant-core/processes/library/reference-adjudication.bpmn" },
    adjudication: { process: "Process_ReferenceAdjudication", file: "folio-assistant-core/processes/library/reference-adjudication.bpmn", codeList: "adjudication-reference-support" },
    submission: ["bib-review"],
    skills: ["bib-review", "structured-submission"],
  },
  {
    contentKind: "glossary",
    scope: "the glossary's translations; review of the terms themselves runs through document-block feedback on the glossary page",
    review: { process: "Process_TranslationReviewAdjudication", file: "cat-harness/library/processes/translation-review-adjudication.bpmn" },
    adjudication: { process: "Process_Translation", file: "cat-harness/library/processes/translation-workflow.bpmn", codeList: "adjudication-translation-passage" },
    submission: ["translation-adjudication"],
    skills: ["translation-adjudication"],
  },
  { contentKind: "catalogue", pending: "Catalogue records are copied from their source system (Dublin Core as harvested); a correction goes to that system. No review process is drawn for a local correction yet." },
  { contentKind: "dsa", pending: "A Data Sharing Agreement's text is signed, not reviewed here; its catalogue status is set by the dsa-catalogue-status skill. No adjudication process is drawn." },
  { contentKind: "empirical-results", pending: "Extracted results are checked by realisation-layers and l1-coverage; a disagreement over one has no adjudication instance yet (candidate: a reference-adjudication instance with its own code list)." },
  { contentKind: "observatory-datasets", pending: "Datasets are ingested from trusted observatories as published; no review process is drawn for them yet." },
  { contentKind: "source-overlays", pending: "Overlays are derived from held sources; no review process is drawn for them yet." },
];
