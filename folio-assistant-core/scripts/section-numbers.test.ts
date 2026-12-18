import { describe, expect, test } from "bun:test";
import { chapterNumbers, numberHeadings } from "./section-numbers.ts";

describe("chapterNumbers", () => {
  test("front matter unnumbered, Parts restart the chapter count, annexes lettered", () => {
    const n = chapterNumbers([
      { label: "chap:intro", dir: "introduction" },
      { label: "chap:a", dir: "a", partTitle: "Foundations" },
      { label: "chap:b", dir: "b" },
      { label: "chap:c", dir: "c", partTitle: "Mechanics" },
      { label: "chap:x", dir: "appendix-x" },
      { label: "chap:y", dir: "notation" },
    ]);
    expect(n.get("chap:intro")).toBeUndefined();
    expect([n.get("chap:a"), n.get("chap:b"), n.get("chap:c")]).toEqual(["I.1", "I.2", "II.1"]);
    expect([n.get("chap:x"), n.get("chap:y")]).toEqual(["A", "B"]);
  });
  test("no Parts: chapters 1, 2, …", () => {
    const n = chapterNumbers([{ label: "a", dir: "a" }, { label: "b", dir: "b" }]);
    expect([n.get("a"), n.get("b")]).toEqual(["1", "2"]);
  });
});

describe("numberHeadings", () => {
  const md = [
    '<a id="chap:intro"></a>', "## Introduction", '<a id="s0"></a>', "### Overview", "",
    '<a id="chap:a"></a>', "## Quantum Universes", "", '<a id="s1"></a>', "### Introduction", "#### Detail",
    '<div class="fa-block fa-block-proposition" markdown="1">', "", '<a id="prop:p"></a>',
    '<span class="fa-block-kind">Proposition</span> **P.** text', "</div>",
    '<div class="fa-block fa-block-proof" markdown="1">', '<span class="fa-block-kind">Proof</span> ok', "</div>",
    "### Second", "```", "### not a heading", "```",
    '<div class="fa-block fa-block-definition" markdown="1">', '<span class="fa-block-kind">Definition</span> d', "</div>",
  ].join("\n");
  const out = numberHeadings(md, new Map([["chap:a", "I.1"]]));
  test("front matter stays unnumbered", () => {
    expect(out).toContain("## Introduction\n");
    expect(out).toContain("### Overview");
  });
  test("chapter, sections and subsections numbered", () => {
    expect(out).toContain('## <span class="fa-num">I.1</span> Quantum Universes');
    expect(out).toContain('### <span class="fa-num">I.1.1</span> Introduction');
    expect(out).toContain('#### <span class="fa-num">I.1.1.1</span> Detail');
    expect(out).toContain('### <span class="fa-num">I.1.2</span> Second');
    expect(out).toContain("### not a heading");
  });
  test("numbered blocks share one counter per chapter; proofs take none", () => {
    expect(out).toContain('<span class="fa-block-kind">Proposition I.1.1</span>');
    expect(out).toContain('<span class="fa-block-kind">Proof</span>');
    expect(out).toContain('<span class="fa-block-kind">Definition I.1.2</span>');
  });
});
