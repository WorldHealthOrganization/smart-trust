#!/usr/bin/env bun
/**
 * library-uncited — the held documents that no block cites, those written in
 * the folio's own words first: a reading queue.
 *
 * A held document can have a reference entry and still be cited by nothing. A
 * citation is a `\cite{key}` in a `.md`, a key in `cites: []` of a block's
 * `.ts`, or a `-- Ref: [key]` line in a Lean file. A document counts as cited
 * when an entry cited in one of these ways names it, as its copy or an
 * alternate. A container, whose parts are documents of their own, and a marked
 * duplicate are left out.
 *
 * The score adds up the words that a document's title, section titles and
 * extracted statements share with the titles and `defines` of the blocks and
 * with the tables of the notation files. A word weighs more the fewer documents
 * hold it and the more often the folio uses it; the best 60 words count, so a
 * long document gains nothing by its length. The score says where to start
 * reading, not what a document is worth.
 *
 *   bun run folio-assistant-core/scripts/library-uncited.ts
 *     --library <dir>     the library (default: library)
 *     --content <dir>     the folio's blocks (default: folio)
 *     --references <dir>  the reference files (default: folio/references)
 *     --top <n>           documents to list (default: 40)
 *     --json              every one of them, as JSON
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { parseArgs } from "node:util";

export interface Held {
  id: string;
  title: string;
  words: ReadonlySet<string>;
  /** Statements extracted from it. */
  statements: number;
}

export interface Uncited {
  id: string;
  title: string;
  score: number;
  statements: number;
  /** The shared words that weigh the most. */
  shared: string[];
}

const BEST = 60;
/** Statements read of one document, so that a book is not read whole. */
const MOST_STATEMENTS = 400;

// Words of papers in general, which say nothing about a subject.
const GENERAL = new Set(
  ("theorem lemma proposition corollary definition conjecture remark example proof group space set map function element " +
    "result case section chapter paper article number value form type class order property structure system model method " +
    "following given first second third above below where when with from that this these those which such have been will " +
    "more than also into over under").split(" "),
);

const wordsOf = (text: string) => text.toLowerCase().match(/[a-z][a-z0-9'-]{3,}/g) ?? [];

/** The words of the folio's titles, `defines` and notation tables that occur twice or more. */
export function vocabularyOf(files: Iterable<{ path: string; text: string }>): Map<string, number> {
  const count = new Map<string, number>();
  const add = (text: string) => {
    for (const w of wordsOf(text)) if (!GENERAL.has(w)) count.set(w, (count.get(w) ?? 0) + 1);
  };
  for (const { path, text } of files) {
    if (path.endsWith(".ts")) {
      for (const m of text.matchAll(/title:\s*"([^"]{4,120})"|defines:\s*\[([^\]]*)\]/g)) add(m[1] ?? m[2]!);
    } else if (/^notation.*\.md$/.test(basename(path))) {
      // The meaning is in the cells after the symbol; the prose around a table is not vocabulary.
      for (const row of text.split("\n")) if (/^\s*\|/.test(row)) add(row.trim().replace(/^\|+|\|+$/g, "").split("|").slice(1).join(" "));
    }
  }
  return new Map([...count].filter(([, n]) => n >= 2));
}

/** The reference keys that a file cites. */
export function citedIn(path: string, text: string): string[] {
  const lists = (re: RegExp) => [...text.matchAll(re)].flatMap((m) => m[1]!.split(",").map((k) => k.trim().replace(/^["']|["']$/g, "")));
  if (path.endsWith(".md")) return lists(/\\cite[tp]?\*?(?:\[[^\]]*\])*\{([^}]*)\}/g);
  if (path.endsWith(".ts")) return lists(/cites:\s*\[([^\]]*)\]/g);
  if (path.endsWith(".lean")) return lists(/--\s*Ref:\s*\[([^\]]+)\]/g);
  return [];
}

/** The documents that are not in `cited`, best score first. */
export function rankUncited(docs: readonly Held[], vocabulary: ReadonlyMap<string, number>, cited: ReadonlySet<string>): Uncited[] {
  const holders = new Map<string, number>();
  for (const d of docs) for (const w of d.words) if (vocabulary.has(w)) holders.set(w, (holders.get(w) ?? 0) + 1);
  const weight = (w: string) => Math.log(docs.length / (1 + holders.get(w)!)) * Math.log(1 + vocabulary.get(w)!);
  return docs
    .filter((d) => !cited.has(d.id))
    .map((d) => {
      const shared = [...d.words].filter((w) => vocabulary.has(w)).map((w) => ({ w, n: weight(w) }));
      shared.sort((a, b) => b.n - a.n || a.w.localeCompare(b.w));
      const score = shared.slice(0, BEST).reduce((sum, { n }) => sum + n, 0);
      return { id: d.id, title: d.title, score: Math.round(score * 10) / 10, statements: d.statements, shared: shared.slice(0, 8).map((s) => s.w) };
    })
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
}

// biome-ignore lint/suspicious/noExplicitAny: records of several schemas, read leniently.
type Json = any;

function readJson(path: string): Json {
  try {
    return JSON.parse(readFileSync(path, "utf-8"));
  } catch {
    return undefined;
  }
}

/** Every document held with its structure, apart from containers and marked duplicates. */
export function heldIn(library: string): Held[] {
  const docs: Held[] = [];
  for (const id of readdirSync(library).sort()) {
    const structure = readJson(join(library, id, "structure.json"));
    if (!structure || structure.container || structure.duplicate_of) continue;
    const title = String(structure.metadata?.title ?? "");
    const candidates: Json[] = readJson(join(library, id, "candidates.json"))?.candidates ?? [];
    const texts = [title, ...(structure.sections ?? []).map((s: Json) => s?.title), ...candidates.slice(0, MOST_STATEMENTS).map((c) => c?.statement)];
    docs.push({ id, title, words: new Set(texts.flatMap((t) => wordsOf(String(t ?? "")))), statements: candidates.length });
  }
  return docs;
}

if (import.meta.main) {
  const { values } = parseArgs({
    options: {
      library: { type: "string", default: "library" },
      content: { type: "string", default: "folio" },
      references: { type: "string", default: "folio/references" },
      top: { type: "string", default: "40" },
      json: { type: "boolean", default: false },
    },
  });
  const missing = [values.library, values.content, values.references].find((d) => !existsSync(d));
  if (missing || !/^[1-9]\d*$/.test(values.top)) {
    console.error(missing ? `${missing}: no such directory` : "--top is a whole number above 0");
    process.exit(2);
  }
  const keys = new Set<string>();
  const vocabularyFiles: { path: string; text: string }[] = [];
  for (const name of readdirSync(values.content, { recursive: true }) as string[]) {
    if (!/\.(?:md|ts|lean)$/.test(name) || /(?:^|\/)(?:node_modules|\.lake)\//.test(name)) continue;
    const file = { path: name, text: readFileSync(join(values.content, name), "utf-8") };
    for (const key of citedIn(file.path, file.text)) keys.add(key);
    if (!name.endsWith(".lean")) vocabularyFiles.push(file);
  }
  const cited = new Set<string>();
  for (const name of readdirSync(values.references).filter((n) => n.endsWith(".json"))) {
    const entry = readJson(join(values.references, name));
    if (keys.has(entry?.id)) for (const id of [entry.library?.docId, ...(entry.library?.alternates ?? [])]) if (id) cited.add(id);
  }
  const docs = heldIn(values.library);
  const ranked = rankUncited(docs, vocabularyOf(vocabularyFiles), cited);
  if (values.json) console.log(JSON.stringify(ranked, null, 2));
  else {
    for (const r of ranked.slice(0, Number(values.top))) console.log(`${r.score.toFixed(1).padStart(6)}  ${r.id}  ${r.title.slice(0, 80)}\n        ${r.statements} statements; ${r.shared.join(", ")}`);
    console.log(`${ranked.length} of ${docs.length} held documents are cited by nothing`);
  }
}
