import { describe, expect, test } from "bun:test";

import { isLeanVerified, leanIndex, proofQualifiers, qualifyProofHeading } from "./proof-qualifier.ts";
import { renderBlock } from "./render-latex.ts";
import { renderSectionMarkdown } from "./render-markdown.ts";
import type { Block, Section } from "../schemas/types.ts";

const thmOk = { kind: "theorem", label: "thm:ok", lean: { ref: "qou:QOU.ok", validation: "leanok" } };
const thmStub = { kind: "theorem", label: "thm:stub", lean: { ref: "qou:QOU.stub", validation: "stub" } };
const blocks = new Map<string, { block: unknown; mdContent: string }>([
  ["ok", { block: thmOk, mdContent: "A statement." }],
  ["stub", { block: thmStub, mdContent: "Another statement." }],
  ["ok-proof", { block: { kind: "proof", label: "prf:ok", of: "thm:ok" }, mdContent: "The argument." }],
  ["stub-proof", { block: { kind: "proof", label: "prf:stub", of: "thm:stub", sketch: true }, mdContent: "By induction." }],
]);

describe("proofQualifier", () => {
  test("Lean verified means built sorry-free", () => {
    expect(isLeanVerified({ validation: "leanok" })).toBe(true);
    expect(isLeanVerified({ sorryFree: true })).toBe(true);
    for (const validation of ["validated", "axioms_only", "stub", "not_checked"]) expect(isLeanVerified({ validation })).toBe(false);
    expect(isLeanVerified(undefined)).toBe(false);
  });

  test("a proof is qualified by its sketch flag and by its own or its result's Lean", () => {
    const leanOf = leanIndex(blocks);
    expect(leanIndex(blocks)).toBe(leanOf);
    expect(proofQualifiers({ kind: "proof", of: "thm:ok" }, leanOf)).toEqual(["Lean verified"]);
    expect(proofQualifiers({ kind: "proof", of: "thm:stub", sketch: true }, leanOf)).toEqual(["sketch"]);
    expect(proofQualifiers({ kind: "proof", sketch: true, lean: { validation: "leanok" } })).toEqual(["sketch", "Lean verified"]);
    expect(proofQualifiers({ kind: "proof", of: "thm:ok" })).toEqual([]);
    expect(proofQualifiers({ kind: "remark", sketch: true })).toEqual([]);
    expect(qualifyProofHeading("Proof", { kind: "proof", sketch: true, lean: { sorryFree: true } })).toBe("Proof (sketch; Lean verified)");
    expect(qualifyProofHeading("Proof", { kind: "proof" })).toBe("Proof");
  });

  test("the Markdown and LaTeX renders print the qualified heading", () => {
    const section = { label: "sec:s", title: "S", blocks: ["ok", "ok-proof", "stub", "stub-proof"] } as unknown as Section;
    const md = renderSectionMarkdown(section, blocks as never);
    expect(md).toContain(`<span class="fa-block-kind">Proof (Lean verified)</span>`);
    expect(md).toContain(`<span class="fa-block-kind">Proof (sketch)</span>`);
    const sketch = renderBlock({ kind: "proof", label: "prf:s", sketch: true, title: "By induction" } as unknown as Block, "Induct.");
    expect(sketch).toContain("\\begin{proof}[{Proof (sketch): By induction}]");
    const plain = renderBlock({ kind: "proof", label: "prf:p" } as unknown as Block, "Done.");
    expect(plain).toContain("\\begin{proof}\n");
    const verified = renderBlock({ kind: "proof", label: "prf:v", of: "thm:ok" } as unknown as Block, "Done.", undefined, undefined, undefined, undefined, leanIndex(blocks));
    expect(verified).toContain("\\begin{proof}[{Proof (Lean verified)}]");
  });
});
