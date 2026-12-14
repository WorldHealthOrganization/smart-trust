/**
 * Regression test for bean `folio-assistant-89wq`, which found four QA
 * checkers that were unconditional `n/a` stubs. All four are now resolved:
 *
 * - `detangler-no-xchapter-fwd` is implemented (qou-306p, 2026-12-07);
 * - `detangler-archimedean-wall` is retired (owner card 2026-12-07);
 * - the two `proof-*` stubs were retired in folio-assistant-sci (2026-11-21).
 *
 * This pins that the implemented one no longer answers with the stub
 * sentinel, and that the retired one stays retired rather than returning as
 * a stub. `qa-checkers-no-silent-stub.test.ts` guards any future stub.
 */
import { describe, expect, test } from "bun:test";
import * as extended from "../../pipeline/qa-checkers-extended";
import { QA_CRITERIA_REGISTRY } from "../../pipeline/qa-criteria-registry";

describe("the folio-assistant-89wq stubs stay resolved", () => {
  test("checkDetanglerNoXChapterFwd no longer returns the stub sentinel", () => {
    for (const p of [undefined, "some/path/to/block.ts"]) {
      const r = extended.checkDetanglerNoXChapterFwd(p);
      expect(r.result).toBe("n/a");
      expect(r.notes ?? "").not.toContain("not implemented");
    }
  });

  test("detangler-archimedean-wall is retired: no checker, no criterion", () => {
    expect("checkDetanglerArchimedeanWall" in extended).toBe(false);
    expect(Object.keys(extended.EXTENDED_AUTOMATED_CHECKERS)).not.toContain(
      "detangler-archimedean-wall",
    );
    expect(QA_CRITERIA_REGISTRY.some((c) => c.id === "detangler-archimedean-wall")).toBe(false);
  });
});
