import { describe, expect, test } from "bun:test";
import { chunkFindings, WARN_AT } from "./check-chunk-capacity.ts";

const list = (n: number, indent = "") => Array.from({ length: n }, (_, i) => `${indent}- item ${i + 1}`).join("\n");

describe("chunkFindings", () => {
  test("a list at the warning line passes, one over is a finding", () => {
    expect(chunkFindings(list(WARN_AT), "a.md")).toEqual([]);
    const f = chunkFindings(list(WARN_AT + 1), "a.md");
    expect(f).toHaveLength(1);
    expect(f[0].kind).toBe("list");
    expect(f[0].count).toBe(WARN_AT + 1);
  });

  test("nested items are counted per level, not together", () => {
    const text = ["- a", list(5, "  "), "- b", list(5, "  "), "- c"].join("\n");
    expect(chunkFindings(text, "a.md")).toEqual([]);
  });

  test("an exemption with a reason skips the next list", () => {
    const text = `<!-- chunk-capacity: exempt — index, scanned -->\n${list(12)}`;
    expect(chunkFindings(text, "a.md")).toEqual([]);
  });

  test("an exemption with no reason is itself a finding", () => {
    const f = chunkFindings(`<!-- chunk-capacity: exempt -->\n${list(12)}`, "a.md");
    expect(f.map((x) => x.kind)).toEqual(["exemption"]);
  });

  test("sibling headings are counted under their parent", () => {
    const many = Array.from({ length: 9 }, (_, i) => `## H${i}\ntext`).join("\n\n");
    const f = chunkFindings(`# Top\n\n${many}`, "a.md");
    expect(f).toHaveLength(1);
    expect(f[0].kind).toBe("headings");
    const split = `# A\n\n${Array.from({ length: 5 }, (_, i) => `## a${i}`).join("\n")}\n# B\n\n${Array.from({ length: 5 }, (_, i) => `## b${i}`).join("\n")}`;
    expect(chunkFindings(split, "a.md")).toEqual([]);
  });

  test("fenced code and front matter are not counted", () => {
    const text = `---\nname: x\n${list(10)}\n---\n\`\`\`\n${list(10)}\n\`\`\``;
    expect(chunkFindings(text, "a.md")).toEqual([]);
  });

  test("a paragraph between two short lists ends the first", () => {
    const text = `${list(5)}\n\nA paragraph.\n\n${list(5)}`;
    expect(chunkFindings(text, "a.md")).toEqual([]);
  });
});
