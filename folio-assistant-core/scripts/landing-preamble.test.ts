import { describe, expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { landingPreamble } from "./build-document-site.ts";

describe("landingPreamble", () => {
  test("no INDEX.md: empty preamble, landing unchanged", async () => {
    const dir = mkdtempSync(join(tmpdir(), "preamble-"));
    expect(await landingPreamble(dir)).toBe("");
  });
  test("INDEX.md is rendered above the document list, links kept", async () => {
    const dir = mkdtempSync(join(tmpdir(), "preamble-"));
    writeFileSync(join(dir, "INDEX.md"), "Work plan: [beans](https://github.com/o/r/tree/cat/beans)\n\n| a | b |\n|---|---|\n| 1 | 2 |\n");
    const html = await landingPreamble(dir);
    expect(html).toContain('class="fa-landing-preamble"');
    expect(html).toContain('href="https://github.com/o/r/tree/cat/beans"');
    expect(html).toContain("<table>");
  });
  test("an empty INDEX.md gives no preamble", async () => {
    const dir = mkdtempSync(join(tmpdir(), "preamble-"));
    writeFileSync(join(dir, "INDEX.md"), "\n");
    expect(await landingPreamble(dir)).toBe("");
  });
});
