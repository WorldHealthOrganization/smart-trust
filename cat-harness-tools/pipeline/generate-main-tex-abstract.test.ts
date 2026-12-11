import { describe, expect, test } from "bun:test";
import { abstractToLatex } from "./generate-main-tex.js";

describe("abstractToLatex", () => {
  test("a Markdown link becomes \\href", () => {
    expect(abstractToLatex("This is a [work in progress](https://example.org/beans/).\n\nMore."))
      .toBe("This is a \\href{https://example.org/beans/}{work in progress}.\n\nMore.");
  });
  test("# and % in the URL are escaped", () => {
    expect(abstractToLatex("[a](https://x.org/p%20q#s)")).toBe("\\href{https://x.org/p\\%20q\\#s}{a}");
  });
  test("mathematics and plain LaTeX are left as written", () => {
    const t = "Part~I, $[a](b)$ and $$[x](y)$$, Frobenius--Hopf.";
    expect(abstractToLatex(t)).toBe(t);
  });
});
