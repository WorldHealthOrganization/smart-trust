/**
 * Consistent KG representation and addressing for empirical results extracted
 * from papers (`folio-empirical-results/v1`).
 *
 * @module folio-assistant-core/schemas/empirical-result
 * @graphNode schema
 *
 * When a folio quotes an experimental measurement, clinical-trial endpoint,
 * epidemiological estimate, or benchmark table entry from a published paper,
 * the value must neither be hand-copied as an unpinned prose literal nor
 * severed from its bibliographic / Dublin Core source. Instead, empirical
 * results extracted from `library/<bib-slug>/` are recorded as an overlaid KG
 * node (`nodeKind: "empirical-results"`) on that content source node, bound to
 * `references/<bib-slug>`, and referenced consistently in prose via:
 *
 *   `{{ <instance>.library.<bib-slug>.empirical.<slug> }}` + `\cite{<bib-slug>}`
 *
 * @conformsTo dcmi-terms
 * @conformsTo purl-bibo
 */
import { z } from "zod";
import { nodeKind } from "@litlfred/cat-harness-tools/schemas/kg/node-kind.ts";
import { ReferenceKeySchema } from "./reference.ts";
import { ObservatorySlugSchema } from "./trusted-data-observatory.ts";

export const EMPIRICAL_RESULTS_SCHEMA_TAG = "folio-empirical-results/v1" as const;

export const EmpiricalUncertaintySchema = z
  .object({
    combined: z.string().min(1).nullable().optional(),
    statistical: z.string().min(1).nullable().optional(),
    systematic: z.string().min(1).nullable().optional(),
  })
  .strict();

export const EmpiricalLocatorSchema = z
  .object({
    /** Ingested `library/<bib-slug>/sections/<sectionId>.md` when available. */
    sectionId: z.string().min(1).optional(),
    /** Page number in the published work's numbering. */
    page: z.number().int().positive().optional(),
    /** Exact table, equation, or figure locator (e.g. `Table 2, row 5`, `Eq. (14)`). */
    locator: z.string().min(1),
  })
  .strict();

export const EmpiricalPaperMeasurementSchema = z
  .object({
    /** Stable slug within the paper's empirical overlay. */
    slug: ObservatorySlugSchema,
    /** Measured quantity, endpoint, or observable name. */
    observable: z.string().min(1),
    /** Exact reported central/point value as a string (never float64). */
    value: z.string().min(1),
    /** Physical, clinical, or statistical unit (`MeV`, `mmHg`, `hazard-ratio`, `dimensionless`, etc.). */
    unit: z.string().min(1),
    /** Reported uncertainty (structured stat/syst/combined or single string, or `null` if upper/lower bound). */
    uncertainty: z.union([z.string().min(1), EmpiricalUncertaintySchema]).nullable().optional(),
    /** Experimental conditions, cohort, energy scale, or kinematic regime. */
    conditions: z.string().min(1).optional(),
    /** Exact locator inside the source paper. */
    sourceLocator: EmpiricalLocatorSchema,
    /** Optional verbatim excerpt from the paper table/text for auditability. */
    verbatimQuote: z.string().min(1).optional(),
  })
  .strict();
export type EmpiricalPaperMeasurement = z.infer<typeof EmpiricalPaperMeasurementSchema>;

export const EmpiricalResultsNodeSchema = z
  .object({
    $schema: z.literal(EMPIRICAL_RESULTS_SCHEMA_TAG),
    /** Bibliographic key in `references/<referenceKey>`, matching `library/<libraryId>/` when held. */
    referenceKey: ReferenceKeySchema,
    /** Associated KG node kind (`empirical-results`). */
    nodeKind: z.literal("empirical-results").default("empirical-results"),
    /** Content source node holding the ingested paper (`library/<libraryId>`). */
    libraryId: z.string().min(1),
    /** Optional instance name when held in an upstream layer's library. */
    instance: z.string().min(1).optional(),
    /** Optional Qualified Dublin Core record path (`dublin-core.jsonld`). */
    dublinCoreRef: z.string().min(1).optional(),
    results: z.array(EmpiricalPaperMeasurementSchema).min(1),
  })
  .strict()
  .superRefine((node, ctx) => {
    const seen = new Set<string>();
    node.results.forEach((r, idx) => {
      if (seen.has(r.slug)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["results", idx, "slug"],
          message: `Duplicate empirical result slug "${r.slug}" for reference "${node.referenceKey}"`,
        });
      }
      seen.add(r.slug);
    });
  });
export type EmpiricalResultsNode = z.infer<typeof EmpiricalResultsNodeSchema>;

export const EmpiricalResultsKind = nodeKind(
  "folio-empirical-results",
  [],
  EmpiricalResultsNodeSchema.shape,
);

/** Mint the canonical Liquid reference string for an empirical paper result. */
export function formatEmpiricalAddress(
  instance: string,
  libraryId: string,
  slug: string,
  field?: "value" | "unit" | "uncertainty",
): string {
  const base = `${instance}.library.${libraryId}.empirical.${slug}`;
  return field && field !== "value" ? `${base}.${field}` : base;
}

export interface ParsedEmpiricalAddress {
  instance: string;
  libraryId: string;
  slug: string;
  field: "value" | "unit" | "uncertainty";
  nodeKind: "empirical-results";
}

const EMPIRICAL_LIQUID_RE =
  /\{\{\s*([A-Za-z0-9_-]+)\.library\.([A-Za-z0-9._-]+)\.empirical\.([a-z0-9-]+)(?:\.(value|unit|uncertainty))?(?:\s*\|[^}]*)?\s*\}\}/g;

/** Extract all canonical empirical paper references from narrative markdown. */
export function extractEmpiricalAddresses(markdown: string): ParsedEmpiricalAddress[] {
  const out: ParsedEmpiricalAddress[] = [];
  for (const m of markdown.matchAll(EMPIRICAL_LIQUID_RE)) {
    out.push({
      instance: m[1]!,
      libraryId: m[2]!,
      slug: m[3]!,
      field: (m[4] as "value" | "unit" | "uncertainty" | undefined) ?? "value",
      nodeKind: "empirical-results",
    });
  }
  return out;
}

/**
 * Check that every `{{ <instance>.library.<bib-slug>.empirical.<slug> }}` in a
 * narrative block is backed by a bibliographic citation to `<bib-slug>` in
 * either inline prose (`\cite{...}` / `[...]`) or `block.cites[]`.
 */
export function findUncitedEmpiricalAddresses(
  markdown: string,
  blockCites: readonly string[] = [],
): ParsedEmpiricalAddress[] {
  const refs = extractEmpiricalAddresses(markdown);
  if (refs.length === 0) return [];
  const cited = new Set<string>(blockCites);
  for (const cm of markdown.matchAll(/\\cite(?:\[[^\]]*\])?\{([^}]+)\}/g)) {
    for (const k of cm[1]!.split(",")) if (k.trim()) cited.add(k.trim());
  }
  for (const bm of markdown.matchAll(/\[@?([A-Za-z0-9][A-Za-z0-9._:+-]*)\]/g)) {
    cited.add(bm[1]!);
  }
  return refs.filter((r) => !cited.has(r.libraryId));
}
