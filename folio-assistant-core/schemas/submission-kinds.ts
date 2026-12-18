/**
 * The structured-submission kinds this layer knows: every kind of record a
 * person or an agent may hand a folio's process, each an instance of the one
 * contract in `structured-submission.ts`.
 *
 * | kind | its process | filed from |
 * |---|---|---|
 * | `block-feedback` | `contributor-feedback.bpmn`, `public-comment.bpmn` | a block's 📣 feedback link, or the form on GitHub |
 * | `block-question` | `contributor-feedback.bpmn` | a block's panel (❓ Ask a question), or the form on GitHub |
 * | `block-error` | `contributor-feedback.bpmn` | a block's panel (⚠ Report an error), or the form on GitHub |
 * | `block-reproducer` | `contributor-feedback.bpmn` | a block's panel (🧪 Show it with code: any language, a tag), or the form on GitHub |
 * | `bib-review` | `reference-adjudication.bpmn` (a specialisation of the harness's `adjudication.bpmn`) | a block's 📚 References pane, the `structured-submission` Tool, or the form on GitHub |
 * | `translation-adjudication` | the harness's `translation-review-adjudication.bpmn` | a block's 🌐 pane and the translation review page (the harness writes the record; it is read here by the same parser) |
 *
 * Which content kind is reviewed and adjudicated through which kind is said
 * in `review-binding.ts`, and checked by `scripts/check-review-bindings.ts`.
 *
 * @module folio-assistant-core/schemas/submission-kinds
 * @graphNode schema
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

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
    /** Read from issues filed before the form dropped the field (2026-12-11); the form no longer asks for it. */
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
  panel: {
    heading: "📣 Leave a comment",
    explain: "Anything else about this section: general, technical or editorial. Opens a short GitHub form that already names the section.",
    word: "Feedback",
    order: 30,
  },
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
    { id: "comment", label: "Comment", type: "textarea", path: "comment", description: "What you think about this section, and why. To propose new wording, use ✍ Suggest a change on the site instead.", required: true },
  ],
};

// ── block-question and block-error: one block, one form each ───────────────

/** The facts the panel prefills: which document, section and block, and where. */
const BLOCK_FACTS = {
  content: z.string().min(1).optional(),
  section: z.string().min(1).optional(),
  block: z.string().min(1).optional(),
  url: z.string().min(1).optional(),
  source: z.string().min(1).optional(),
};
const BLOCK_FACT_FIELDS: readonly FormField[] = [
  { id: "content", label: "Content", type: "input", path: "content" },
  { id: "section", label: "Section", type: "input", path: "section" },
  { id: "block", label: "Block", type: "input", path: "block" },
  { id: "url", label: "On the site", type: "input", path: "url" },
  { id: "source", label: "Source", type: "input", path: "source" },
];
const factLines = (r: { content?: string; block?: string; section?: string; source?: string; url?: string }) => [
  r.content ? `**Content:** \`${r.content}\`` : "",
  r.block ? `**Block:** \`${r.block}\`` : "",
  r.section ? `**Section:** ${r.section}` : "",
  r.source ? `**Source:** ${r.source}` : "",
  r.url ? `**On the site:** ${r.url}` : "",
];
const where = (r: { content?: string; section?: string; block?: string }) =>
  `${r.content ? ` [${r.content}]` : ""}: ${[r.section, r.block].filter(Boolean).join(" — ")}`;
const tidy = (ls: string[]) => ls.filter((l, i, a) => l !== "" || a[i - 1] !== "");
const PREFILLED =
  "The fields under this note come from the link you clicked: leave them as they are, and write below them.";

/** A question about one block: something a reader did not follow. */
export const BlockQuestionSchema = z
  .object({
    ...BLOCK_FACTS,
    question: z.string().min(1),
    tried: z.string().min(1).optional(),
  })
  .strict();
export type BlockQuestion = z.infer<typeof BlockQuestionSchema>;

export const blockQuestionKind: SubmissionKind<BlockQuestion> = {
  name: "block-question",
  title: "Question about the document",
  description: "Ask about one section: a step you did not follow, a term, or why something holds. Opened from a block's panel on the site.",
  label: "question",
  titlePrefix: "Question:",
  schema: BlockQuestionSchema,
  recordTitle: (r) => `Question${where(r)}`,
  summary: (r) => tidy([...factLines(r), "", `**Question:** ${r.question}`, r.tried ? `\n**What I read or tried:** ${r.tried}` : ""]),
  form: [
    { id: "intro", label: "intro", type: "markdown", value: `Thank you for asking. ${PREFILLED} The editors answer on this issue, and a question that shows a gap in the text becomes a change.` },
    ...BLOCK_FACT_FIELDS,
    { id: "question", label: "Your question", type: "textarea", path: "question", required: true, description: "What you would like explained. Quote the words you mean if it helps." },
    { id: "tried", label: "What you read or tried", type: "textarea", path: "tried", description: "Optional. Where you looked, or how far you got." },
  ],
  panel: {
    heading: "❓ Ask a question",
    explain: "Something you did not follow, a term, or why a step holds. Opens a short GitHub form that already names the section.",
    word: "Question",
    order: 10,
  },
};

/** The kinds of error a reader can report. */
export const BLOCK_ERROR_CATEGORIES = [
  "Mathematical error",
  "Physics or data error",
  "Wrong or missing reference",
  "Typo or wording",
  "Broken link, formula or page",
  "Other",
] as const;

/** An error a reader found in one block. */
export const BlockErrorSchema = z
  .object({
    ...BLOCK_FACTS,
    category: z.enum(BLOCK_ERROR_CATEGORIES),
    what: z.string().min(1),
  })
  .strict();
export type BlockError = z.infer<typeof BlockErrorSchema>;

export const blockErrorKind: SubmissionKind<BlockError> = {
  name: "block-error",
  title: "Error in the document",
  description: "Report an error in one section: mathematics, data, a reference, wording, or a broken link or formula. A report, not a fix. Opened from a block's panel on the site.",
  label: "error-report",
  titlePrefix: "Error:",
  schema: BlockErrorSchema,
  recordTitle: (r) => `Error${where(r)}`,
  summary: (r) => tidy([...factLines(r), "", `**Category:** ${r.category}`, "", r.what]),
  form: [
    { id: "intro", label: "intro", type: "markdown", value: `Thank you for reporting it. ${PREFILLED} An editor checks the report; a confirmed error is fixed in a change and this issue is closed with it.` },
    ...BLOCK_FACT_FIELDS,
    { id: "category", label: "What kind of error?", type: "dropdown", path: "category", options: BLOCK_ERROR_CATEGORIES, required: true },
    { id: "what", label: "What is wrong", type: "textarea", path: "what", required: true, description: "Quote the words, formula or step, and say why it is wrong. A fix goes in a pull request, not here." },
  ],
  panel: {
    heading: "⚠ Report an error",
    explain: "A wrong step, value, reference or word, or a broken link or formula. Opens a short GitHub form that already names the section.",
    word: "Error",
    order: 20,
  },
};

/**
 * The languages a reproducer may be in. A tag, not a kind: the form is the
 * same whatever the language (owner, 2026-12-11: "coding languages are just
 * tags … why need separate form?").
 */
export const REPRODUCER_LANGUAGES = ["Lean", "Python", "Rust", "TypeScript", "Shell", "Other"] as const;

/** A problem in one block, shown by code that reproduces it. A report, never a fix. */
export const BlockReproducerSchema = z
  .object({
    ...BLOCK_FACTS,
    language: z.enum(REPRODUCER_LANGUAGES),
    problem: z.string().min(1),
    code: z.string().min(1),
    output: z.string().min(1),
  })
  .strict();
export type BlockReproducer = z.infer<typeof BlockReproducerSchema>;

export const blockReproducerKind: SubmissionKind<BlockReproducer> = {
  name: "block-reproducer",
  title: "Problem shown by code",
  description: "Report a problem in one section with code that shows it: a Lean counterexample, a failing test, a wrong number. A report, not a fix: a fix goes in a pull request.",
  label: "reproducer",
  titlePrefix: "Reproducer:",
  schema: BlockReproducerSchema,
  recordTitle: (r) => `Reproducer${where(r)}`,
  summary: (r) => tidy([...factLines(r), "", `**Language:** ${r.language}`, "", r.problem, "", "**Code:**", "", "```", r.code, "```", "", "**Command and output:**", "", "```", r.output, "```"]),
  form: [
    { id: "intro", label: "intro", type: "markdown", value: `Thank you. ${PREFILLED} This reports a problem; a fix goes in a pull request.` },
    ...BLOCK_FACT_FIELDS,
    { id: "language", label: "Language", type: "dropdown", path: "language", options: REPRODUCER_LANGUAGES, required: true },
    { id: "problem", label: "What is wrong", type: "textarea", path: "problem", required: true, description: "The claim or value, and what the code shows instead." },
    { id: "code", label: "Code that shows it", type: "textarea", path: "code", required: true, mono: true, description: "Minimal and self-contained, runnable against this repository's main branch." },
    { id: "output", label: "Command and output", type: "textarea", path: "output", required: true, mono: true, description: "The exact command you ran and what it printed." },
  ],
  panel: {
    heading: "🧪 Show it with code",
    explain: "A problem shown by code: a Lean counterexample, a failing test, a wrong number. Any language. Opens a short GitHub form that already names the section.",
    word: "Reproducer",
    order: 25,
  },
};

// ── block-suggestion: the ✍ editor's change ─────────────────────────────────

/**
 * New wording for one block, made in the ✍ suggest editor: the diff it
 * computed and the reader's reason. Not a panel button: the editor files it,
 * through this form when the folio installed it (`suggestTemplate` in the
 * page config). An editor takes it into a pull request; the issue is a
 * proposal, never the change itself (owner, 2026-12-11: "a fix goes in a PR").
 */
export const BlockSuggestionSchema = z
  .object({
    ...BLOCK_FACTS,
    change: z.string().min(1),
    why: z.string().min(1),
  })
  .strict();
export type BlockSuggestion = z.infer<typeof BlockSuggestionSchema>;

export const blockSuggestionKind: SubmissionKind<BlockSuggestion> = {
  name: "block-suggestion",
  title: "Suggested change to the document",
  description: "New wording for one section, made in the ✍ suggest editor on the site: the change as a diff, and why. An editor takes it into a pull request.",
  label: "suggestion",
  titlePrefix: "Suggested edit:",
  schema: BlockSuggestionSchema,
  recordTitle: (r) => `Suggested edit${where(r)}`,
  summary: (r) => tidy([...factLines(r), "", "**Suggested change:**", "", "```diff", r.change, "```", "", `**Why:** ${r.why}`]),
  form: [
    { id: "intro", label: "intro", type: "markdown", value: `Thank you. ${PREFILLED} The change came from the ✍ editor on the site; an editor checks it and makes it in a pull request that closes this issue.` },
    ...BLOCK_FACT_FIELDS.filter((f) => f.id === "block" || f.id === "url" || f.id === "source"),
    { id: "change", label: "Suggested change", type: "textarea", path: "change", required: true, render: "diff", description: "The change as a diff of the block's source. The editor fills this in." },
    { id: "why", label: "Why", type: "textarea", path: "why", required: true, description: "What should change, and why." },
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
  [blockQuestionKind.name]: blockQuestionKind,
  [blockErrorKind.name]: blockErrorKind,
  [blockReproducerKind.name]: blockReproducerKind,
  [blockSuggestionKind.name]: blockSuggestionKind,
  [translationAdjudicationKind.name]: translationAdjudicationKind,
};

/** The kind an issue is, from its labels or its title. */
export function kindOfIssue(issue: { title?: string; labels?: readonly (string | { name?: string })[] }): SubmissionKind<any> | undefined {
  const labels = new Set((issue.labels ?? []).map((l) => (typeof l === "string" ? l : l.name ?? "")));
  for (const k of Object.values(SUBMISSION_KINDS)) if (labels.has(k.label) || (issue.title ?? "").startsWith(k.titlePrefix)) return k;
  return undefined;
}

/** The kinds a reader files about one block from the panel, in the panel's order. */
export function panelKinds(): SubmissionKind<any>[] {
  return Object.values(SUBMISSION_KINDS)
    .filter((k) => k.panel && k.form)
    .sort((a, b) => a.panel!.order - b.panel!.order);
}

/**
 * A button a folio adds to the block panel for an issue form of its own
 * (`.github/feedback-panel.json`, an array of these). The form, under
 * `.github/ISSUE_TEMPLATE/`, is the contract: such a kind is the folio's, so
 * this layer does not know its record. `prefill` maps a form field to the
 * block fact it takes (`{ "declaration": "block" }`).
 */
export const FolioPanelEntrySchema = z
  .object({
    form: z.string().regex(/^[\w.-]+\.ya?ml$/),
    heading: z.string().min(1),
    explain: z.string().min(1),
    word: z.string().min(1),
    order: z.number(),
    prefill: z.record(z.string(), z.enum(["block", "section", "source", "page", "url", "content"])).optional(),
  })
  .strict();
export type FolioPanelEntry = z.infer<typeof FolioPanelEntrySchema>;
export const FOLIO_PANEL_FILE = ".github/feedback-panel.json";

/** The folio's own panel entries; none when it has no file. A malformed file is an error, not silence. */
export function folioPanelEntries(repoRoot: string): FolioPanelEntry[] {
  const p = join(repoRoot, FOLIO_PANEL_FILE);
  if (!existsSync(p)) return [];
  const parsed = z.array(FolioPanelEntrySchema).safeParse(JSON.parse(readFileSync(p, "utf8")));
  if (!parsed.success) throw new Error(`${FOLIO_PANEL_FILE}: ${parsed.error.message}`);
  return parsed.data;
}

/** A form field as the block panel draws it (cat-harness-tools `FeedbackField`). */
export interface PanelField {
  id: string;
  label: string;
  type: "input" | "textarea" | "dropdown" | "markdown";
  description?: string;
  placeholder?: string;
  options?: string[];
  required?: boolean;
  mono?: boolean;
  value?: string;
}

/** The kind's form as the panel draws it: no record paths, checkboxes left to GitHub. */
export function panelForm(kind: SubmissionKind<any>): PanelField[] {
  return (kind.form ?? []).flatMap((f): PanelField[] =>
    f.type === "checkboxes"
      ? []
      : [{
          id: f.id, label: f.label, type: f.type,
          ...(f.description ? { description: f.description } : {}),
          ...(f.placeholder ? { placeholder: f.placeholder } : {}),
          ...(f.options ? { options: [...f.options] } : {}),
          ...(f.required ? { required: true } : {}),
          ...(f.mono || f.render ? { mono: true } : {}),
          ...(f.value ? { value: f.value } : {}),
        }],
  );
}

/**
 * A folio's own issue form (YAML) as the panel draws it, or undefined when it
 * cannot be read (the button then opens GitHub's form directly).
 */
export function panelFormFromYaml(text: string): PanelField[] | undefined {
  const parse = (globalThis as { Bun?: { YAML?: { parse(t: string): unknown } } }).Bun?.YAML?.parse;
  if (!parse) return undefined;
  let doc: { body?: { type?: string; id?: string; attributes?: Record<string, unknown>; validations?: { required?: boolean } }[] };
  try { doc = parse(text) as typeof doc; } catch { return undefined; }
  const out: PanelField[] = [];
  for (const b of doc?.body ?? []) {
    const a = b.attributes ?? {};
    if (b.type === "markdown") { out.push({ id: "", label: "", type: "markdown", value: String(a.value ?? "") }); continue; }
    if (!b.id || !["input", "textarea", "dropdown"].includes(b.type ?? "")) continue;
    out.push({
      id: b.id, label: String(a.label ?? b.id), type: b.type as PanelField["type"],
      ...(a.description ? { description: String(a.description) } : {}),
      ...(a.placeholder ? { placeholder: String(a.placeholder) } : {}),
      ...(Array.isArray(a.options) ? { options: a.options.map(String) } : {}),
      ...(b.validations?.required ? { required: true } : {}),
      ...(a.render ? { mono: true } : {}),
    });
  }
  return out;
}
