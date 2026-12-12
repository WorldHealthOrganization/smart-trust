/**
 * Trusted Data Observatory protocol for general datasets across domains.
 *
 * @module folio-assistant-core/schemas/trusted-data-observatory
 * @graphNode schema
 *
 * Generalises dataset ingestion beyond any single scientific constants table to
 * arbitrary trusted data observatories (WHO Global Health Observatory, World
 * Bank, Eurostat, UN Data, CDC/ECDC surveillance tables, NIST/CODATA, IAEA/AME,
 * PDG, clinical registries, etc.) while preserving Qualified Dublin Core
 * (`folio-dublin-core/v1`) and bibliographic CSL-JSON (`folio-reference/v1`)
 * provenance on the content source node (`library/<slug>/`).
 *
 * Key invariants:
 * 1. Exact decimal/textual representation (`value` is a non-empty string, never
 *    an IEEE-754 float; defined exact constants carry `exact: true` and
 *    `uncertainty: null`).
 * 2. Acquisition honesty (`primaryUrl` names the canonical publisher endpoint;
 *    `obtainedFrom` states the exact distribution or snapshot bytes were read
 *    from, with `sha256` fixity).
 * 3. Every observatory reference is associated to KG node kind
 *    `observatory-datasets` and can be overlaid onto `library/<slug>/` beside
 *    `dublin-core.jsonld` and `empirical-results.json`.
 *
 * @conformsTo dcmi-terms
 */
import { z } from "zod";
import { nodeKind } from "@litlfred/cat-harness-tools/schemas/kg/node-kind.ts";
import { ReferenceKeySchema } from "./reference.ts";

export const OBSERVATORY_DATASET_SCHEMA_TAG = "folio-observatory-dataset/v1" as const;

export const ObservatorySlugSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
  message: "observatory indicator slug must be lowercase kebab-case ([a-z0-9-]+)",
});

export const ObservatoryTrustTierSchema = z.enum([
  "intergovernmental",
  "national-metrology",
  "public-health-agency",
  "standards-body",
  "peer-reviewed-consortium",
  "institutional-registry",
]);

export const ObservatoryProtocolKindSchema = z.enum([
  "sdmx",
  "odata",
  "rest-json",
  "csvw",
  "fixed-width",
  "sparql",
  "archive-release",
]);

export const ObservatoryAuthoritySchema = z
  .object({
    /** Stable slug for the observatory (e.g. `who-gho`, `nist-codata`, `world-bank-wdi`, `pdg`). */
    id: ObservatorySlugSchema,
    /** Human-readable observatory title. */
    title: z.string().min(1),
    /** Publishing body (e.g. `World Health Organization`, `NIST`). */
    publisher: z.string().min(1),
    /** Canonical home URL of the observatory. */
    canonicalUrl: z.string().url(),
    /** Transport / serialization protocol used by the observatory. */
    protocol: ObservatoryProtocolKindSchema,
    /** Governance / trust classification of the observatory. */
    trustTier: ObservatoryTrustTierSchema,
  })
  .strict();
export type ObservatoryAuthority = z.infer<typeof ObservatoryAuthoritySchema>;

export const ObservatoryProvenanceSchema = z
  .object({
    /** Release or edition identifier (e.g. `2024-Q4`, `CODATA 2022`, `AME2020`). */
    edition: z.string().min(1),
    /** Publisher's canonical URL for this dataset/edition. */
    primaryUrl: z.string().url(),
    /** Exact source the bytes were actually read from (never claim `primaryUrl` when read from a mirror/package). */
    obtainedFrom: z.string().min(1),
    /** ISO-8601 retrieval date (`YYYY-MM-DD` or full timestamp). */
    retrievedAt: z.string().min(1),
    /** SHA-256 hex digest of the raw source payload. */
    sha256: z.string().regex(/^[0-9a-f]{64}$/),
    /** Optional Qualified Dublin Core sibling record (`dublin-core.jsonld`). */
    dublinCoreRef: z.string().min(1).optional(),
    /** Optional bibliographic reference key (`references/<key>`). */
    referenceKey: ReferenceKeySchema.optional(),
    /** Reuse licence status. */
    licenceStatus: z.enum(["open", "stated", "restricted", "unknown"]),
    /** Licence identifier (e.g. `CC-BY-4.0`, `CC0-1.0`) or note explaining what was checked. */
    licenceNote: z.string().min(1).optional(),
  })
  .strict();
export type ObservatoryProvenance = z.infer<typeof ObservatoryProvenanceSchema>;

export const ObservatoryRecordSchema = z
  .object({
    /** Mechanical slug addressable as `{{ <instance>.library.<entry>.<slug> }}`. */
    slug: ObservatorySlugSchema,
    /** Exact upstream indicator code or quantity name. */
    indicatorName: z.string().min(1),
    /** Exact published value as a string (never float64). */
    value: z.string().min(1),
    /** Unit string (`MeV`, `per 100,000`, `%`, `dimensionless`, or `null` when unitless). */
    unit: z.string().min(1).nullable().optional(),
    /** Standard uncertainty as published, or `null` when `exact: true` or unreported. */
    uncertainty: z.string().min(1).nullable().optional(),
    /** Optional confidence/credible interval `[lower, upper]` as exact strings (common in health/survey observatories). */
    interval: z
      .object({
        lower: z.string().min(1),
        upper: z.string().min(1),
        level: z.string().min(1).optional(),
      })
      .strict()
      .optional(),
    /** True only when defined exact by convention/standard (requires `uncertainty: null`). */
    exact: z.boolean().optional(),
    /** Optional observation dimensions (country ISO3, sex, ageGroup, stratum, isotope, etc.). */
    dimensions: z.record(z.string(), z.string()).optional(),
    /** Observation period (`2023`, `2020-2024`, etc.). */
    period: z.string().min(1).optional(),
  })
  .strict()
  .superRefine((rec, ctx) => {
    if (rec.exact === true && rec.uncertainty !== null && rec.uncertainty !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["uncertainty"],
        message: "An exact observatory constant must carry `uncertainty: null` (or omit it), never a numeric uncertainty.",
      });
    }
  });
export type ObservatoryRecord = z.infer<typeof ObservatoryRecordSchema>;

export const ObservatoryDatasetSchema = z
  .object({
    $schema: z.literal(OBSERVATORY_DATASET_SCHEMA_TAG),
    /** Entry id matching `library/<id>/`. */
    id: ObservatorySlugSchema,
    /** Associated KG node kind (`observatory-datasets`). */
    nodeKind: z.literal("observatory-datasets").default("observatory-datasets"),
    /** Content source node this dataset sits on (`library/<id>`). */
    sourceNodeId: z.string().min(1).optional(),
    observatory: ObservatoryAuthoritySchema,
    provenance: ObservatoryProvenanceSchema,
    records: z.array(ObservatoryRecordSchema).min(1),
  })
  .strict()
  .superRefine((ds, ctx) => {
    const seen = new Set<string>();
    ds.records.forEach((r, idx) => {
      if (seen.has(r.slug)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["records", idx, "slug"],
          message: `Duplicate observatory record slug "${r.slug}" in dataset "${ds.id}"`,
        });
      }
      seen.add(r.slug);
    });
  });
export type ObservatoryDataset = z.infer<typeof ObservatoryDatasetSchema>;

export const ObservatoryDatasetKind = nodeKind(
  "folio-observatory-dataset",
  [],
  ObservatoryDatasetSchema.shape,
);

/** Mechanical slugifier from an upstream quantity/indicator label + optional dimension suffix. */
export function observatorySlugFor(indicatorName: string, dimensions?: Record<string, string>): string {
  const parts = [indicatorName];
  if (dimensions) {
    for (const k of Object.keys(dimensions).sort()) {
      parts.push(`${k}-${dimensions[k]}`);
    }
  }
  return parts
    .join("-")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Resolve a canonical Liquid dataset reference (`<slug>` or `<slug>.uncertainty` / `.unit` / `.edition`). */
export function resolveObservatoryValue(
  dataset: ObservatoryDataset,
  slug: string,
  field: "value" | "uncertainty" | "unit" | "edition" = "value",
): string | null | undefined {
  if (field === "edition") return dataset.provenance.edition;
  const rec = dataset.records.find((r) => r.slug === slug);
  if (!rec) return undefined;
  if (field === "value") return rec.value;
  if (field === "uncertainty") return rec.uncertainty ?? null;
  return rec.unit ?? null;
}
