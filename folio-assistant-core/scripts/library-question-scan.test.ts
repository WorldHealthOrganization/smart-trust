/**
 * library-question-scan — rank what the library holds against a new question.
 */
import { describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

import { corpus, questionsIn, rank, wordsOf } from "./library-question-scan";

const SCRIPT = resolve(import.meta.dir, "library-question-scan.ts");

function folio(files: Record<string, unknown>): string {
  const root = mkdtempSync(join(tmpdir(), "question-scan-"));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), typeof content === "string" ? content : JSON.stringify(content));
  }
  return root;
}

const ROOT = folio({
  "library/INDEX.md": "| [`measles-2017`](measles-2017/) | Measles position paper — two doses |\n",
  "library/measles-2017/manifest.jsonld": { title: "measles-2017", narrative: [{ text: "Outbreak response.", drafted_by: "script" }] },
  "library/measles-2017/sections/s1.md": "Body text that the scan does not read: cholera.",
  "library/polio-2022/referenced.json": { identity: { title: "Polio vaccines" } },
  "library/polio-2022/candidates.json": { candidates: [{ name: null, statement: "Outbreak doses are counted." }] },
  "library/silent/notes.txt": "nothing described",
  "references/measles.json": { id: "who-measles", title: "Measles vaccines", library: { docId: "measles-2017" }, note: "surveillance" },
  "references/rubella.json": { id: "who-rubella", title: "Rubella vaccines", author: [{ family: "Plotkin" }] },
});
const DOCS = corpus(join(ROOT, "library"), join(ROOT, "references"));

describe("the words compared", () => {
  it("singularAndHyphenated", () => {
    expect(wordsOf("Studies of the viruses, boxes and well-being")).toEqual(["study", "virus", "box", "well-being", "well", "being"]);
  });
});

describe("the corpus", () => {
  it("kindsAndTitles", () => {
    expect(DOCS.map((d) => [d.id, d.kind, d.title])).toEqual([
      ["measles-2017", "full", "Measles position paper"],
      ["polio-2022", "referenced", "Polio vaccines"],
      ["who-rubella", "reference", "Rubella vaccines"],
    ]);
  });
  it("readsDescriptionsOnly", () => {
    const words = DOCS[0]!.words;
    expect(words.has("surveillance")).toBe(true);
    expect(words.has("cholera")).toBe(false);
    expect(words.has("script")).toBe(false);
    expect(DOCS[1]!.words.has("null")).toBe(false);
  });
});

describe("ranking", () => {
  it("moreWordsFoundFirst", () => {
    const hits = rank(DOCS, "measles outbreak", 5);
    expect(hits.map((h) => h.doc)).toEqual(["measles-2017", "polio-2022"]);
    expect(hits[0]!.terms).toEqual(["measle", "outbreak"]);
    expect(rank(DOCS, "measles outbreak", 1)).toHaveLength(1);
    expect(rank(DOCS, "tuberculosis", 5)).toEqual([]);
  });
  it("questionsFile", () => {
    expect(questionsIn("# note\nflu: influenza vaccine\n\nplain question\n")).toEqual([
      ["flu", "influenza vaccine"],
      ["plain question", "plain question"],
    ]);
  });
});

describe("the command", () => {
  const run = (...args: string[]) => spawnSync("bun", [SCRIPT, ...args], { cwd: ROOT, encoding: "utf8" });
  it("noHitIsAnAnswer", () => {
    const r = run("--references", "references", "tuberculosis");
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("nothing held on point");
  });
  it("refusesNothingToRead", () => {
    expect(run().status).toBe(2);
    expect(run("--library", "absent", "--references", "absent", "polio").status).toBe(2);
  });
});
