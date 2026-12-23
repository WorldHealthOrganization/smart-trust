/**
 * What a proof's heading says about the proof: "Proof (sketch)" when its
 * Markdown is only a sketch, "Proof (Lean verified)" when the result has a
 * full Lean formalization, both when both hold.
 *
 * Owner, litlfred/qou, 2026-12-18: "for the KG node for a theorem/proof/lean,
 * we should really add a fourth markdown component 'proof sketch' which
 * indicates: not intended to be full human narrative proof … write
 * Proof(sketch). if a proof full lean formalization, then write Proof (lean
 * verified)".
 *
 * A proof is Lean verified when its own `lean`, or the `lean` of the result it
 * proves (`of`), is built sorry-free: `validation: "leanok"` or
 * `sorryFree: true`. `validated` (built, sorry not ruled out), `axioms_only`,
 * `stub` and `not_checked` are not. The schema field `sketch` is the science
 * layer's (`ProofBlock.sketch`); this module only reads it, so a layer that
 * has no proofs pays nothing.
 *
 * @module cat-harness-tools/pipeline/proof-qualifier
 */

/** The part of a Lean reference this module reads. */
export interface LeanStatus {
  validation?: string;
  sorryFree?: boolean;
}

/** Built sorry-free: the formalization is complete. */
export function isLeanVerified(lean: LeanStatus | undefined): boolean {
  return !!lean && (lean.validation === "leanok" || lean.sorryFree === true);
}

/** Looks up the Lean reference of a block by its label. */
export type LeanOf = (label: string) => LeanStatus | undefined;

const indexes = new WeakMap<object, LeanOf>();

/**
 * A label → Lean lookup over a renderer's loaded blocks (keyed by root name),
 * built once per map. What lets a proof see its result's Lean.
 */
export function leanIndex(blocks: ReadonlyMap<string, { block: unknown }>): LeanOf {
  const hit = indexes.get(blocks);
  if (hit) return hit;
  const byLabel = new Map<string, LeanStatus>();
  for (const { block } of blocks.values()) {
    const b = block as { label?: unknown; lean?: unknown } | undefined;
    if (b && typeof b.label === "string" && b.lean && typeof b.lean === "object") byLabel.set(b.label, b.lean as LeanStatus);
  }
  const of: LeanOf = (label) => byLabel.get(label);
  indexes.set(blocks, of);
  return of;
}

/** The qualifiers a proof's heading carries, in order: "sketch", "Lean verified". */
export function proofQualifiers(block: unknown, leanOf?: LeanOf): string[] {
  const b = block as { kind?: string; sketch?: unknown; of?: unknown; lean?: LeanStatus } | undefined;
  if (!b || b.kind !== "proof") return [];
  const out: string[] = [];
  if (b.sketch === true) out.push("sketch");
  const verified = isLeanVerified(b.lean) || (typeof b.of === "string" && isLeanVerified(leanOf?.(b.of)));
  if (verified) out.push("Lean verified");
  return out;
}

/** `Proof` → `Proof (sketch)`, `Proof (Lean verified)` or `Proof (sketch; Lean verified)`. */
export function qualifyProofHeading(heading: string, block: unknown, leanOf?: LeanOf): string {
  const q = proofQualifiers(block, leanOf);
  return q.length ? `${heading} (${q.join("; ")})` : heading;
}
