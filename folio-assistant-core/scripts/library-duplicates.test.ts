/**
 * library-duplicates — propose pairs of library documents that hold the same work.
 */
import { describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { pairsOf, printOf } from "./library-duplicates";

const SCRIPT = resolve(import.meta.dir, "library-duplicates.ts");

/** `n` made-up words that depend on `seed` only. */
function prose(seed: number, n: number): string {
  let x = seed;
  return Array.from({ length: n }, () => {
    x = (Math.imul(x, 1103515245) + 12345) >>> 0;
    return (x >>> 4).toString(36);
  }).join(" ");
}
const prints = (texts: Record<string, string>) => Object.entries(texts).map(([id, t]) => printOf(id, t)!);

const PAPER = prose(1, 3000);

describe("what is proposed", () => {
  it("sameTextInAnotherLayout", () => {
    const published = `${prose(2, 700)} ${PAPER.replaceAll(" ", "\n").toUpperCase()}`;
    const [pair, ...rest] = pairsOf(prints({ preprint: PAPER, published, other: prose(3, 3000) }), 0.15);
    expect(rest).toEqual([]);
    expect(pair).toMatchObject({ a: "preprint", b: "published", via: "text" });
    expect(pair!.score).toBeGreaterThan(0.7);
  });
  it("sameOpeningOnly", () => {
    const opening = prose(4, 20);
    const found = pairsOf(prints({ a: `${opening} ${prose(5, 2000)}`, b: `${opening} ${prose(6, 2000)}` }), 0.15);
    expect(found.map((p) => p.via)).toEqual(["opening"]);
  });
  it("notAPaperInsideABook", () => {
    expect(pairsOf(prints({ paper: PAPER, book: `${PAPER} ${prose(7, 12000)}` }), 0.05)).toEqual([]);
  });
  it("tooShortToCompare", () => {
    expect(printOf("note", prose(8, 199))).toBeUndefined();
  });
});

describe("the command", () => {
  it("readsSectionsWithoutFrontMatter", () => {
    const root = mkdtempSync(join(tmpdir(), "duplicates-"));
    const add = (id: string, structure: object, text: string) => {
      mkdirSync(join(root, "library", id, "sections"), { recursive: true });
      writeFileSync(join(root, "library", id, "structure.json"), JSON.stringify(structure));
      writeFileSync(join(root, "library", id, "sections", "s1.md"), text);
    };
    add("one", {}, `---\ntitle: ${prose(9, 50)}\n---\n${PAPER}`);
    add("two", {}, PAPER);
    add("issue", { container: true }, PAPER);
    const run = (...args: string[]) => spawnSync("bun", [SCRIPT, ...args], { cwd: root, encoding: "utf8" });
    expect(JSON.parse(run("--json").stdout)).toEqual({ compared: 2, pairs: [{ a: "one", b: "two", via: "text", score: 1 }] });
    expect(run("--library", "absent").status).toBe(2);
    expect(run("--threshold", "0").status).toBe(2);
  });
});
