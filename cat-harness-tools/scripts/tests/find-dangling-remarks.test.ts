/**
 * `find-dangling-remarks` reads the folio it is run in, not the platform's own tree.
 */
import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const SCRIPT = resolve(import.meta.dir, "../../pipeline/find-dangling-remarks.ts");

test("readsTheFolioItRunsIn", () => {
  const root = mkdtempSync(join(tmpdir(), "dangling-remarks-"));
  const chapter = join(root, "folio", "my-paper", "ch");
  mkdirSync(chapter, { recursive: true });
  mkdirSync(join(root, "computations"));
  const block = { kind: "remark", label: "rem:loose", title: "Loose" };
  writeFileSync(join(chapter, "loose.ts"), `export default ${JSON.stringify(block)};\n`);

  const run = spawnSync("bun", ["run", SCRIPT, "my-paper"], { cwd: root, encoding: "utf-8" });
  expect(run.stderr).not.toContain("Directory not found");
  expect(run.stdout).toContain("**rem:loose**");
  expect(run.stdout).toContain("Dangling: 1");
});
