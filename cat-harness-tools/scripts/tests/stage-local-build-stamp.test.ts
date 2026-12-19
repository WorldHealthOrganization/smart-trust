/**
 * The root publish's build stamp (`build.json`): which commit, when, and which run.
 */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { BUILD_STAMP_FILE, buildStamp, writeBuildStamp } from "../stage-local.ts";

const sha = "4963e88493d326facef6c70e88d32f4f4fed25f4";
const now = new Date("2026-12-16T11:13:00.123Z");

describe("buildStamp", () => {
  test("links the Actions run when there is one", () => {
    const s = buildStamp({ sha, ownerRepo: "o/r", now, env: { GITHUB_RUN_ID: "42", GITHUB_REPOSITORY: "o/r" } });
    expect(s).toEqual({ sha, built: "2026-12-16T11:13:00Z", runUrl: "https://github.com/o/r/actions/runs/42", repository: "o/r" });
  });
  test("an explicit run URL wins", () => {
    expect(buildStamp({ sha, ownerRepo: "o/r", now, runUrl: "https://x/y", env: { GITHUB_RUN_ID: "42", GITHUB_REPOSITORY: "o/r" } }).runUrl).toBe("https://x/y");
  });
  test("outside CI it links the commit, never a run that did not happen", () => {
    expect(buildStamp({ sha, ownerRepo: "o/r", now, env: {} }).runUrl).toBe(`https://github.com/o/r/commit/${sha}`);
  });
  test("writes build.json at the site root", () => {
    const site = mkdtempSync(join(tmpdir(), "stamp-"));
    writeBuildStamp(site, buildStamp({ sha, ownerRepo: "o/r", now, env: {} }), () => {});
    expect(JSON.parse(readFileSync(join(site, BUILD_STAMP_FILE), "utf-8")).sha).toBe(sha);
  });
});
