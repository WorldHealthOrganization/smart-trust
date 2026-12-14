import { describe, expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import {
  checkBoldDensity,
  checkInBlockHeading,
  checkProofTitle,
  checkReaderOrientation,
  checkStatementExposition,
  checkTitleRawTex,
} from "./qa-checkers-voice.ts";

const dir = mkdtempSync(join(tmpdir(), "reader-qa-"));
let n = 0;
const file = (ext: string, body: string) => {
  const p = join(dir, `b${n++}.${ext}`);
  writeFileSync(p, body);
  return p;
};

// Each case is a sentence the owner reported from the rendered qou paper, 2026-11-29.
describe("reader orientation", () => {
  test("agentic phrasing fails", () => {
    expect(checkReaderOrientation(file("md", "A distinction the three senses above leave implicit, and which is load-bearing.\n")).result).toBe("fail");
    expect(checkReaderOrientation(file("md", "What has been checked is the input such a factorisation would rest on.\n")).result).toBe("fail");
    expect(checkReaderOrientation(file("md", "That descent is what licenses reading $\\mathrm{tr}_M(\\beta)$ as a link invariant.\n")).result).toBe("fail");
  });
  test("mathematics passes", () => {
    expect(checkReaderOrientation(file("md", "The hypothesis is discharged by Lemma 2. The trace descends to a link invariant.\n")).result).toBe("pass");
    expect(checkReaderOrientation(file("md", "```\nload-bearing\n```\n")).result).toBe("pass");
  });

  test("bold sentence and bold density", () => {
    expect(checkBoldDensity(file("md", "**Consequently, for W not in the image, the trace is a number.** Such a W…\n")).result).toBe("fail");
    expect(checkBoldDensity(file("md", "On **all** of $H$, on **any** element, the **interpretation**.\n")).result).toBe("fail");
    expect(checkBoldDensity(file("md", "1. **Markov trace:** the functional.\n")).result).toBe("warn");
    expect(checkBoldDensity(file("md", "Plain text with $a^{**}$ and `**x**`.\n")).result).toBe("pass");
  });

  test("heading inside a block", () => {
    expect(checkInBlockHeading(file("md", "Text.\n\n## The trace does not require a closure\n\nMore.\n")).result).toBe("fail");
    expect(checkInBlockHeading(file("md", "```\n## not a heading\n```\n")).result).toBe("pass");
  });

  test("exposition in a result statement", () => {
    const ts = file("ts", 'export default proposition({ label: "prop:x", title: "Channel collapse at the symmetric point" });\n');
    const md = file("md", "At the symmetric point $q = 1$, the three channels degenerate. The reason is a purely algebraic identity in any field.\n\n*Let $R$ be a field with $2 \\neq 0$. Then $s^{-1} = s$.*\n");
    expect(checkStatementExposition(md, ts).result).toBe("fail");
    const clean = file("md", "*Let $R$ be a field with $2 \\neq 0$. Then $s^{-1} = s$.*\n");
    expect(checkStatementExposition(clean, ts).result).toBe("pass");
    const hyp = file("md", "Let $R$ be a field.\n\n*Then $s^{-1} = s$.*\n");
    expect(checkStatementExposition(hyp, ts).result).toBe("pass");
    const remark = file("ts", 'export default remark({ label: "rem:x", title: "Why" });\n');
    expect(checkStatementExposition(md, remark).result).toBe("pass");
  });

  test("proof title and raw TeX title", () => {
    expect(checkProofTitle(file("ts", 'export default proof({ label: "pf:x", title: "Proof of Channel collapse" });\n')).result).toBe("fail");
    expect(checkProofTitle(file("ts", 'export default proof({ label: "pf:x" });\n')).result).toBe("pass");
    expect(checkTitleRawTex(file("ts", 'export default theorem({ title: "Per-block \\\\chi closed forms" });\n')).result).toBe("fail");
    expect(checkTitleRawTex(file("ts", 'export default theorem({ title: "Per-block $\\\\chi$ closed forms, G\\u00f6del" });\n')).result).toBe("pass");
  });
});

describe("term linking", () => {
  test("a defined term used unlinked fails; linked passes; abbreviations are skipped", async () => {
    const { checkTermLinking } = await import("./qa-checkers-voice.ts");
    const { mkdirSync } = await import("fs");
    const root = mkdtempSync(join(tmpdir(), "term-qa-"));
    writeFileSync(join(root, "index.config.json"), "{}");
    const ch = join(root, "paper", "ch");
    mkdirSync(ch, { recursive: true });
    writeFileSync(join(ch, "def.md"), "A :defterm[transfer matrix]{#transfer-matrix} is … A :defterm[particle]{#q-harmonic-form} is …\n");
    writeFileSync(join(ch, "def.ts"), 'export default definition({ lean: { ref: "X" } });\n');
    writeFileSync(join(ch, "use.md"), "The transfer matrix acts on each particle.\n");
    writeFileSync(join(ch, "ok.md"), "The :refterm[transfer matrix]{#transfer-matrix} acts.\n");
    const bad = checkTermLinking(join(ch, "use.md"));
    expect(bad.result).toBe("fail");
    expect(bad.hits.map((h) => h.text).join()).not.toContain("particle");
    expect(checkTermLinking(join(ch, "ok.md")).result).toBe("pass");
  });
});
