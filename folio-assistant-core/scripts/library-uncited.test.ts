/**
 * library-uncited — the held documents that no block cites, those written in
 * the folio's own words first: a reading queue.
 */
import { describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

import { citedIn, type Held, rankUncited, vocabularyOf } from "./library-uncited";

const SCRIPT = resolve(import.meta.dir, "library-uncited.ts");

describe("what counts", () => {
  it("threeWaysToCite", () => {
    expect(citedIn("a.md", "\\cite{one, two} \\citep[p. 3]{three} [four]")).toEqual(["one", "two", "three"]);
    expect(citedIn("a.ts", `cites: ["one",\n  'two'], uses: ["def:x"]`)).toEqual(["one", "two"]);
    expect(citedIn("A.lean", "-- Ref: [one] A. Author\n-- see [two]")).toEqual(["one"]);
  });
  it("folioVocabulary", () => {
    const words = vocabularyOf([
      { path: "x/a.ts", text: `title: "Measles outbreak theorem", defines: ["outbreak-response"]` },
      { path: "x/b.ts", text: `title: "A measles outbreak theorem"` },
      { path: "x/notation-list.md", text: "Outbreak outbreak prose.\n| symbol | effective dose |\n| dose | effective dose |" },
      { path: "x/other.md", text: "| a | prose prose |" },
    ]);
    expect(Object.fromEntries(words)).toEqual({ measles: 2, outbreak: 2, effective: 2, dose: 2 });
  });
});

describe("the order", () => {
  const held = (id: string, words: string[]): Held => ({ id, title: id, words: new Set(words), statements: 0 });
  const docs = [held("general", ["dose"]), held("close", ["measles", "dose"]), held("cited", ["measles", "dose"]), held("other", ["galaxy"]), held("empty", []), held("none", [])];

  it("rareWordsOfTheFolioFirst", () => {
    const ranked = rankUncited(docs, new Map([["measles", 9], ["dose", 2]]), new Set(["cited"]));
    expect(ranked.map((r) => r.id)).toEqual(["close", "general", "empty", "none", "other"]);
    expect(ranked[0]!.shared).toEqual(["measles", "dose"]);
    expect(ranked.at(-1)!.score).toBe(0);
  });
});

describe("the command", () => {
  const dir = mkdtempSync(join(tmpdir(), "library-uncited-"));
  const write = (path: string, value: unknown) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), typeof value === "string" ? value : JSON.stringify(value));
  };
  const structure = (title: string, more = {}) => ({ metadata: { title }, sections: [], ...more });
  write("folio/p/a.md", "As \\cite{ref-a} shows.\n");
  write("folio/p/a.ts", `export default { title: "Measles outbreak", defines: ["measles", "outbreak"] };\n`);
  write("folio/references/ref-a.json", { id: "ref-a", library: { docId: "copy", alternates: ["preprint"] } });
  write("folio/references/ref-b.json", { id: "ref-b", library: { docId: "unread" } });
  for (const id of ["copy", "preprint", "unread"]) write(`library/${id}/structure.json`, structure(`Measles ${id}`));
  write("library/unread/candidates.json", { candidates: [{ statement: "An outbreak ends." }] });
  write("library/volume/structure.json", structure("Volume", { container: true }));
  write("library/twice/structure.json", structure("Twice", { duplicate_of: "copy" }));
  write("library/index-only/referenced.json", {});
  const run = (...args: string[]) => spawnSync("bun", [SCRIPT, ...args], { cwd: dir, encoding: "utf-8" });

  it("alternatesContainersAndDuplicates", () => {
    const r = run("--json");
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout)).toMatchObject([{ id: "unread", statements: 1, shared: ["outbreak", "measles"] }]);
    expect(run().stdout).toContain("1 of 3 held documents are cited by nothing");
  });
  it("badArguments", () => {
    expect(run("--library", "none").status).toBe(2);
    expect(run("--top", "0").status).toBe(2);
  });
});
