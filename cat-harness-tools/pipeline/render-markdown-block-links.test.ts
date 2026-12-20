import { describe, expect, test } from "bun:test";
import { blockFileLinks, linkBlockFiles } from "./render-markdown";

describe("links to sibling block files", () => {
  const byPath = new Map([
    ["/doc/ch1/port-cap.md", "conj:port-cap"],
    ["/doc/ch2/bar.md", "def:bar"],
  ]);

  test("a link to a block's .md opens its anchor, wherever the block is", () => {
    const md = "See [the cap](port-cap.md) and [bar](../ch2/bar.md#x).";
    const links = blockFileLinks(md, "/doc/ch1", byPath);
    expect(linkBlockFiles(md, links)).toBe("See [the cap](#conj:port-cap) and [bar](#def:bar).");
  });

  test("files that are no block, URLs, images and code are left as written", () => {
    const md = [
      "[notes](README.md) [web](https://x.org/port-cap.md) ![pic](port-cap.md)",
      "```",
      "[code](port-cap.md)",
      "```",
      "[cap](port-cap.md)",
    ].join("\n");
    const links = blockFileLinks(md, "/doc/ch1", byPath);
    expect(linkBlockFiles(md, links)).toBe(md.replace(/\[cap\]\(port-cap\.md\)$/, "[cap](#conj:port-cap)"));
  });

  test("no links, no change", () => {
    expect(linkBlockFiles("plain [x](port-cap.md)", undefined)).toBe("plain [x](port-cap.md)");
  });
});
