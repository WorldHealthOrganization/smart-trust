import { describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { documentVersion, isStaleDate, versionLineTex } from "./version-date";

describe("documentVersion", () => {
  test("in a checkout, the HEAD commit's date and short sha", () => {
    const v = documentVersion(join(import.meta.dir, ".."));
    expect(v.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(v.commit).toMatch(/^[0-9a-f]{4,}$/);
  });
  test("outside a checkout, the build date and no sha", () => {
    const v = documentVersion(mkdtempSync(join(tmpdir(), "nogit-")));
    expect(v.date).toBe(new Date().toISOString().slice(0, 10));
    expect(v.commit).toBeUndefined();
  });
  test("a manifest date older than the version is stale", () => {
    expect(isStaleDate("2026-03-21", { date: "2026-11-29" })).toBe(true);
    expect(isStaleDate("2026-11-29", { date: "2026-11-29" })).toBe(false);
  });
});

describe("versionLineTex", () => {
  test("linksTheCommit", () => {
    expect(versionLineTex({ date: "2026-11-29", commit: "abc1234", commitUrl: "https://github.com/o/r/commit/abc1234ff" }))
      .toBe("2026-11-29 (commit \\href{https://github.com/o/r/commit/abc1234ff}{\\texttt{abc1234}})");
  });
  test("dateAloneWithoutCommit", () => {
    expect(versionLineTex({ date: "2026-11-29" })).toBe("2026-11-29");
  });
});
