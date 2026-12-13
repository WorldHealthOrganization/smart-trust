/**
 * Multi-kind KG overlays on a single content source node, and KG-kind-bound
 * references.
 *
 * @module folio-assistant-core/schemas/source-node-overlays
 * @graphNode schema
 *
 * A held source in `library/<slug>/` has ONE bibliographic / Qualified Dublin
 * Core identity (`dublin-core.jsonld` + `references/<slug>.json`). Additional
 * extracted Knowledge Graph layers — empirical measurements from a paper,
 * general series/constants from a trusted data observatory, normative
 * statements, candidate glossary terms, or extracted reference lists — are
 * OVERLAID onto that same content source node rather than minting competing
 * source directories. Every reference targeting the source or any overlay
 * explicitly declares the KG `nodeKind` it resolves against.
 *
 * @conformsTo dcmi-terms
 */
import { z } from "zod";
import { nodeKind } from "@litlfred/cat-harness-tools/schemas/kg/node-kind.ts";
import { ReferenceKeySchema } from "./reference.ts";

export const SOURCE_NODE_OVERLAYS_SCHEMA_TAG = "folio-source-overlays/v1" as const;

/**
 * A reference explicitly associated to its target KG node kind.
 */
export const KindBoundReferenceSchema = z
  .object({
    /** Target identifier: citation key, source slug, or repo-relative IRI. */
    target: z.string().min(1),
    /** Declared KG node kind (`references`, `library`, `observatory-datasets`, `empirical-results`, `extracted-statements`, `glossary`, `catalogue`, `computation-witness`, …). */
    nodeKind: z.string().min(1),
    /** Optional declared layer/instance owning the target graph; absent means local instance. */
    instance: z.string().min(1).optional(),
    /** Optional schema family tag of the target node (e.g. `folio-empirical-results/v1`). */
    family: z.string().min(1).optional(),
    /** Optional sub-node slug or locator within the target KG node (e.g. `electron-mass`, `table-3-row-2`). */
    locator: z.string().min(1).optional(),
  })
  .strict();
export type KindBoundReference = z.infer<typeof KindBoundReferenceSchema>;

/**
 * One extracted KG layer overlaid onto a content source node (`library/<slug>/`).
 */
export const SourceNodeOverlayEntrySchema = z
  .object({
    /** KG typology / node kind contributed by this overlay (e.g. `empirical-results`, `observatory-datasets`, `extracted-statements`, `glossary`, `references`). */
    nodeKind: z.string().min(1),
    /** Schema tag of the extracted KG file (e.g. `folio-empirical-results/v1`). */
    family: z.string().min(1),
    /** Path of the extracted KG artifact relative to the source node directory (`library/<slug>/`). */
    artifactPath: z.string().min(1).refine((p) => !p.startsWith("/") && !p.includes(".."), {
      message: "artifactPath must be relative to the content source node directory without '..'",
    }),
    /** SHA-256 hex digest of the extracted KG artifact when materialized. */
    sha256: z.string().regex(/^[0-9a-f]{64}$/).optional(),
    /** Number of extracted records/items in this overlay. */
    recordCount: z.number().int().nonnegative().optional(),
    /** Tool or skill that produced this extracted KG overlay. */
    extractedBy: z.string().min(1).optional(),
    /** ISO-8601 date or timestamp of extraction. */
    extractedAt: z.string().min(1).optional(),
  })
  .strict();
export type SourceNodeOverlayEntry = z.infer<typeof SourceNodeOverlayEntrySchema>;

/**
 * Overlay manifest sitting on a content source node (`library/<slug>/overlays.json`),
 * keeping `dublin-core.jsonld` and `folio-reference/v1` as the single
 * bibliographic spine while layering multiple extracted KG node kinds onto the
 * same source node.
 */
export const SourceNodeOverlayManifestSchema = z
  .object({
    $schema: z.literal(SOURCE_NODE_OVERLAYS_SCHEMA_TAG),
    /** Canonical source node identifier, e.g. `library/<slug>`. */
    sourceNodeId: z.string().min(1),
    /** Primary KG node kind of the base content source node (`library` or `catalogue`). */
    baseNodeKind: z.enum(["library", "catalogue"]).default("library"),
    /** Relative path to the Qualified Dublin Core record of truth, when present. */
    dublinCoreRef: z.string().min(1).optional(),
    /** Bibliographic citation key in `references/<key>`, when bound. */
    referenceKey: ReferenceKeySchema.optional(),
    /** Overlaid KG node kinds attached to this same content source node. */
    overlays: z.array(SourceNodeOverlayEntrySchema).min(1),
  })
  .strict()
  .superRefine((val, ctx) => {
    const seen = new Set<string>();
    val.overlays.forEach((o, idx) => {
      const key = `${o.nodeKind}::${o.artifactPath}`;
      if (seen.has(key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["overlays", idx, "artifactPath"],
          message: `Duplicate overlay (${o.nodeKind} at ${o.artifactPath}) on ${val.sourceNodeId}`,
        });
      }
      seen.add(key);
    });
  });
export type SourceNodeOverlayManifest = z.infer<typeof SourceNodeOverlayManifestSchema>;

export const SourceNodeOverlaysKind = nodeKind(
  "folio-source-overlays",
  [],
  SourceNodeOverlayManifestSchema.shape,
);

/** All distinct KG node kinds carried by a content source node (base + overlays). */
export function allNodeKindsOnSource(manifest: SourceNodeOverlayManifest): string[] {
  const out = new Set<string>([manifest.baseNodeKind]);
  if (manifest.referenceKey) out.add("references");
  for (const o of manifest.overlays) out.add(o.nodeKind);
  return [...out];
}

/** Project a content source node's overlays as JSON-LD provenance/part edges. */
export function overlaysToJsonLd(manifest: SourceNodeOverlayManifest): Record<string, unknown> {
  return {
    "@context": {
      dcterms: "http://purl.org/dc/terms/",
      prov: "http://www.w3.org/ns/prov#",
      folio: "https://litlfred.github.io/folio/ns/",
    },
    "@id": manifest.sourceNodeId,
    "@type": ["folio:ContentSourceNode", `folio:NodeKind:${manifest.baseNodeKind}`],
    ...(manifest.dublinCoreRef
      ? { "dcterms:conformsTo": `${manifest.sourceNodeId}/${manifest.dublinCoreRef}` }
      : {}),
    ...(manifest.referenceKey ? { "dcterms:bibliographicCitation": `references/${manifest.referenceKey}` } : {}),
    "folio:overlaidNodeKinds": allNodeKindsOnSource(manifest),
    "dcterms:hasPart": manifest.overlays.map((o) => ({
      "@id": `${manifest.sourceNodeId}/${o.artifactPath}`,
      "@type": [`folio:ExtractedKgOverlay`, `folio:NodeKind:${o.nodeKind}`],
      "folio:nodeKind": o.nodeKind,
      "folio:schemaFamily": o.family,
      "prov:wasDerivedFrom": { "@id": manifest.sourceNodeId },
      ...(o.recordCount !== undefined ? { "folio:recordCount": o.recordCount } : {}),
    })),
  };
}
