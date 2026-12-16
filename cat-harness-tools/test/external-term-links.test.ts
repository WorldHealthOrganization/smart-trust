/**
 * `externalGraphs` (owner, qou thread 2026-12-03): a glossary term linked into
 * an external knowledge graph the layer declares does not raise
 * `defterm-forward-ref`.
 */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, mkdirSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import type { Block } from "../schemas/types.ts";
import { validateDefterms } from "../pipeline/validate-defterm";
import { externallyLinkedTerms } from "../pipeline/external-term-links";

function layer(externalGraphs: unknown): string {
  const root = mkdtempSync(join(tmpdir(), "ext-terms-"));
  writeFileSync(join(root, "paper.json"), JSON.stringify({ name: "paper", directories: [], externalGraphs }));
  mkdirSync(join(root, "folio", "ch1"), { recursive: true });
  writeFileSync(
    join(root, "links.json"),
    JSON.stringify({
      links: {
        "hecke-algebra": { source: "fork", decl: "HeckeAlgebra" },
        group: { source: "mathlib", decl: "Group" },
        knot: { source: "mathlib", decl: null },
        braid: { source: "elsewhere", decl: "Braid" },
      },
    }),
  );
  return root;
}

const graph = (sources: string[]) => [
  { name: "litlfred-mathlib4", repository: "https://github.com/litlfred/mathlib4", termLinks: [{ path: "links.json", sources }] },
];

describe("externallyLinkedTerms", () => {
  test("collects linked terms of the declared sources only", () => {
    const root = layer(graph(["fork", "mathlib"]));
    expect([...externallyLinkedTerms(join(root, "folio", "ch1"))].sort()).toEqual(["group", "hecke-algebra"]);
  });

  test("nothing declared, nothing exempt", () => {
    const root = layer(undefined);
    expect(externallyLinkedTerms(join(root, "folio", "ch1")).size).toBe(0);
  });

  test("an exempt term does not warn; another still does", () => {
    const blk = (defines: string[]) => ({ kind: "remark", label: "rem:x", defines }) as unknown as Block;
    const m = new Map<string, { block: Block; md: string | undefined; dir?: string }>([
      ["intro", { block: blk([]), md: "Every group acts. The photon too.", dir: "ch1" }],
      ["g-group", { block: blk(["group"]), md: "A :defterm[group] is a set.", dir: "notation" }],
      ["g-photon", { block: blk(["photon"]), md: "A :defterm[photon] is a word.", dir: "notation" }],
    ]);
    const got = validateDefterms(m, { readingOrder: true, forwardRefExemptTerms: new Set(["group"]) })
      .filter((i) => i.message.startsWith("defterm-forward-ref"));
    expect(got).toHaveLength(1);
    expect(got[0].message).toContain("photon");
  });
});
