/**
 * `library-realisation/v1` — a library entry's statements beside the forms a
 * folio has given them, one file per entry, read by the library viewer and
 * by the bibliography.
 *
 * A library entry is **L1**, the source as published. A statement in it (a
 * theorem, a recommendation, a decision rule) can be taken further by a
 * folio, in layers that are the same for every content type:
 *
 * | layer | what it is | a paper folio | a guideline folio |
 * |---|---|---|---|
 * | L1 | the source's own statement | the theorem as printed | the recommendation, the decision-tree figure |
 * | L2 | the statement made precise, still read by people | the Lean doc comment, the proof sketch | the decision table (DMN) |
 * | L3 | the executable form | the Lean declaration | the CQL / FHIR PlanDefinition |
 *
 * This file is what a producer writes and the viewers read. It names no
 * content type: a producer for Lean (the science layer's
 * `cited-result-audit.py --realisations`) and a producer for DMN write the
 * same shape, and a page shows both the same way. The rule is the skill
 * `realisation-layers` (the content core).
 *
 * ## What is quoted, and why so little
 *
 * `excerpt` is the source's statement, cut to identify the result beside its
 * forms: a quotation for identification, never a copy of the work. A
 * producer sets `truncated` when it cut the text; a viewer says so.
 *
 * `snapshot` is the same statement as printed: a PNG cropped from its source
 * page, under the same rule — one statement, to identify it.
 *
 * ## Links are site-root routes
 *
 * `href` is relative to the site root (`en/lean/<folio>/#/m/…`), so the same file
 * is right on every page that reads it, at any depth. The producer knows the
 * routes of what it produced; the viewer only prefixes the site root.
 *
 * @graphNode schema
 */
import { z } from "zod";

export const LIBRARY_REALISATION_SCHEMA_ID = "library-realisation/v1" as const;

/**
 * Where a site holds the files, beside the entries the viewer already reads
 * (`assets/library/entries/<id>.json`): `<dir>/<entry id>.json`. An entry
 * with no file has no realisation yet, which is an answer, not a failure.
 */
export const LIBRARY_REALISATION_SITE_DIR = "assets/library/realisations";

export const RealisationLayerSchema = z.enum(["L1", "L2", "L3"]);

/** A folio block that uses a realisation: it formalises it, or cites the statement. */
export const RealisationUserSchema = z
  .object({
    label: z.string().min(1),
    title: z.string().optional(),
    document: z.string().optional(),
    /** Repository-relative path of the block's file. */
    path: z.string().optional(),
    how: z.enum(["formalises", "cites"]),
    /** Site-root route of the block on its document's page. */
    href: z.string().optional(),
  })
  .passthrough();

/** One form a statement has been given above L1. */
export const RealisationSchema = z
  .object({
    layer: RealisationLayerSchema,
    /** The language of the form: `lean`, `dmn`, `cql`, `fhir`. */
    form: z.string().min(1),
    /** Its name in that language: a Lean declaration, a decision table's id. */
    name: z.string().min(1),
    /** How far it has got, in the producer's own words (`proved`, `stated`, `defect`; `draft`, `validated`). */
    status: z.string().optional(),
    keyword: z.string().optional(),
    source: z.object({ path: z.string().min(1), line: z.number().int().positive().optional() }).passthrough().optional(),
    /** Site-root route of the form's own page (the Lean render, the DMN viewer). */
    href: z.string().optional(),
    /** The form's own reading in words, a layer below it: a Lean doc comment is L2 beside its L3 declaration. */
    description: z.object({ layer: RealisationLayerSchema, text: z.string() }).optional(),
    usedBy: z.array(RealisationUserSchema).optional(),
  })
  .passthrough();

/** A statement of the entry, with its excerpt and its realisations. */
export const RealisedStatementSchema = z
  .object({
    /** The claim id, `<entry id>#<kind>:<number>`, with the source's own number. */
    claim: z.string().min(1),
    kind: z.string().optional(),
    number: z.string().optional(),
    name: z.string().optional(),
    pages: z.string().optional(),
    section: z.string().optional(),
    sectionFile: z.string().optional(),
    /** The ladder rung of the citation (`cited-result-escalation`): `extracted`, `stated`, `proved`, `defect`. */
    rung: z.string().optional(),
    /** The entry's block for the statement (`<block id>` under `library/<entry>/blocks/`). */
    block: z.string().optional(),
    excerpt: z.object({ text: z.string(), truncated: z.boolean(), layer: RealisationLayerSchema }).optional(),
    /**
     * The statement as the source prints it: a PNG cropped from its page, since
     * a formula seldom survives text extraction. One statement on one page, with
     * a few lines of the page around it for its setting; the statement never
     * more than half the page (`truncated` when cut). Only a statement with an
     * excerpt has one, so an entry whose text is withheld has none.
     */
    snapshot: z
      .object({
        layer: RealisationLayerSchema,
        /** Site-root route of the PNG. */
        href: z.string().min(1),
        /** The page of the source PDF it was cropped from, 1-based. */
        page: z.number().int().positive().optional(),
        width: z.number().int().positive().optional(),
        height: z.number().int().positive().optional(),
        truncated: z.boolean().optional(),
        /** Lines of the page shown above and below the statement, as `grep -B -A` would. */
        context: z.tuple([z.number().int().nonnegative(), z.number().int().nonnegative()]).optional(),
        /** Whether bars in the margins mark the statement's own lines among them. */
        marked: z.boolean().optional(),
      })
      .passthrough()
      .optional(),
    realisations: z.array(RealisationSchema),
  })
  .passthrough();

/**
 * How far a statement's formal form has got, as an overview row says it. The
 * first three are the ladder's (`cited-result-escalation`): a link from the
 * form names the claim. `ingest-linked` is a match ingestion made by name and
 * nothing confirms, so a page never counts it as proved; `paper-cited` means
 * the folio cites the source but nothing names this statement; `none`, neither.
 */
export const OVERVIEW_STATUSES = ["proved", "stated", "defect", "ingest-linked", "paper-cited", "none"] as const;
export const OverviewStatusSchema = z.enum(OVERVIEW_STATUSES);

/** One numbered statement of the entry: its number, kind and pages, never its text. */
export const OverviewRowSchema = z
  .object({
    claim: z.string().min(1),
    kind: z.string().optional(),
    number: z.string().optional(),
    pages: z.string().optional(),
    block: z.string().optional(),
    status: OverviewStatusSchema,
    /** The forms that name it: linked when the producer knows their page; `unconfirmed` for an ingest-time match. */
    lean: z
      .array(z.object({ name: z.string().min(1), status: z.string().optional(), href: z.string().optional() }).passthrough())
      .optional(),
  })
  .passthrough();

/**
 * Every statement of the entry with how far it has got, not only the realised
 * ones (owner, 2026-12-04: a per-paper overview for every ingested paper).
 * It lists numbers, kinds and pages only, so it quotes nothing of the source.
 */
export const RealisationOverviewSchema = z
  .object({
    results: z.array(OverviewRowSchema),
    /** Rows by status; a status with none is left out. */
    tally: z.partialRecord(OverviewStatusSchema, z.number().int().positive()).optional(),
    /** Kinds counted but not listed (remarks), by kind. */
    notListed: z.record(z.string(), z.number().int().nonnegative()).optional(),
    /** Where the folio cites the entry: files, grouped by directory. */
    citedBy: z
      .object({
        files: z.number().int().nonnegative(),
        places: z.array(z.object({ path: z.string().min(1), files: z.number().int().positive(), href: z.string().optional() }).passthrough()),
      })
      .passthrough()
      .optional(),
  })
  .passthrough();

export const LibraryRealisationSchema = z
  .object({
    $schema: z.literal(LIBRARY_REALISATION_SCHEMA_ID),
    /** The library entry's id. */
    id: z.string().min(1),
    generatedBy: z.string().optional(),
    /**
     * Who wrote the source and where to read it (owner, 2026-12-04: "only fair
     * use for lean w/ links back to source"). From the folio's reference record.
     */
    source: z
      .object({
        title: z.string().min(1),
        authors: z.array(z.string()).optional(),
        issued: z.string().optional(),
        container: z.string().optional(),
        url: z.string().optional(),
        reference: z.string().optional(),
      })
      .passthrough()
      .optional(),
    statements: z.array(RealisedStatementSchema),
    overview: RealisationOverviewSchema.optional(),
  })
  .passthrough();

export type LibraryRealisation = z.infer<typeof LibraryRealisationSchema>;
export type RealisedStatement = z.infer<typeof RealisedStatementSchema>;
export type Realisation = z.infer<typeof RealisationSchema>;
export type RealisationOverview = z.infer<typeof RealisationOverviewSchema>;
