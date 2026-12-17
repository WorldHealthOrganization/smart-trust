/**
 * Two-level landing (owner, 2026-12-05): a document declaring
 * `meta.partOf` is listed inside its parent's row.
 */
import { describe, expect, test } from "bun:test";

import { nestDocuments, partsHtml } from "./build-document-site.js";
import { readmeMarkdown } from "./standard-pages.js";

const doc = (slug: string, title: string, partOf?: string) => ({ slug, title, page: `en/${slug}/index.html`, ...(partOf ? { partOf } : {}) });

describe("landing parts", () => {
  test("nestsPartsUnderParentByTitle", () => {
    const n = nestDocuments([doc("vol", "Volume"), doc("b", "Beta", "vol"), doc("a", "Alpha", "vol"), doc("other", "Other")]);
    expect(n.errors).toEqual([]);
    expect(n.top.map((d) => d.slug)).toEqual(["vol", "other"]);
    expect(n.parts.get("vol")!.map((d) => d.slug)).toEqual(["a", "b"]);
  });

  test("unknownOrNestedParentIsAnErrorAndStaysListed", () => {
    const n = nestDocuments([doc("vol", "Volume"), doc("g", "Group", "vol"), doc("x", "X", "nope"), doc("y", "Y", "g"), doc("z", "Z", "z")]);
    expect(n.top.map((d) => d.slug)).toEqual(["vol", "x", "y", "z"]);
    expect(n.errors).toHaveLength(3);
    expect(n.errors[0]).toContain('x: meta.partOf names "nope"');
    expect(n.errors[1]).toContain("parts nest one level");
  });

  test("partsHtmlFoldsWithLabel", () => {
    type D = { title: string; partsLabel?: string };
    const row = (p: D) => `<li>${p.title}</li>`;
    const a: D[] = [{ title: "A" }];
    expect(partsHtml<D>({ title: "V", partsLabel: "Library groups" }, a, row)).toBe(
      '<details class="fa-doc-parts"><summary>Library groups (1)</summary>\n<ul class="fa-doc-list">\n<li>A</li>\n</ul></details>',
    );
    expect(partsHtml<D>({ title: "V" }, a, row)).toContain("<summary>Parts (1)</summary>");
    expect(partsHtml<D>({ title: "V" }, [], row)).toBe("");
  });

  test("readmeListsPartsIndented", () => {
    const md = readmeMarkdown({ title: "T", documents: [{ title: "Volume", page: "en/vol/index.html", parts: [{ title: "Group", page: "en/g/index.html" }] }], also: [], standard: [], buildType: "full", siteUrl: "https://x.github.io/r" });
    expect(md).toContain("- [Volume](https://x.github.io/r/en/vol/)\n  - [Group](https://x.github.io/r/en/g/)");
  });
});
