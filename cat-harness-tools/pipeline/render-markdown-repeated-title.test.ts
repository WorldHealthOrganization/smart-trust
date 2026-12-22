/**
 * One title, once. Owner, 2026-11-29, of the qou block "Accuracy dashboard"
 * under the section "Accuracy dashboard": "repeated text". A titled prose
 * block that opens its section under the same words prints no lead-in.
 */
import { describe, expect, test } from "bun:test";

import { renderSectionMarkdown, sameTitle, type LoadedBlockEntry } from "./render-markdown";
import type { Block, Section } from "../schemas/types.ts";

const prose = (label: string, title: string): LoadedBlockEntry => ({
  block: { kind: "prose", label, title } as unknown as Block,
  mdContent: "Body text.",
});

describe("sameTitle", () => {
  test("ignores case, spacing, emphasis and a closing full stop", () => {
    expect(sameTitle("Accuracy dashboard", "Accuracy dashboard")).toBe(true);
    expect(sameTitle("Accuracy  Dashboard.", "*accuracy dashboard*")).toBe(true);
    expect(sameTitle("Accuracy dashboard", "Accuracy")).toBe(false);
    expect(sameTitle("Accuracy dashboard", undefined)).toBe(false);
  });
});

describe("a section's first block under the same title", () => {
  const blocks = new Map([
    ["a", prose("prose:a", "Accuracy dashboard")],
    ["b", prose("prose:b", "Accuracy dashboard")],
  ]);
  test("prints the title once, as the heading", () => {
    const md = renderSectionMarkdown({ title: "Accuracy dashboard", blocks: ["a"] } as unknown as Section, blocks);
    expect(md).toContain("## Accuracy dashboard");
    expect(md).not.toContain("**Accuracy dashboard.**");
  });
  test("a later block keeps its lead-in: a heading is not directly above it", () => {
    const md = renderSectionMarkdown({ title: "Accuracy dashboard", blocks: ["a", "b"] } as unknown as Section, blocks);
    expect(md.split("**Accuracy dashboard.**").length - 1).toBe(1);
  });
  test("a different title keeps its lead-in", () => {
    const md = renderSectionMarkdown({ title: "Results", blocks: ["a"] } as unknown as Section, blocks);
    expect(md).toContain("**Accuracy dashboard.**");
  });
});
