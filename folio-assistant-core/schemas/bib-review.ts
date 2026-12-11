/**
 * Reference review: a person's or an agent's judgement on ONE bibliographic
 * reference as ONE content block uses it, filed as a GitHub issue and
 * recorded beside the document.
 *
 * Owner, 2026-12-10: a block's ⋮ shows a badge when the block cites sources;
 * its 📚 References pane shows each reference with its provenance and the PDF,
 * and lets a reviewer say the reference was adjudicated (by a person, an
 * agent, or both), leave feedback on it, add a reference the block is
 * missing (one the folio or a layer it depends on already holds, or a new
 * one), and, where a reference has no provenance, select the passage in the
 * PDF and keep it as the provenance snapshot, optionally asking for the
 * source to be ingested deeply into the knowledge graph. *"Lightweight: just a
 * highlight within the PDF."*
 *
 * ## The two documents
 *
 * - {@link BibReviewSchema} (`folio-bib-review/v1`): what one issue says. The
 *   browser writes it as a fenced JSON block in a prefilled issue; nothing
 *   else in the issue is read.
 * - {@link BibReviewLogSchema} (`folio-bib-review-log/v1`): every review of a
 *   document's references, `folio/<doc>/bib-review.json`, appended to by the
 *   `bib-review` workflow as a pull request a maintainer merges.
 *
 * ## Who adjudicates
 *
 * The issue's author is the reviewer, read from GitHub's
 * `author_association`, never from the body. An owner, member or collaborator
 * ADJUDICATES; anyone else PROPOSES, and a proposal is kept beside the
 * adjudications, never counted as one — the rule the translation adjudication
 * already follows. `actor.kind` (`person` | `agent`, {@link ADJUDICATOR_KINDS})
 * says who made the judgement: an agent's judgement is filed under the account
 * of the collaborator running it, and the record keeps both.
 *
 * ## Provenance is a locator, not a copy
 *
 * Owner, 2026-12-10: *"keep in mind fair use. If lots of the document is being
 * selected or ingested you can't [copy] everything. Track the coordinates in
 * the document and timestamp its retrieval, so that somebody reviewing it later
 * can — if the document has not changed — go back to the original."*
 *
 * So a provenance snapshot says WHERE the passage is and WHICH copy it was read
 * in, and copies as little of it as re-finding it needs:
 *
 * - the page(s) and the highlighted region(s) on them, as fractions of the
 *   page (the coordinates);
 * - `retrieved`, when the copy was read, and `fixity`, the SHA-256 of the
 *   copy's bytes (and its version or edition when the publisher gives one). A
 *   later reviewer opens the copy, compares the digest, and if it matches the
 *   coordinates still point at the same words; if it does not, the snapshot
 *   says so instead of silently pointing somewhere else;
 * - short anchors — the first and last words (`head`, `tail`, at most
 *   {@link ANCHOR_MAX} characters each) and the passage's length — so the
 *   viewer can re-find it with its own search; these follow W3C Web
 *   Annotation's TextQuoteSelector (prefix/exact/suffix) in spirit;
 * - the verbatim passage (`quote`) ONLY when the source is open (`access`) and
 *   the passage is short ({@link FAIR_USE_QUOTE_MAX} characters). A longer
 *   selection keeps only its anchors, whatever the source's licence.
 *
 * A source that is not open access, and not reusable under its licence, is
 * never copied into the public folio or its issues: its held copy lives in the
 * folio's PRIVATE document store (`store: "private"`), and only the parts a
 * person chose to ingest deeply are derived from it (skill
 * `private-document-store`). The viewer re-finds a passage with its own
 * search (`#page=N&search=…`), so nothing heavier than the pinned pdf.js
 * viewer is needed to show it again.
 *
 * @module folio-assistant-core/schemas/bib-review
 * @graphNode schema
 */
import { z } from "zod";

import { ADJUDICATOR_KINDS } from "./adjudication.ts";
import { ReferenceKeySchema } from "./reference.ts";
import type { IssueFacts } from "./structured-submission.ts";

export const BIB_REVIEW_TAG = "folio-bib-review/v1" as const;
export const BIB_REVIEW_LOG_TAG = "folio-bib-review-log/v1" as const;
/** The label every reference-review issue carries, and the title's prefix. */
export const BIB_REVIEW_LABEL = "bib-review" as const;
export const BIB_REVIEW_TITLE_PREFIX = "[bib review]" as const;
/** Where a document's log lives, relative to the document's own directory. */
export const BIB_REVIEW_FILE = "bib-review.json" as const;

/** The answers a reviewer may give about a reference, each with what it means. */
export const BIB_REVIEW_VERDICTS = [
  { code: "supports", means: "The source says what the block cites it for." },
  { code: "partially-supports", means: "The source supports part of the block's claim; the feedback says which part does not hold." },
  { code: "does-not-support", means: "The source does not say what the block cites it for." },
  { code: "wrong-reference", means: "The citation points at the wrong work or edition; the feedback names the right one." },
  { code: "cannot-verify", means: "The reviewer could not read the source well enough to judge." },
] as const;
export type BibReviewVerdict = (typeof BIB_REVIEW_VERDICTS)[number]["code"];
const VERDICT_CODES = BIB_REVIEW_VERDICTS.map((v) => v.code) as [BibReviewVerdict, ...BibReviewVerdict[]];

/**
 * What an issue does:
 * - `adjudicate`: a verdict on a reference the block cites;
 * - `feedback`: a comment on it, with no verdict;
 * - `provenance`: the page and passage the block relies on, with no verdict;
 * - `add-reference`: a reference the block should cite and does not.
 */
export const BIB_REVIEW_ACTIONS = ["adjudicate", "feedback", "provenance", "add-reference"] as const;
export type BibReviewAction = (typeof BIB_REVIEW_ACTIONS)[number];

/** How far a source should be taken into the knowledge graph after the review. */
export const BIB_REVIEW_INGEST = ["none", "snapshot", "deep"] as const;

/** A highlighted region on a page, as fractions of the page's width and height. */
export const PageRegionSchema = z
  .object({
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1),
    w: z.number().min(0).max(1),
    h: z.number().min(0).max(1),
  })
  .strict();

/** The most verbatim text a snapshot may keep, and only of an open source. */
export const FAIR_USE_QUOTE_MAX = 300;
/** The most a re-finding anchor (the first or last words) may keep. */
export const ANCHOR_MAX = 60;

/** Whether the source may be quoted and redistributed (`dcterms:accessRights`). */
export const SOURCE_ACCESS = ["open", "restricted"] as const;
export type SourceAccess = (typeof SOURCE_ACCESS)[number];
/** Where the copy that was read is held: the public folio, or its private store. */
export const SOURCE_STORES = ["public", "private", "remote"] as const;

export const FixitySchema = z
  .object({
    /** SHA-256 of the copy's bytes, hex. */
    sha256: z.string().regex(/^[0-9a-f]{64}$/).optional(),
    /** The publisher's own version or edition (arXiv `v2`, a DOI's version, an ETag). */
    version: z.string().trim().min(1).max(200).optional(),
  })
  .strict()
  .refine((f) => f.sha256 || f.version, { message: "fixity needs a sha256 or a version" });

export const ProvenanceSnapshotSchema = z
  .object({
    /** The page, in the PDF's own numbering from 1. */
    page: z.number().int().positive(),
    /** The last page, when the passage runs over a page break. */
    toPage: z.number().int().positive().optional(),
    /** The highlighted region(s) — the coordinates — when selected in the viewer. */
    regions: z.array(PageRegionSchema).max(40).optional(),
    /** The first words of the passage, to re-find it. */
    head: z.string().trim().min(1).max(ANCHOR_MAX).optional(),
    /** The last words of the passage, to re-find it. */
    tail: z.string().trim().min(1).max(ANCHOR_MAX).optional(),
    /** The passage's length in characters, as selected. */
    length: z.number().int().nonnegative().optional(),
    /** The passage verbatim: only of an open source, and only a short one. */
    quote: z.string().trim().min(1).max(FAIR_USE_QUOTE_MAX).optional(),
    /** Whether the source may be quoted (`dcterms:accessRights`). */
    access: z.enum(SOURCE_ACCESS).default("restricted"),
    /** Where the copy read is held. */
    store: z.enum(SOURCE_STORES).optional(),
    /** The copy it was read from (a held copy, a private-store path's URL, or a mirror). */
    source: z.string().url().optional(),
    /** When that copy was retrieved, ISO 8601. */
    retrieved: z.string().datetime({ offset: true }),
    /** Which copy, exactly: what lets a later reviewer know the coordinates still hold. */
    fixity: FixitySchema.optional(),
  })
  .strict()
  .superRefine((p, ctx) => {
    if (p.quote && p.access !== "open") ctx.addIssue({ code: "custom", path: ["quote"], message: "a source that is not open is located, never quoted: keep head, tail and the coordinates" });
    if (!p.quote && !p.head && !p.regions?.length) ctx.addIssue({ code: "custom", path: ["head"], message: "a snapshot needs the passage's anchors (head/tail), its coordinates, or — for a short open passage — the quote" });
    if (p.toPage !== undefined && p.toPage < p.page) ctx.addIssue({ code: "custom", path: ["toPage"], message: "toPage is before page" });
    if (p.store === "private" && p.access === "open") ctx.addIssue({ code: "custom", path: ["store"], message: "an open source belongs in the public library, not the private store" });
  });
export type ProvenanceSnapshot = z.infer<typeof ProvenanceSnapshotSchema>;

/**
 * The Dublin Core elements a reviewer may give for a work the folio does not
 * hold — the fifteen-element set's names, as `schemas/dublin-core.ts` and the
 * catalogue read them, each repeatable where DCMES allows. The workflow turns
 * them into a `folio-reference/v1` node (`buildStandaloneReference`) and a
 * catalogue record, so nothing typed here is retyped later.
 */
export const DC_ENTRY_ELEMENTS = ["title", "creator", "date", "identifier", "publisher", "type", "language", "source", "relation", "rights", "description", "subject", "contributor", "format", "coverage"] as const;
const dcList = z.array(z.string().trim().min(1).max(500)).max(50);
export const DcEntrySchema = z
  .object(Object.fromEntries(DC_ENTRY_ELEMENTS.map((e) => [e, dcList.optional()])) as Record<(typeof DC_ENTRY_ELEMENTS)[number], z.ZodOptional<typeof dcList>>)
  .strict();
export type DcEntry = z.infer<typeof DcEntrySchema>;

/**
 * A reference the folio does not hold yet, as the reviewer describes it:
 * FREE TEXT (the citation as they would write it, or pasted BibTeX/CSL),
 * STRUCTURED (Dublin Core elements), or both. Owner, 2026-12-10: *"allow both
 * free text as well as structured entry from the Dublin Core and provenance
 * skills."* Provenance (the page and passage) is the review's own
 * {@link ProvenanceSnapshotSchema}, beside this.
 */
export const NewReferenceSchema = z
  .object({
    /** A key the reviewer proposes; the workflow derives one when absent. */
    key: ReferenceKeySchema.optional(),
    /** The citation in the reviewer's own words, or pasted BibTeX / CSL-JSON. */
    citation: z.string().trim().min(1).max(8000).optional(),
    dc: DcEntrySchema.optional(),
    /** An open-access PDF of the work, offered in the viewer once recorded. */
    pdf: z.string().url().optional(),
  })
  .strict()
  .refine((r) => !!r.citation || !!(r.dc?.title?.length || r.dc?.identifier?.length), {
    message: "a new reference needs a citation, or a Dublin Core title or identifier",
  });
export type NewReference = z.infer<typeof NewReferenceSchema>;

export const BibReviewActorSchema = z
  .object({
    kind: z.enum(ADJUDICATOR_KINDS),
    /** For an agent: what it is (a model id, a skill, a tool), as it names itself. */
    name: z.string().trim().min(1).max(200).optional(),
  })
  .strict();

export const BibReviewSchema = z
  .object({
    $schema: z.literal(BIB_REVIEW_TAG),
    action: z.enum(BIB_REVIEW_ACTIONS),
    /** The document's slug, the code issues are triaged by. */
    content: z.string().min(1).max(200),
    /** The block's label. */
    block: z.string().min(1).max(300),
    /** The block's source file, repository-relative. */
    source: z.string().min(1).max(500).optional(),
    /** The reference reviewed, or (add-reference) the existing one to add. */
    key: ReferenceKeySchema.optional(),
    verdict: z.enum(VERDICT_CODES).optional(),
    /** The judgement was made by a person, an agent, or (both) an agent and then a person. */
    actor: z.array(BibReviewActorSchema).min(1).max(4),
    feedback: z.string().max(6000).optional(),
    provenance: ProvenanceSnapshotSchema.optional(),
    reference: NewReferenceSchema.optional(),
    ingest: z.enum(BIB_REVIEW_INGEST).optional(),
  })
  .strict()
  .superRefine((r, ctx) => {
    const need = (ok: boolean, message: string, path: string) => {
      if (!ok) ctx.addIssue({ code: "custom", message, path: [path] });
    };
    if (r.action === "add-reference") need(!!r.key !== !!r.reference, "add-reference names either an existing key or a new reference, not both", "key");
    else need(!!r.key, `${r.action} needs the reference's key`, "key");
    if (r.action === "adjudicate") need(!!r.verdict, "adjudicate needs a verdict", "verdict");
    else need(!r.verdict, "only adjudicate carries a verdict", "verdict");
    if (r.action === "provenance") need(!!r.provenance, "provenance needs the page and passage", "provenance");
    if (r.action === "feedback") need(!!r.feedback?.trim(), "feedback needs text", "feedback");
    if (r.verdict && r.verdict !== "supports" && r.verdict !== "cannot-verify")
      need(!!r.feedback?.trim(), `a ${r.verdict} verdict says why, in the feedback`, "feedback");
  });
export type BibReview = z.infer<typeof BibReviewSchema>;

/** The `author_association` values that adjudicate rather than propose. */
export const ADJUDICATING_ASSOCIATIONS = ["OWNER", "MEMBER", "COLLABORATOR"] as const;

export const BibReviewEntrySchema = z
  .object({
    review: BibReviewSchema,
    issue: z.number().int().positive(),
    /** The issue's author (GitHub login). */
    by: z.string().min(1),
    association: z.string().min(1),
    at: z.string().datetime(),
    /** `adjudicated` when the author may adjudicate, else `proposed`. */
    standing: z.enum(["adjudicated", "proposed"]),
  })
  .strict();
export type BibReviewEntry = z.infer<typeof BibReviewEntrySchema>;

export const BibReviewLogSchema = z
  .object({
    $schema: z.literal(BIB_REVIEW_LOG_TAG),
    content: z.string().min(1),
    entries: z.array(BibReviewEntrySchema),
  })
  .strict();
export type BibReviewLog = z.infer<typeof BibReviewLogSchema>;

export const emptyLog = (content: string): BibReviewLog => ({ $schema: BIB_REVIEW_LOG_TAG, content, entries: [] });

// ── The issue: a structured submission of kind `bib-review` ───────────────

/** The issue's title: action, document, reference and block, so it can be triaged unopened. */
export function bibReviewTitle(r: BibReview): string {
  const t = r.reference?.dc?.title?.[0] ?? r.reference?.citation;
  const what = r.key ?? (t ? `new: ${t.replace(/\s+/g, " ").slice(0, 60)}` : "new reference");
  const how = r.action === "adjudicate" ? `${r.verdict}` : r.action;
  return `${BIB_REVIEW_TITLE_PREFIX} ${how} [${r.content}]: ${what} — ${r.block}`;
}

/**
 * The lines a person reads above the record. The browser runs this same
 * function (`bib-review-runtime.ts` embeds its source), so it may name only
 * its arguments and the module's constants.
 */
export function bibReviewSummary(r: BibReview, ctx?: { url?: string }): string[] {
  const who = r.actor.map((a) => (a.kind === "agent" ? `agent${a.name ? ` (${a.name})` : ""}` : "person")).join(" + ");
  const dc = r.reference?.dc;
  const dcLine = dc
    ? Object.entries(dc)
        .filter(([, v]) => v && v.length)
        .map(([k, v]) => `dc:${k} = ${(v as string[]).join("; ")}`)
        .join(" · ")
    : "";
  const verdict = r.verdict ? BIB_REVIEW_VERDICTS.find((v) => v.code === r.verdict) : undefined;
  return [
    `**Content:** \`${r.content}\``,
    `**Block:** \`${r.block}\`${ctx && ctx.url ? ` — ${ctx.url}` : ""}`,
    r.source ? `**Source:** \`${r.source}\`` : "",
    r.key ? `**Reference:** \`${r.key}\`` : "",
    verdict ? `**Verdict:** ${verdict.code} — ${verdict.means}` : "",
    `**Reviewed by:** ${who}`,
    r.provenance
      ? `**Provenance (located in the source):** p. ${r.provenance.page}${r.provenance.toPage && r.provenance.toPage !== r.provenance.page ? `–${r.provenance.toPage}` : ""}` +
        `${r.provenance.regions && r.provenance.regions.length ? `, ${r.provenance.regions.length} highlighted region(s)` : ""}` +
        `${r.provenance.length ? `, ${r.provenance.length} characters` : ""} · ${r.provenance.access === "open" ? "open source" : "not open: located, not quoted"}` +
        `${r.provenance.store === "private" ? " · held in the private document store" : ""}`
      : "",
    r.provenance ? `**Retrieved:** ${r.provenance.retrieved}${r.provenance.fixity && r.provenance.fixity.sha256 ? ` · sha256 \`${r.provenance.fixity.sha256}\`` : ""}${r.provenance.fixity && r.provenance.fixity.version ? ` · version ${r.provenance.fixity.version}` : ""}` : "",
    r.provenance && r.provenance.quote ? `> ${r.provenance.quote.replace(/\s+/g, " ")}` : "",
    r.provenance && !r.provenance.quote && (r.provenance.head || r.provenance.tail) ? `> “${(r.provenance.head || "").replace(/\s+/g, " ")} … ${(r.provenance.tail || "").replace(/\s+/g, " ")}”` : "",
    r.reference?.citation ? `**New reference (as written):** ${r.reference.citation.replace(/\s+/g, " ").slice(0, 600)}` : "",
    dcLine ? `**New reference (Dublin Core):** ${dcLine}` : "",
    r.reference?.pdf ? `**PDF:** ${r.reference.pdf}` : "",
    r.ingest && r.ingest !== "none" ? `**Ingest:** ${r.ingest === "deep" ? "ingest the source deeply into the knowledge graph" : "keep the provenance snapshot"}` : "",
  ]
    .filter((l) => l !== "")
    .map((l) => `${l}  `)
    .concat(r.feedback && r.feedback.trim() ? ["", r.feedback.trim()] : []);
}

// ── The log: appended to once per issue ─────────────────────────────────────

/** Whether an issue's author adjudicates (`true`) or proposes. */
export const adjudicates = (association: string): boolean => (ADJUDICATING_ASSOCIATIONS as readonly string[]).includes(association.toUpperCase());

/**
 * The log with one issue's review added. An issue already recorded is
 * replaced, not added twice, so re-running the workflow on an edited issue
 * corrects its entry.
 */
export function recordReview(log: BibReviewLog, review: BibReview, issue: IssueFacts): BibReviewLog {
  if (review.content !== log.content) throw new Error(`the review is about \`${review.content}\`, the log is \`${log.content}\`'s`);
  const entry: BibReviewEntry = {
    review,
    issue: issue.number,
    by: issue.login,
    association: issue.association.toUpperCase(),
    at: issue.at,
    standing: adjudicates(issue.association) ? "adjudicated" : "proposed",
  };
  BibReviewEntrySchema.parse(entry);
  const entries = log.entries.filter((e) => e.issue !== issue.number).concat(entry);
  entries.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.issue - b.issue));
  return { ...log, entries };
}

// ── What a page shows: per block, per reference ────────────────────────────

export interface RefReviewState {
  /** The latest adjudicated verdict, else the latest proposed one. */
  verdict?: BibReviewVerdict;
  /** Who adjudicated: by a person, by an agent, both, or only proposals so far. */
  status: "person" | "agent" | "person+agent" | "proposed" | "feedback";
  /** The latest adjudicated verdicts of a person and of an agent disagree. */
  disputed?: boolean;
  /** The latest adjudicated snapshot, else the latest proposed one. */
  provenance?: ProvenanceSnapshot & { standing: "adjudicated" | "proposed" };
  /** Each review, newest first, as a line a reader can follow to its issue. */
  history: { issue: number; by: string; at: string; action: BibReviewAction; standing: "adjudicated" | "proposed"; verdict?: string; actor: string; feedback?: string }[];
}

export interface MissingReference {
  issue: number;
  standing: "adjudicated" | "proposed";
  key?: string;
  title?: string;
  by: string;
  at: string;
}

export interface BibReviewSummary {
  $schema: "folio-bib-review-summary/v1";
  content: string;
  blocks: Record<string, { refs: Record<string, RefReviewState>; missing: MissingReference[] }>;
}

/** A new reference's name for a reader: its dc:title, else its citation's first line. */
const newTitle = (r: BibReview): string | undefined => r.reference?.dc?.title?.[0] ?? r.reference?.citation?.split("\n")[0]?.slice(0, 200);

const actorText = (r: BibReview) => r.actor.map((a) => (a.kind === "agent" ? `agent${a.name ? ` ${a.name}` : ""}` : "person")).join(" + ");

/** The log, read the way a page shows it: per block, the state of each reference and what is missing. */
export function summarizeLog(log: BibReviewLog): BibReviewSummary {
  const out: BibReviewSummary = { $schema: "folio-bib-review-summary/v1", content: log.content, blocks: {} };
  const byTime = [...log.entries].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : b.issue - a.issue));
  for (const e of byTime) {
    const r = e.review;
    const blk = (out.blocks[r.block] ??= { refs: {}, missing: [] });
    if (r.action === "add-reference") {
      blk.missing.push({ issue: e.issue, standing: e.standing, by: e.by, at: e.at, ...(r.key ? { key: r.key } : {}), ...(newTitle(r) ? { title: newTitle(r)! } : {}) });
      if (!r.key) continue;
    }
    const key = r.key!;
    const st = (blk.refs[key] ??= { status: "feedback", history: [] });
    st.history.push({
      issue: e.issue,
      by: e.by,
      at: e.at,
      action: r.action,
      standing: e.standing,
      actor: actorText(r),
      ...(r.verdict ? { verdict: r.verdict } : {}),
      ...(r.feedback?.trim() ? { feedback: r.feedback.trim().slice(0, 600) } : {}),
    });
    if (r.provenance && (!st.provenance || (st.provenance.standing === "proposed" && e.standing === "adjudicated")))
      st.provenance = { ...r.provenance, standing: e.standing };
  }
  // Status and verdict from the whole history, not the order it was read in.
  for (const blk of Object.values(out.blocks))
    for (const st of Object.values(blk.refs)) {
      const verdicts = st.history.filter((h) => h.verdict);
      const adj = verdicts.filter((h) => h.standing === "adjudicated");
      const person = adj.some((h) => h.actor.includes("person"));
      const agent = adj.some((h) => h.actor.includes("agent"));
      st.status = person && agent ? "person+agent" : person ? "person" : agent ? "agent" : verdicts.length ? "proposed" : "feedback";
      const v = (adj[0] ?? verdicts[0])?.verdict as BibReviewVerdict | undefined;
      if (v) st.verdict = v;
      // A later verdict by the same kind of reviewer corrects an earlier one;
      // a person and an agent who last said different things disagree.
      const lastPerson = adj.find((h) => h.actor.includes("person"));
      const lastAgent = adj.find((h) => h.actor.includes("agent") && !h.actor.includes("person"));
      if (lastPerson && lastAgent && lastPerson.verdict !== lastAgent.verdict) st.disputed = true;
    }
  return out;
}
