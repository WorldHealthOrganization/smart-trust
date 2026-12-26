/**
 * A layer's authored page split by the first letter of the label (owner,
 * 2026-12-14, card "Split by first letter"; folio-assistant-core#978).
 */
import { describe, expect, test } from "bun:test";

import {
  AUTHORED_LETTER_PARTS,
  AUTHORED_SPLIT_AT,
  entryPageOf,
  isSplitLayer,
  pageKeysOf,
  permalinkOf,
  planAuthoredSplits,
  renderAuthoredPage,
  renderTermPage,
  type GlossarySource,
} from "./glossary-page.ts";

const ns = "https://example.org/big/v0/ns#";
function layer(instance: string, n: number): GlossarySource {
  const letters = "abcdefghijklmnopqrstuvwxyz";
  return {
    instance,
    ns,
    file: `glossary/${instance}.glossary.json`,
    declaredBy: instance,
    glossary: {
      $schema: "folio-glossary/v1",
      id: instance,
      title: `${instance} terms`,
      terms: Array.from({ length: n }, (_, i) => ({
        id: `t${i}`,
        prefLabel: `${letters[i % 26]!.toUpperCase()}erm ${i}`,
        status: "authored",
        definition: `Term ${i}, which uses \`t${(i + 1) % n}\`.`,
        requires: [`t${(i + 1) % n}`],
      })),
    } as GlossarySource["glossary"],
  };
}

describe("a layer page split by first letter", () => {
  const big = layer("big", AUTHORED_SPLIT_AT + 1);
  const small = layer("small", AUTHORED_SPLIT_AT);
  planAuthoredSplits([big, small]);
  const c = { glossaries: [big, small], declaring: [], ledgers: [], external: [], findings: { invalid: [] } } as never;

  test("splitsOnlyPastTheThreshold", () => {
    expect(isSplitLayer(c, "big")).toBe(true);
    expect(isSplitLayer(c, "small")).toBe(false);
    const keys = pageKeysOf(c);
    expect(keys).toContain("@big/a-c");
    expect(keys.filter((k) => k.startsWith("@big/"))).toHaveLength(AUTHORED_LETTER_PARTS.length);
    expect(keys.some((k) => k.startsWith("@small/"))).toBe(false);
  });

  test("landingLinksPartsAndHoldsNoTerm", () => {
    const landing = renderAuthoredPage(c, "@big");
    expect(landing).toContain("has_children: true");
    expect(landing).toContain(`{{ '${permalinkOf("@big/a-c")}' | relative_url }}`);
    expect(landing).not.toContain('<dt id="big--big--');
  });

  test("eachPartHoldsItsRange", () => {
    const ac = renderAuthoredPage(c, "@big/a-c");
    expect(ac).toContain(`permalink: /`);
    expect(ac).toContain('<dt id="big--big--t0"');
    expect(ac).not.toContain('<dt id="big--big--t3"');
    expect(ac).toContain('parent: "Glossary: big"');
    const d = renderAuthoredPage(c, "@big/d-e");
    expect(d).toContain('<dt id="big--big--t3"');
  });

  test("linksAcrossPartsNameThePage", () => {
    const t0 = big.glossary.terms[0]!;
    expect(entryPageOf(big, "Aerm 0")).toBe("@big/a-c");
    const ac = renderAuthoredPage(c, "@big/a-c");
    // t0 uses t1, "Berm 1", on the same part; t2 ("Cerm 2") uses t3 ("Derm 3") on the next.
    expect(ac).toContain(`{{ '${permalinkOf("@big/d-e")}' | relative_url }}#big--big--t3`);
    expect(renderTermPage(c, big, t0)).toContain(`${permalinkOf("@big/a-c")}#big--big--t0`);
    expect(entryPageOf(small, "Aerm 0")).toBe("@small");
  });
});
