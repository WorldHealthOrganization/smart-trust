/**
 * folio-site-blocks (owner, 2026-10-10): a block's QA report and Lean status on
 * the folio site, read through the platform's own resolvers.
 */
import { afterEach, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { configureFormalRefResolver } from "@litlfred/cat-harness-tools/schemas/formal-ref.js";
import { blockLean, blockQaReport, configureFolioLeanPackages, criterionGroup, latestEntryIndex, loadLeanStatus, qaSummary } from "./folio-site-blocks.js";

const h12 = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 12);
let roots: string[] = [];
afterEach(() => {
  for (const r of roots) rmSync(r, { recursive: true, force: true });
  roots = [];
});
function repo(): string {
  const d = mkdtempSync(join(tmpdir(), "fsblocks-"));
  roots.push(d);
  mkdirSync(join(d, "folio", "p", "ch"), { recursive: true });
  return d;
}
const entry = (result: string, at: string, md: string) => ({
  field_hash: { md },
  result,
  reviewed_at: at,
  reviewer: { kind: "script", id: "checker.ts" },
});

describe("QA report", () => {
  test("latestVerdictShown", () => {
    expect(latestEntryIndex([{ reviewed_at: "2026-01-01" }, { reviewed_at: "2026-02-01" }])).toBe(1);
    expect(latestEntryIndex([{ reviewed_at: "2026-03-01" }, { reviewed_at: "2026-02-01" }])).toBe(0);
    // A tie keeps position: list[0] is the effective verdict.
    expect(latestEntryIndex([{}, {}])).toBe(0);
    // Derived on read (owner rulings 2026-11-06, "QA dates" / "Date source"):
    // an entry that records no date is dated by its reviewed tree's commit.
    const T = (c: string) => c.repeat(40);
    expect(latestEntryIndex([{ reviewed_tree: T("a") }, { reviewed_tree: T("b") }], { [T("a")]: "2026-11-05T00:00:00Z", [T("b")]: "2026-11-01T00:00:00Z" })).toBe(0);
    expect(latestEntryIndex([{ reviewed_at: "2026-11-04" }, { reviewed_tree: T("b") }], { [T("b")]: "2026-11-05T00:00:00Z" })).toBe(1);
  });

  test("sidecarStaleMilnorFirst", () => {
    const d = repo();
    const md = join(d, "folio", "p", "ch", "x.md");
    writeFileSync(md, "now\n");
    const now = h12("now\n");
    writeFileSync(
      join(d, "folio", "p", "ch", "x.qa.json"),
      JSON.stringify({
        $schema: "block-qa/v1",
        label: "prop:x",
        kind: "proposition",
        criteria: {
          // appended newer verdict: fail, on the current text
          "voice-status-leak": [entry("pass", "2026-01-01T00:00:00Z", now), entry("fail", "2026-02-01T00:00:00Z", now)],
          // prepended newer verdict: pass, on an older text -> stale
          "expo-milnor-clarity": [entry("pass", "2026-03-01T00:00:00Z", "000000000000"), entry("fail", "2026-01-01T00:00:00Z", now)],
          "da-objection": [entry("n/a", "2026-01-01T00:00:00Z", now)],
        },
      }),
    );
    const r = blockQaReport(md, d)!;
    expect(r.sidecars).toEqual(["folio/p/ch/x.qa.json"]);
    expect(r.criteria.map((c) => c.id)).toEqual(["expo-milnor-clarity", "da-objection", "voice-status-leak"]);
    const byId = Object.fromEntries(r.criteria.map((c) => [c.id, c]));
    expect(byId["voice-status-leak"]!.result).toBe("fail");
    expect(byId["voice-status-leak"]!.stale).toBe(false);
    expect(byId["expo-milnor-clarity"]!.result).toBe("pass");
    expect(byId["expo-milnor-clarity"]!.stale).toBe(true);
    expect(r.counts).toEqual({ pass: 1, fail: 1, warn: 0, na: 1, unknown: 0, stale: 1 });
    expect(qaSummary(r).milnor).toEqual({ total: 1, notPassing: 0 });
    expect(criterionGroup("milnor-motivation")).toBe("Milnor");
    expect(criterionGroup("proof-lean-compiles")).toBe("proof");
  });

  test("resultsTreeWins", () => {
    const d = repo();
    const md = join(d, "folio", "p", "ch", "x.md");
    writeFileSync(md, "t\n");
    const sidecar = (result: string) => JSON.stringify({ $schema: "block-qa/v1", label: "x", kind: "remark", criteria: { c: [entry(result, "2026-01-01", h12("t\n"))] } });
    writeFileSync(join(d, "folio", "p", "ch", "x.qa.json"), sidecar("fail"));
    mkdirSync(join(d, "test", "results", "block-qa", "folio", "p", "ch"), { recursive: true });
    writeFileSync(join(d, "test", "results", "block-qa", "folio", "p", "ch", "x.qa.json"), sidecar("pass"));
    expect(blockQaReport(md, d)!.criteria[0]!.result).toBe("pass");
    expect(blockQaReport(join(d, "folio", "p", "ch", "y.md"), d)).toBeUndefined();
  });
});

describe("Lean", () => {
  test("compileMeasuredOrUnchecked", () => {
    const d = repo();
    const lean = join(d, "folio", "p", "ch", "x.lean");
    writeFileSync(lean, "theorem t : 1 = 1 := rfl\n");
    const statusFile = join(d, "status.json");
    writeFileSync(statusFile, JSON.stringify({ schema: "qou-lean-status/v1", files: { "folio/p/ch/x.lean": { status: "fail", error: "boom", sorry: true } } }));
    const measured = blockLean({ kind: "theorem", sibling: lean, repoRoot: d, status: loadLeanStatus(statusFile) });
    expect(measured).toMatchObject({ expected: true, via: "sibling", path: "folio/p/ch/x.lean", compiles: "fail", error: "boom", sorry: true, sorryBasis: "measured" });
    const unmeasured = blockLean({ kind: "theorem", sibling: lean, repoRoot: d, status: loadLeanStatus(undefined) });
    expect(unmeasured).toMatchObject({ compiles: "unchecked", sorry: false, sorryBasis: "text" });
  });

  test("absentLeanMarked", () => {
    const d = repo();
    const none = loadLeanStatus(undefined);
    expect(blockLean({ kind: "definition", sibling: join(d, "nope.lean"), repoRoot: d, status: none })).toEqual({ expected: true });
    expect(blockLean({ kind: "remark", sibling: join(d, "nope.lean"), repoRoot: d, status: none })).toEqual({ expected: false });
  });

  test("leanRefResolves", async () => {
    const d = repo();
    const none = loadLeanStatus(undefined);
    mkdirSync(join(d, "folio", "p", "lean", "P"), { recursive: true });
    writeFileSync(join(d, "folio", "p", "lean", "P", "Foo.lean"), "namespace P.Foo\ntheorem bar : True := trivial\nend P.Foo\n");
    mkdirSync(join(d, "schemas"), { recursive: true });
    writeFileSync(join(d, "schemas", "lean-packages.ts"), 'export const LEAN_PACKAGES = [{ name: "pp", lakeRoot: "folio/p/lean" }];\n');
    // A layer that keeps no package list cannot take the folio's: unchecked, not unresolved.
    configureFormalRefResolver({ resolve: () => undefined });
    expect(await configureFolioLeanPackages(d)).toEqual({ from: "schemas/lean-packages.ts", count: 0 });
    expect(blockLean({ kind: "theorem", ref: "pp:P.Foo.bar", repoRoot: d, status: none })).toEqual({ expected: true, ref: "pp:P.Foo.bar", refState: "no-resolver" });
    let held: readonly { name: string; lakeRoot: string }[] | undefined;
    configureFormalRefResolver({
      resolve: () => undefined,
      resolveCanonical(ref: string, repoRoot: string) {
        const [name, decl] = ref.split(":");
        const pkg = held?.find((x) => x.name === name);
        return pkg && join(repoRoot, pkg.lakeRoot, `${decl.split(".").slice(0, -1).join("/")}.lean`);
      },
      packages: { configure: (l) => void (held = l as typeof held), configured: () => held !== undefined },
    });
    expect(await configureFolioLeanPackages(d)).toEqual({ from: "schemas/lean-packages.ts", count: 1 });
    const hit = blockLean({ kind: "theorem", ref: "pp:P.Foo.bar", sibling: join(d, "none.lean"), repoRoot: d, status: none });
    expect(hit).toMatchObject({ via: "ref", path: "folio/p/lean/P/Foo.lean", compiles: "unchecked" });
    const miss = blockLean({ kind: "theorem", ref: "pp:P.Nope.baz", sibling: join(d, "none.lean"), repoRoot: d, status: none });
    expect(miss).toMatchObject({ expected: true, refState: "unresolved" });
    expect(miss.path).toBeUndefined();
  });
});
