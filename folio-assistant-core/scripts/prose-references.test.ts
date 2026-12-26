/**
 * prose-references — find places where a paper's prose names another part of
 * the paper and gives the reader no link to it.
 */
import { describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

import { forwardIn, type ProseBlock, termOf, unlinkedIn } from "./prose-references";

const SCRIPT = resolve(import.meta.dir, "prose-references.ts");

const unlinked = (text: string) => unlinkedIn({ md: "a.md", text }).map((f) => `${f.line} ${f.text}`);
const block = (label: string, over: Partial<ProseBlock> = {}): ProseBlock => ({
  name: label, chapter: "one", label, kind: "remark", title: "", defines: [], declared: [], md: `${label}.md`, text: "", ...over,
});
const field = block("def:field", { kind: "definition", title: "The contact field: a definition", defines: ["contact-field"] });
const forward = (user: Partial<ProseBlock>, target = field, opts = {}) => forwardIn([block("rem:user", user), target], opts);

describe("references that are not links", () => {
  it("bareNumbers", () => {
    expect(unlinked("See Chapter 3.\nThen Section 2.1, Annex B\nand the Author's Note.")).toEqual(["1 Chapter 3", "2 Section 2.1", "2 Annex B", "3 Author's Note"]);
  });
  it("numberAsLinkText", () => {
    expect(unlinked("In [Chapter 3](#chap:x), [the third chapter](#chap:x) and [Section 2](https://example.org).")).toEqual(["1 [Chapter 3](#chap:x)"]);
  });
  it("anotherWork", () => {
    expect(unlinked("See Lickorish, Chapter 1; Chari--Pressley,\nChapter 10; \\cite{a} Section 4; [Kock](#cite:kock) Section 3.")).toEqual([]);
  });
  it("codeAndFormulas", () => {
    expect(unlinked("`Chapter 3` $Section 2$\n```\nChapter 4\n```\n<!-- Chapter 5 -->\nChapter 6")).toEqual(["6 Chapter 6"]);
  });
});

describe("terms used before they are introduced", () => {
  it("listsTheMention", () => {
    const { findings } = forward({ text: "First.\nHere $x$ the Contact\nfields act, and the contact field again." });
    expect(findings).toEqual([{ audit: "forward", md: "rem:user.md", line: 2, text: "Contact fields", target: "def:field", gap: 1 }]);
  });
  it("linkedOrDeclared", () => {
    const text = "The contact field acts.";
    expect(forward({ text: `${text} See [it](#def:field).` }).findings).toEqual([]);
    expect(forward({ text, declared: ["def:field"] }).findings).toEqual([]);
    expect(forward({ text: `:refterm[the field]{#contact-field}. ${text}` }).findings).toEqual([]);
  });
  it("partOfALongerWord", () => {
    expect(forward({ text: "A non-contact field, a contact field-theory and a contact fielder." }).findings).toEqual([]);
  });
  it("formulaBeforeTheTerm", () => {
    const layer = block("def:layer", { kind: "definition", title: "The $q$-dimension layer" });
    expect(forward({ text: "Each $q$-dimension layer, but no dimension layer." }, layer).findings.map((f) => f.text)).toEqual(["-dimension layer"]);
  });
  it("afterTheIntroduction", () => {
    const found = forwardIn([field, block("rem:user", { text: "The contact field acts." })]);
    expect(found).toMatchObject({ findings: [], earlier: 1 });
  });
  it("previewAndLookup", () => {
    const text = "The contact field acts.";
    expect(forward({ text }, field, { preview: ["one"] })).toMatchObject({ findings: [], preview: 1 });
    expect(forward({ text, label: "sec:intro" })).toMatchObject({ findings: [], preview: 1 });
    expect(forward({ text }, { ...field, chapter: "glossary" }, { lookup: ["glossary"] })).toMatchObject({ findings: [], preview: 0 });
  });
  it("introducedTwice", () => {
    const again = block("def:other", { defines: ["contact-field"] });
    expect(forwardIn([block("rem:user", { text: "The contact field." }), field, again])).toMatchObject({ findings: [], terms: 0 });
  });
  it("whatIsATerm", () => {
    expect(["The Bring surface (genus 4)", "Parameter space as $q$", "Mass", "One two three four five six", "A B-model"].map(termOf)).toEqual(["bring surface", "parameter space", undefined, undefined, undefined]);
  });
});

describe("the command", () => {
  const dir = mkdtempSync(join(tmpdir(), "prose-references-"));
  const write = (path: string, text: string) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  };
  const manifest = (value: unknown) => `export default ${JSON.stringify(value)};\n`;
  write("p/p.ts", manifest({ chapters: [{ dir: "one" }, { dir: "not-written" }] }));
  write("p/one/one.ts", manifest({ sections: [{ title: "S", blocks: ["a"], subsections: [{ title: "T", blocks: ["b"] }] }] }));
  write("p/one/a.ts", manifest({ kind: "remark", label: "rem:a" }));
  write("p/one/a.md", "The contact field of Chapter 2.\n");
  write("p/one/b.ts", manifest({ kind: "definition", label: "def:b", title: "Contact field" }));
  write("p/one/unused.md", "Chapter 9.\n");
  const run = (...args: string[]) => {
    const r = spawnSync("bun", [SCRIPT, ...args], { cwd: dir, encoding: "utf-8" });
    return { status: r.status, out: r.stdout };
  };

  it("readsBlocksInManifestOrder", () => {
    const { status, out } = run("--paper", "p", "--json");
    expect(status).toBe(0);
    expect(JSON.parse(out).map((f: { text: string; target?: string }) => [f.text, f.target])).toEqual([["Chapter 2", undefined], ["contact field", "def:b"]]);
  });
  it("checkSkipAndErrors", () => {
    expect(run("--paper", "p", "--check").status).toBe(1);
    expect(run("--paper", "p", "--check", "--skip", "a").status).toBe(0);
    expect(run().status).toBe(2);
    expect(run("--paper", "none").status).toBe(2);
    expect(run("--paper", "p", "--audit", "other").status).toBe(2);
  });
});
