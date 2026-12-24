#!/usr/bin/env bun
/**
 * library-question-scan — read the held library again for a NEW question.
 *
 * A document is ingested for one question and then forgotten. This ranks every
 * held document, and every reference with no held copy, by how well what the
 * library already says about it matches the words of another question. It reads
 * titles, the briefs of `INDEX.md`, narratives, candidate statements and
 * reference notes. It uses no network and no model.
 *
 * The score (BM25, times the root of the share of question words found) is
 * closeness of topic, not relevance: open the top hits and decide. A document
 * held only by its result index, or only cited, has less text and scores lower,
 * so each hit says which kind it is: `full`, `referenced`, `reference`, or
 * `other`. No hit is an answer too: nothing held is on point.
 *
 *   bun run folio-assistant-core/scripts/library-question-scan.ts "measles outbreak response"
 *     --library <dir>     the library (default: library)
 *     --references <dir>  the folio's reference files (default: folio/references)
 *     --questions <file>  one question a line, `label: words` allowed, `#` for a comment
 *     --top <n>           hits for each question (default: 12)
 *     --json
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

export interface Doc {
  id: string;
  title: string;
  kind: "full" | "referenced" | "reference" | "other";
  /** Each word, with how often it occurs. */
  words: Map<string, number>;
  length: number;
}

export interface Hit {
  doc: string;
  title: string;
  kind: Doc["kind"];
  score: number;
  terms: string[];
}

// Words that say nothing about a topic, in a question or in a paper.
const STOP = new Set(
  ("a an and are as at be by for from in into is it its of on or that the this to with we our us via using use used " +
    "than then there these those which who whose what when where how does do can not no all any each per between over " +
    "under up down new one two three theorem lemma proposition corollary definition proof section paper result results").split(" "),
);

/** The words of `text`, singular; a hyphenated word counts whole and in its parts. */
export function wordsOf(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9][a-z0-9-]*/g) ?? [])
    .map((w) => w.replace(/-+$/, ""))
    .flatMap((w) => (w.includes("-") ? [w, ...w.split("-").filter(Boolean)] : [w]))
    .filter((w) => w.length > 1 && !STOP.has(w))
    .map((w) => {
      if (w.length < 5 || /(?:ss|us|is)$/.test(w)) return w;
      if (w.endsWith("ies")) return `${w.slice(0, -3)}y`;
      if (/(?:s|x|z|ch|sh)es$/.test(w)) return w.slice(0, -2);
      return w.replace(/s$/, "");
    });
}

// biome-ignore lint/suspicious/noExplicitAny: records of several schemas, read leniently.
type Json = any;

function readJson(path: string): Json {
  if (!existsSync(path)) return undefined;
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return undefined;
  }
}

const list = (dir: string) => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }) : []);

/** The one-line brief of each document in the library's `INDEX.md`. */
function briefsOf(library: string): Map<string, string> {
  const path = join(library, "INDEX.md");
  const text = existsSync(path) ? readFileSync(path, "utf8") : "";
  return new Map([...text.matchAll(/^\| \[`([^`]+)`\]\([^)]*\) \| (.*) \|$/gm)].map((m) => [m[1]!, m[2]!]));
}

function doc(id: string, title: string, kind: Doc["kind"], texts: unknown[]): Doc {
  const words = new Map<string, number>();
  const all = wordsOf(texts.filter((t) => typeof t === "string").join(" "));
  for (const w of all) words.set(w, (words.get(w) ?? 0) + 1);
  return { id, title, kind, words, length: all.length };
}

/** Every held document that says anything about itself, then every reference with no held copy. */
export function corpus(library: string, references: string): Doc[] {
  const held = new Set(list(library).filter((e) => e.isDirectory()).map((e) => e.name));
  const docs: Doc[] = [];
  const cited = new Map<string, string[]>();
  for (const file of list(references).map((e) => e.name).filter((n) => n.endsWith(".json")).sort()) {
    const r = readJson(join(references, file));
    if (!r?.id) continue;
    const note = String(r.note ?? "");
    const authors = (r.author ?? []).map((a: Json) => `${a?.family ?? ""} ${a?.given ?? ""}`).join(" ");
    const copies = [r.library?.docId, ...(r.library?.alternates ?? []), r.id,
      ...[...note.matchAll(/library\/([A-Za-z0-9._-]+)\//g)].map((m) => m[1])].filter((id) => held.has(id));
    const title = String(r.title ?? "");
    const texts = [title, authors, r["container-title"], note];
    if (copies.length === 0) docs.push(doc(r.id, title, "reference", [title, ...texts]));
    for (const id of new Set(copies)) cited.set(id, [...(cited.get(id) ?? []), r.id, ...texts]);
  }
  const briefs = briefsOf(library);
  const own = [...held].sort().map((id) => {
    const at = (name: string) => join(library, id, name);
    const manifest = readJson(at("manifest.jsonld"));
    const referenced = readJson(at("referenced.json"));
    const brief = briefs.get(id) ?? "";
    let title = String(manifest?.title || referenced?.identity?.title || "");
    // A title that is only an identifier says nothing.
    if (!title || title === id || /^(?:PII:|arxiv:)/i.test(title)) title = brief.split(" — ")[0] || title;
    return doc(id, title || brief.slice(0, 90), referenced ? "referenced" : existsSync(at("sections")) ? "full" : "other", [
      title, title, brief,
      ...[manifest?.narrative ?? []].flat().map((n: Json) => n?.text ?? n),
      ...(readJson(at("candidates.json"))?.candidates ?? []).flatMap((c: Json) => [c?.name, c?.statement, c?.section_title]),
      ...(cited.get(id) ?? []),
    ]);
  });
  return [...own.filter((d) => d.length > 0), ...docs];
}

/** The `top` documents for one question, best first. */
export function rank(docs: Doc[], question: string, top: number): Hit[] {
  const [k, b] = [1.4, 0.75];
  const asked = [...new Set(wordsOf(question))];
  const mean = docs.reduce((n, d) => n + d.length, 0) / docs.length;
  const rarity = new Map(asked.map((w) => {
    const holding = docs.filter((d) => d.words.has(w)).length;
    return [w, Math.log(1 + (docs.length - holding + 0.5) / (holding + 0.5))];
  }));
  return docs
    .map((d) => {
      const terms = asked.filter((w) => d.words.has(w));
      const sum = terms.reduce((s, w) => {
        const n = d.words.get(w)!;
        return s + (rarity.get(w)! * n * (k + 1)) / (n + k * (1 - b + (b * d.length) / mean));
      }, 0);
      const score = sum * Math.sqrt(terms.length / asked.length);
      return { doc: d.id, title: d.title, kind: d.kind, score, terms };
    })
    .filter((h) => h.terms.length > 0)
    .sort((x, y) => y.score - x.score)
    .slice(0, top)
    .map((h) => ({ ...h, score: Math.round(h.score * 100) / 100 }));
}

/** `[label, words]` for each line of a questions file. */
export function questionsIn(text: string): [string, string][] {
  return text.split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#")).map((l) => {
    const [label, ...words] = l.split(":");
    return [label!.trim(), words.join(":").trim() || label!.trim()];
  });
}

function main(): number {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      library: { type: "string", default: "library" },
      references: { type: "string", default: "folio/references" },
      questions: { type: "string" },
      top: { type: "string", default: "12" },
      json: { type: "boolean", default: false },
    },
  });
  const asked = values.questions ? questionsIn(readFileSync(values.questions, "utf8")) : [];
  if (positionals.length > 0) asked.push([positionals.join(" "), positionals.join(" ")]);
  const top = Number(values.top);
  if (asked.length === 0 || !Number.isInteger(top) || top < 1) {
    console.error("library-question-scan: give a question, or --questions <file>; --top is a whole number from 1");
    return 2;
  }
  const docs = corpus(values.library, values.references);
  if (docs.length === 0) {
    console.error(`library-question-scan: nothing to read in ${values.library} or ${values.references}`);
    return 2;
  }
  if (docs.every((d) => d.kind === "reference")) {
    console.error(`library-question-scan: no document in ${values.library}; these hits are references only`);
  }
  const results = asked.map(([label, words]) => [label, rank(docs, words, top)] as const);
  if (values.json) {
    console.log(JSON.stringify(Object.fromEntries(results), null, 1));
    return 0;
  }
  for (const [label, hits] of results) {
    console.log(`## ${label}${hits.length ? "" : "\n  nothing held on point"}`);
    for (const h of hits) console.log(`  ${h.score.toFixed(2).padStart(6)}  ${h.doc}  [${h.kind}]  ${h.title.slice(0, 70)}  (${h.terms.join(", ")})`);
  }
  return 0;
}

if (import.meta.main) process.exit(main());
