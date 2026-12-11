/**
 * The structured-submission kinds this layer knows: every kind of record a
 * person or an agent may hand a folio's process, each an instance of the one
 * contract in `structured-submission.ts`.
 *
 * | kind | its process | filed from |
 * |---|---|---|
 * | `block-feedback` | `contributor-feedback.bpmn`, `public-comment.bpmn` | a block's 📣 feedback link, or the form on GitHub |
 * | `bib-review` | `reference-adjudication.bpmn` (a specialisation of the harness's `adjudication.bpmn`) | a block's 📚 References pane, the `structured-submission` Tool, or the form on GitHub |
 * | `translation-adjudication` | the harness's `translation-review-adjudication.bpmn` | a block's 🌐 pane and the translation review page (the harness writes the record; it is read here by the same parser) |
 *
 * Which content kind is reviewed and adjudicated through which kind is said
 * in `review-binding.ts`, and checked by `scripts/check-review-bindings.ts`.
 *
 * @module folio-assistant-core/schemas/submission-kinds
 * @graphNode schema
 */
import { z } from "zod";

import {
  BIB_REVIEW_ACTIONS,
  BIB_REVIEW_INGEST,
  BIB_REVIEW_LABEL,
  BIB_REVIEW_TAG,
  BIB_REVIEW_TITLE_PREFIX,
  BIB_REVIEW_VERDICTS,
  BibReviewSchema,
  bibReviewSummary,
  bibReviewTitle,
  type BibReview,
  ANCHOR_MAX,
  FAIR_USE_QUOTE_MAX,
  SOURCE_ACCESS,
} from "./bib-review.ts";
import type { FormField, SubmissionKind } from "./structured-submission.ts";

// ── bib-review ──────────────────────────────────────────────────────────────

const BIB_REVIEW_FORM: readonly FormField[] = [
  {
    id: "intro",
    label: "intro",
    type: "markdown",
    value:
      "A review of ONE bibliographic reference as ONE block of the document uses it: a verdict, feedback, the page and passage it relies on (its provenance), or a reference the block is missing.\n" +
      "The easiest way in is the block's ⋮ → 📚 References on the document site, which fills the first fields and lets you select the passage in the PDF. Filed here, it is read the same way.\n" +
      "An owner, member or collaborator's review is recorded as adjudicated; anyone else's as a proposal.",
  },
  { id: "content", label: "Content", type: "input", path: "content", required: true, description: "The document's slug." },
  { id: "block", label: "Block", type: "input", path: "block", required: true, description: "The block's label (its anchor on the site)." },
  { id: "source", label: "Source", type: "input", path: "source", description: "The block's source file in the repository." },
  { id: "action", label: "What is this?", type: "dropdown", path: "action", options: BIB_REVIEW_ACTIONS, required: true },
  { id: "key", label: "Reference key", type: "input", path: "key", description: "The cited reference's key. For a missing reference: the key of one the folio (or a layer it uses) already holds; leave empty for a new work." },
  { id: "verdict", label: "Verdict", type: "dropdown", path: "verdict", options: BIB_REVIEW_VERDICTS.map((v) => v.code), description: BIB_REVIEW_VERDICTS.map((v) => `${v.code}: ${v.means}`).join(" ") },
  { id: "actor", label: "Reviewed by", type: "checkboxes", path: "actor", checkboxKey: "kind", options: ["person", "agent"], description: "Who made the judgement: you, an agent, or an agent and then you." },
  { id: "feedback", label: "Feedback", type: "textarea", path: "feedback", description: "Why, for any verdict but supports or cannot-verify." },
  { id: "page", label: "Provenance: page", type: "input", path: "provenance.page", number: true, description: "The page of the source the block relies on (the PDF's own numbering from 1)." },
  { id: "access", label: "Provenance: is the source open?", type: "dropdown", path: "provenance.access", options: SOURCE_ACCESS, description: "open: open access, or reusable under its licence. restricted: anything else — it is located, never quoted, and its copy belongs in the folio's private document store." },
  { id: "retrieved", label: "Provenance: retrieved", type: "input", path: "provenance.retrieved", placeholder: "YYYY-MM-DDThh:mm:ssZ", description: "When the copy you read was retrieved, so a later reviewer knows which copy the location is in." },
  { id: "sha256", label: "Provenance: SHA-256 of the copy", type: "input", path: "provenance.fixity.sha256", description: "The page fills this in from the PDF it opened." },
  { id: "head", label: "Provenance: first words", type: "input", path: "provenance.head", description: `The passage's first few words (at most ${ANCHOR_MAX} characters), to find it again.` },
  { id: "tail", label: "Provenance: last words", type: "input", path: "provenance.tail", description: `The passage's last few words (at most ${ANCHOR_MAX} characters).` },
  { id: "quote", label: "Provenance: short passage (open sources only)", type: "textarea", path: "provenance.quote", description: `Word for word, only for an open source and at most ${FAIR_USE_QUOTE_MAX} characters (fair use). A longer passage is kept by its page, first and last words.` },
  { id: "citation", label: "New reference: citation", type: "textarea", path: "reference.citation", description: "Free text: the citation as you would write it, or pasted BibTeX / CSL-JSON." },
  { id: "dc-title", label: "New reference: dc:title", type: "input", path: "reference.dc.title", list: true },
  { id: "dc-creator", label: "New reference: dc:creator", type: "textarea", path: "reference.dc.creator", list: true, description: "One per line: Family, Given." },
  { id: "dc-date", label: "New reference: dc:date", type: "input", path: "reference.dc.date", list: true, placeholder: "YYYY or YYYY-MM-DD" },
  { id: "dc-identifier", label: "New reference: dc:identifier", type: "textarea", path: "reference.dc.identifier", list: true, description: "One per line: a DOI, ISBN, URL or handle." },
  { id: "dc-publisher", label: "New reference: dc:publisher", type: "input", path: "reference.dc.publisher", list: true },
  { id: "dc-type", label: "New reference: dc:type", type: "input", path: "reference.dc.type", list: true, placeholder: "Text, report, article …" },
  { id: "dc-language", label: "New reference: dc:language", type: "input", path: "reference.dc.language", list: true, placeholder: "en" },
  { id: "dc-rights", label: "New reference: dc:rights", type: "input", path: "reference.dc.rights", list: true, placeholder: "CC BY 4.0, © publisher …" },
  { id: "pdf", label: "New reference: open-access PDF", type: "input", path: "reference.pdf", description: "Only a copy anyone may read. A copy you may not share is never linked here: put it in the folio's private document store." },
  { id: "ingest", label: "Take into the knowledge graph", type: "dropdown", path: "ingest", options: BIB_REVIEW_INGEST },
];

export const bibReviewKind: SubmissionKind<BibReview> = {
  name: "bib-review",
  tag: BIB_REVIEW_TAG,
  title: "Reference review",
  description: "Review a bibliographic reference as one block uses it: a verdict, feedback, its provenance, or a missing reference.",
  label: BIB_REVIEW_LABEL,
  titlePrefix: BIB_REVIEW_TITLE_PREFIX,
  schema: BibReviewSchema,
  recordTitle: bibReviewTitle,
  summary: bibReviewSummary,
  form: BIB_REVIEW_FORM,
  formDefaults: { $schema: BIB_REVIEW_TAG },
};

// ── block-feedback ──────────────────────────────────────────────────────────

/**
 * Feedback on one block, as the 📣 link prefills it and the review sheet
 * reads it (`tools/review-sheet-sync/feedback-issue.ts`). The form's ids are
 * read by cat-harness-tools `edit-links.ts` (`readIssueForm`): keep them.
 */
export const BlockFeedbackSchema = z
  .object({
    content: z.string().min(1).optional(),
    section: z.string().min(1).optional(),
    block: z.string().min(1).optional(),
    url: z.string().min(1).optional(),
    source: z.string().min(1).optional(),
    type: z.enum(["General", "Technical", "Editorial"]),
    comment: z.string().min(1),
    proposed: z.string().min(1).optional(),
  })
  .strict();
export type BlockFeedback = z.infer<typeof BlockFeedbackSchema>;

export const blockFeedbackKind: SubmissionKind<BlockFeedback> = {
  name: "block-feedback",
  title: "Feedback on the document",
  description: "Comment on one block of the working document. Opened from a 📣 feedback link on the site.",
  label: "feedback",
  titlePrefix: "Feedback:",
  schema: BlockFeedbackSchema,
  recordTitle: (r) => `Feedback${r.content ? ` [${r.content}]` : ""}: ${[r.section, r.block].filter(Boolean).join(" — ")}`,
  summary: (r) =>
    [
      r.content ? `**Content:** \`${r.content}\`` : "",
      r.block ? `**Block:** \`${r.block}\`` : "",
      r.section ? `**Section:** ${r.section}` : "",
      r.source ? `**Source:** ${r.source}` : "",
      r.url ? `**On the site:** ${r.url}` : "",
      `**Type:** ${r.type}`,
      "",
      r.comment,
      r.proposed ? `\n**Proposed change:** ${r.proposed}` : "",
    ].filter((l, i, a) => l !== "" || a[i - 1] !== ""),
  form: [
    {
      id: "intro",
      label: "intro",
      type: "markdown",
      value:
        "Thank you. The first five fields come from the link you clicked; leave them as they are. Editors gather feedback into change sets in the contributor log, and this issue tracks yours.",
    },
    { id: "content", label: "Content", type: "input", path: "content" },
    { id: "section", label: "Section", type: "input", path: "section" },
    { id: "block", label: "Block", type: "input", path: "block" },
    { id: "url", label: "On the site", type: "input", path: "url" },
    { id: "source", label: "Source", type: "input", path: "source" },
    { id: "type", label: "Type", type: "dropdown", path: "type", options: ["General", "Technical", "Editorial"], required: true },
    { id: "comment", label: "Comment", type: "textarea", path: "comment", description: "What should change, and why.", required: true },
    { id: "proposed", label: "Proposed change", type: "textarea", path: "proposed", description: "Optional. New wording, or what the text should do." },
  ],
};

// ── translation-adjudication (the harness's record, read here) ─────────────

/**
 * The harness's `translation-adjudication` record (cat-harness-tools
 * `scripts/lib/translation-adjudication.ts`), which validates it in full.
 * Read here only far enough to route it: this layer may not own the
 * harness's vocabulary, and the harness may not import this one.
 */
export const TranslationAdjudicationEnvelopeSchema = z
  .object({ layer: z.string().min(1), items: z.array(z.object({ locale: z.string(), catalogue: z.string(), verdict: z.string() }).passthrough()).min(1) })
  .passthrough();

export const translationAdjudicationKind: SubmissionKind<z.infer<typeof TranslationAdjudicationEnvelopeSchema>> = {
  name: "translation-adjudication",
  title: "Translation review",
  description: "Translations a reviewer found acceptable, and mistranslations with suggested text. Filed from the translation review page and a block's 🌐 pane.",
  label: "translation-adjudication",
  titlePrefix: "[translation review]",
  schema: TranslationAdjudicationEnvelopeSchema,
  recordTitle: (r) => `[translation review] ${r.layer}: ${r.items.length} item${r.items.length === 1 ? "" : "s"}`,
  summary: (r) => [`Translation review of **${r.layer}**.`],
};

/** Every kind, by name. */
export const SUBMISSION_KINDS: Readonly<Record<string, SubmissionKind<any>>> = {
  [bibReviewKind.name]: bibReviewKind,
  [blockFeedbackKind.name]: blockFeedbackKind,
  [translationAdjudicationKind.name]: translationAdjudicationKind,
};

/** The kind an issue is, from its labels or its title. */
export function kindOfIssue(issue: { title?: string; labels?: readonly (string | { name?: string })[] }): SubmissionKind<any> | undefined {
  const labels = new Set((issue.labels ?? []).map((l) => (typeof l === "string" ? l : l.name ?? "")));
  for (const k of Object.values(SUBMISSION_KINDS)) if (labels.has(k.label) || (issue.title ?? "").startsWith(k.titlePrefix)) return k;
  return undefined;
}
