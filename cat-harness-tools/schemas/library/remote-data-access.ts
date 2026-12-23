/**
 * A remote data access, as one record: where a dataset came from, how it was
 * fetched, what was taken from it, and what was checked.
 *
 * @module schemas/remote-data-access
 * @graphNode schema
 *
 * `folio-remote-access/v1` is the general record of the process in the skill
 * `remote-data-access`. It is not a new tabular format: it rides in a library
 * entry's `source.access` (`source` is an open record in both
 * `folio-tabular-records/v1` and `folio-tabular-csvw/v1`), beside the
 * `sha256` and `bytes` those already carry, and says the part they do not —
 * where the bytes were fetched FROM, by what route, when, and how a selection
 * was made from them.
 *
 * ## Vocabulary reused, not invented
 *
 * Each field names the published term it corresponds to: DCAT
 * (`dcat:downloadURL`, `dcat:Distribution`, `dcat:mediaType`), PROV-O
 * (`prov:wasDerivedFrom`, `prov:atTime`, `prov:wasGeneratedBy`), Dublin Core
 * (`dcterms:issued`, `dcterms:license`, `dcterms:bibliographicCitation`) and
 * W3C CSVW for the output table. The record is plain JSON, as
 * `tabular.csvw.json` is, because the three-state rule below depends on a
 * DETERMINED null, which JSON-LD drops.
 *
 * ## Three states, never two
 *
 * `retrievedAt` is a date, or `null` WITH a reason. A date nobody recorded is
 * not written as today's. The same holds for `terms`: the record points at the
 * entry's `licence.json` (`source-licence.ts`) and says whether it is
 * `stated`, `unknown` or `absent`; it never carries a licence of its own.
 *
 * ## A mirror is named as a mirror
 *
 * When the authority is unreachable and the bytes came from a verbatim copy in
 * a versioned distribution (SciPy's embed of NIST's table, the PDG's own
 * `pdg.sqlite` inside a PyPI wheel), `transport` is `package-distribution` or
 * `mirror` and `via` says which, with name and version. The authority is never
 * recorded as where the bytes were fetched from when they were not.
 *
 * ## The source format is declared, and its parser spec comes with it
 *
 * A format is a tagged variant that carries what a reader needs to parse it:
 * a fixed-width table its column layout, a sqlite database the database
 * tables it reads, a workbook its sheets. The tabular record's `format` enum
 * names the same format; `folio-tabular-csvw/v1` is the record for delimited
 * text and workbooks the CSVW extractors read, and `folio-tabular-records/v1`
 * stays the record for the formats they do not (`fixed-width`, `sqlite`).
 *
 * ## Checks record that they RAN
 *
 * A check is `ran: true` with a result, or `ran: false` with a reason. "Not
 * run" is a finding; a check that is absent is a gap, and the two are never
 * reported alike.
 */
import { z } from "zod";

export const REMOTE_ACCESS_SCHEMA_ID = "folio-remote-access/v1";

const IsoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const Sha256 = z.string().regex(/^[0-9a-f]{64}$/);

/** How the bytes reached us. */
export const TRANSPORTS = ["direct", "mirror", "package-distribution", "vendored"] as const;

/** The route, when it is not the authority itself. */
export const ViaSchema = z.object({
  kind: z.enum(["pypi", "npm", "crates", "git", "mirror", "other"]),
  name: z.string().min(1),
  version: z.string().min(1),
  /** The file inside the distribution, e.g. `scipy/constants/_codata.py` or `pdg/pdg.sqlite`. */
  path: z.string().min(1),
  /** sha256 of the distribution archive (wheel, sdist) the file was read from, when it was obtained as one. */
  distributionSha256: Sha256.optional(),
  /** sha256 of the file inside the distribution, when that file is not the data itself (an embed). */
  fileSha256: Sha256.optional(),
  /** Why the authority was not used, in the words of the environment that refused it. */
  reason: z.string().min(1),
});

export const FixedWidthFormat = z.object({
  id: z.literal("fixed-width"),
  /** The authority's own layout statement (a Fortran format, or a column table), verbatim. */
  layout: z.string().min(1),
  layoutKind: z.enum(["fortran-format", "column-slices", "prose"]),
  headerLines: z.number().int().nonnegative(),
});

export const SqliteFormat = z.object({
  id: z.literal("sqlite"),
  /** The tables read; the rest of the database is not part of the record. */
  tables: z.array(z.string().min(1)).min(1),
  /** The column whose text is the published value, when REAL columns are not to be trusted. */
  valueColumn: z.string().min(1).optional(),
});

export const DelimitedFormat = z.object({
  id: z.literal("delimited"),
  delimiter: z.string().min(1),
  headerRow: z.number().int().positive().nullable(),
});

export const WorkbookFormat = z.object({
  id: z.literal("workbook"),
  family: z.enum(["xlsx", "ods"]),
  sheets: z.array(z.string().min(1)).min(1),
});

export const SourceFormatSchema = z.discriminatedUnion("id", [
  FixedWidthFormat,
  SqliteFormat,
  DelimitedFormat,
  WorkbookFormat,
]);

/** The rows taken from the source. */
export const SelectionSchema = z.object({
  language: z.enum(["sql", "row-filter", "all"]),
  /** The statement or predicate itself. Absent only for `all`. */
  statement: z.string().min(1).optional(),
  expectedRows: z.number().int().nonnegative(),
  /** Why these rows and not others. A selection nobody can justify is a fit. */
  rationale: z.string().min(1),
});

export const CheckSchema = z
  .object({
    id: z.enum([
      "hash-matches-source",
      "rerun-reproduces-record",
      "row-count-matches-selection",
      "terms-recorded",
      "record-schema-valid",
      "no-float-in-values",
      "blind-round-trip",
    ]),
    ran: z.boolean(),
    result: z.enum(["pass", "fail", "n/a"]).optional(),
    on: IsoDate.optional(),
    /** The report the check wrote, or why it was not run. */
    evidence: z.string().min(1),
  })
  .refine((c) => (c.ran ? c.result !== undefined && c.on !== undefined : c.result === undefined), {
    message: "a check that ran carries a result and a date; one that did not carries neither and says why in `evidence`",
    path: ["ran"],
  });

export const RemoteAccessSchema = z
  .object({
    $schema: z.literal(REMOTE_ACCESS_SCHEMA_ID),
    authority: z.object({
      name: z.string().min(1),
      /** `dcat:landingPage` */
      homepage: z.string().url().optional(),
    }),
    edition: z.object({
      label: z.string().min(1),
      /** `dcterms:issued`, when the authority states it. */
      issued: IsoDate.optional(),
      citation: z.string().min(1),
    }),
    locator: z.object({
      /** The authority's canonical address for the data (`dcat:downloadURL`). */
      primaryUrl: z.string().url(),
      transport: z.enum(TRANSPORTS),
      via: ViaSchema.optional(),
    }),
    retrieval: z
      .object({
        retrievedAt: IsoDate.nullable(),
        /** Required when `retrievedAt` is null: nobody recorded it, and that is the finding. */
        retrievedAtReason: z.string().min(1).optional(),
        tool: z.string().min(1),
      })
      .refine((r) => r.retrievedAt !== null || !!r.retrievedAtReason, {
        message: "`retrievedAt: null` must say why in `retrievedAtReason`; an unrecorded date is not written as today's",
        path: ["retrievedAtReason"],
      }),
    integrity: z.object({ sha256: Sha256, bytes: z.number().int().positive() }),
    terms: z.object({
      /** The entry's licence record, `source-licence.ts` shape. */
      file: z.string().min(1),
      status: z.enum(["stated", "unknown", "absent"]),
      /** A citation the authority asks for, quoted, when it asks for one. */
      citationRequirement: z.string().min(1).optional(),
    }),
    format: SourceFormatSchema,
    selection: SelectionSchema,
    transform: z.object({
      tool: z.string().min(1),
      /** Values are kept as decimal strings; a float anywhere in a value is a defect. */
      valueRule: z.literal("decimal-strings"),
    }),
    output: z.object({
      values: z.string().min(1),
      tabular: z.string().min(1),
      rows: z.number().int().nonnegative(),
    }),
    checks: z.array(CheckSchema),
  })
  .superRefine((r, ctx) => {
    if (r.locator.transport !== "direct" && !r.locator.via)
      ctx.addIssue({ code: "custom", path: ["locator", "via"], message: "a non-direct transport names its route in `via`" });
    if (r.locator.transport === "direct" && r.locator.via)
      ctx.addIssue({ code: "custom", path: ["locator", "via"], message: "`via` on a direct fetch contradicts it" });
    if (r.format.id === "sqlite" && r.selection.language !== "sql")
      ctx.addIssue({ code: "custom", path: ["selection", "language"], message: "a sqlite source is selected by `sql`" });
    if (r.selection.language !== "all" && !r.selection.statement)
      ctx.addIssue({ code: "custom", path: ["selection", "statement"], message: "a selection other than `all` states its statement" });
    if (r.selection.expectedRows !== r.output.rows)
      ctx.addIssue({ code: "custom", path: ["output", "rows"], message: "output rows must equal the selection's expected rows" });
  });

export type RemoteAccess = z.infer<typeof RemoteAccessSchema>;

/** Checks the process requires before a record may be adjudicated: every one has RUN. */
export function checksNotRun(r: RemoteAccess): string[] {
  return r.checks.filter((c) => !c.ran).map((c) => c.id);
}
