/**
 * `staging-index` — the feature-builds list main's landing links.
 *
 * @module scripts/tests/staging-index.test
 */

import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  createStagingPreview,
  retireStagingPreview,
  serializeStagingPreview,
  type StagingDeployFacts,
} from "../../../schemas/sdlc/staging-preview.ts";
import { indexHtml, liveBuilds, writeIndex } from "../../staging-index.ts";

const facts = (slug: string, builtAt: string, pr?: number): StagingDeployFacts => ({
  slug,
  branch: `claude/${slug}`,
  commit: "a".repeat(40),
  ...(pr !== undefined ? { pr } : {}),
  builtAt,
});

function pages(): string {
  const dir = mkdtempSync(join(tmpdir(), "staging-index-"));
  const put = (slug: string, text: string) => {
    mkdirSync(join(dir, "branches", slug), { recursive: true });
    writeFileSync(join(dir, "branches", slug, "staging-preview.json"), text);
  };
  put("old", serializeStagingPreview(createStagingPreview(facts("old", "2026-12-01T00:00:00Z", 1))));
  put("new", serializeStagingPreview(createStagingPreview(facts("new", "2026-12-03T00:00:00Z", 2))));
  put("gone", serializeStagingPreview(retireStagingPreview(createStagingPreview(facts("gone", "2026-12-02T00:00:00Z")), "closed", "2026-12-03T00:00:00Z")));
  put("broken", "{");
  mkdirSync(join(dir, "branches", "_retired"), { recursive: true });
  return dir;
}

describe("staging-index", () => {
  test("liveNewestFirst: live previews are listed newest first; retired and unparseable ones are not", () => {
    const { builds, problems } = writeIndex(pages());
    expect(builds.map((b) => b.slug)).toEqual(["new", "old"]);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("branches/broken/staging-preview.json");
  });

  test("jsonldTyped: the index is JSON-LD and each node is a preview graph pointing at its record", () => {
    const dir = pages();
    writeIndex(dir);
    const doc = JSON.parse(readFileSync(join(dir, "branches", "index.jsonld"), "utf-8"));
    expect(doc["@graph"][0]["@id"]).toBe("./new/");
    expect(doc["@graph"][0]["@type"]).toContain("PreviewGraph");
    expect(doc["@graph"][0]["prov:wasDerivedFrom"]["@id"]).toBe("./new/staging-preview.json");
  });

  test("pageWithoutScript: the page lists the builds as HTML and loads the index on open", () => {
    const dir = pages();
    writeIndex(dir, { repoUrl: "https://github.com/o/r" });
    const html = readFileSync(join(dir, "branches", "index.html"), "utf-8");
    expect(html).toContain('<a href="new/">claude/new</a>');
    expect(html).toContain('href="https://github.com/o/r/pull/2"');
    expect(html).toContain('fetch("index.jsonld"');
    expect(html).not.toContain("claude/gone");
  });

  test("emptySaysSo: with no live preview the page says so", () => {
    expect(liveBuilds(new Map()).builds).toEqual([]);
    expect(indexHtml([])).toContain("No feature builds are live.");
  });
});
