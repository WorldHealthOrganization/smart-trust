#!/usr/bin/env bun
/**
 * library-duplicates — propose pairs of library documents that hold the same work.
 *
 * A preprint and its published version, or two downloads of one paper, differ
 * in every byte and in their pages, so the checksum of the source file finds
 * neither. This compares the extracted text of the sections: letters and digits
 * only, so line breaks and spacing do not matter.
 *
 * - `text`: the share of 12-letter runs the two have in common (Jaccard). A
 *   run is sampled by its own content, never by its place, so front matter
 *   added to one copy does not shift the sample of the other. The least share
 *   to report is 0.15: over 940 papers, different works stayed under 0.08 and
 *   copies of one work were 0.25 and more, apart from papers by one author that
 *   repeat a setup, which reach 0.44. No threshold tells those apart.
 * - `opening`: the two begin with the same 66 letters or more, which finds a
 *   copy whose sections were extracted in another order.
 *
 * So this decides nothing: read both, and record the verdict. It deletes and
 * marks nothing either, since a citation may name either copy.
 *
 *   bun run folio-assistant-core/scripts/library-duplicates.ts
 *     --library <dir>    the library (default: library)
 *     --threshold <n>    the least share of text (default: 0.15)
 *     --json
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

const RUN = 12;
const SAMPLE = 24;
const OPENING = 66;
const MOST_TEXT = 400_000;

export interface Print {
  id: string;
  opening: string;
  words: number;
  runs: Set<number>;
}

export interface Pair {
  a: string;
  b: string;
  via: "text" | "opening";
  /** The share of text in common, or the letters of the common opening. */
  score: number;
}

/** What is compared of one document's text, or undefined when it has under 200 words. */
export function printOf(id: string, text: string): Print | undefined {
  const words = text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  if (words.length < 200) return undefined;
  const letters = words.join("");
  const runs = new Set<number>();
  // A rolling hash, so that each run costs one step whatever its length.
  let hash = 0;
  let drop = 1;
  for (let i = 0; i < RUN; i++) drop = Math.imul(drop, 16777619);
  for (let i = 0; i < letters.length; i++) {
    hash = (Math.imul(hash, 16777619) + letters.charCodeAt(i)) | 0;
    if (i >= RUN) hash = (hash - Math.imul(drop, letters.charCodeAt(i - RUN))) | 0;
    // Mix before sampling: the low digits of the hash alone follow the last letter.
    if (i >= RUN - 1 && (Math.imul(hash ^ (hash >>> 15), 0x2c1b3c6d) >>> 8) % SAMPLE === 0) runs.add(hash);
  }
  return { id, opening: letters.slice(0, 1200), words: words.length, runs };
}

/** The pairs that may be one work: the most text in common first, then the longest common opening. */
export function pairsOf(prints: Print[], threshold: number): Pair[] {
  const holders = new Map<number, number[]>();
  prints.forEach((p, i) => {
    for (const run of p.runs) holders.get(run)?.push(i) ?? holders.set(run, [i]);
  });
  const common = prints.map(() => new Map<number, number>());
  for (const at of holders.values())
    for (let x = 0; x < at.length; x++)
      for (let y = x + 1; y < at.length; y++) common[at[x]!]!.set(at[y]!, (common[at[x]!]!.get(at[y]!) ?? 0) + 1);

  const pairs: Pair[] = [];
  prints.forEach((a, i) => {
    for (let j = i + 1; j < prints.length; j++) {
      const b = prints[j]!;
      // A paper inside a book four times as long is not a copy of it.
      if (Math.min(a.words, b.words) < 0.25 * Math.max(a.words, b.words)) continue;
      const both = common[i]!.get(j) ?? 0;
      const share = both / (a.runs.size + b.runs.size - both || 1);
      let same = 0;
      while (same < a.opening.length && a.opening[same] === b.opening[same]) same++;
      if (share >= threshold) pairs.push({ a: a.id, b: b.id, via: "text", score: Math.round(share * 1000) / 1000 });
      else if (same >= OPENING) pairs.push({ a: a.id, b: b.id, via: "opening", score: same });
    }
  });
  return pairs.sort((x, y) => y.via.localeCompare(x.via) || y.score - x.score);
}

/** The section text of a document, without front matter. */
function textOf(dir: string): string {
  const sections = join(dir, "sections");
  let text = "";
  for (const file of existsSync(sections) ? readdirSync(sections).filter((n) => n.endsWith(".md")).sort() : []) {
    text += ` ${readFileSync(join(sections, file), "utf8").replace(/^---\n[\s\S]*?\n---\n/, "")}`;
    if (text.length > MOST_TEXT) break;
  }
  return text;
}

/** A container holds other documents, such as the papers of one journal issue. */
function isContainer(dir: string): boolean {
  const path = join(dir, "structure.json");
  try {
    return Boolean(existsSync(path) && JSON.parse(readFileSync(path, "utf8")).container);
  } catch {
    return false;
  }
}

function main(): number {
  const { values } = parseArgs({
    options: {
      library: { type: "string", default: "library" },
      threshold: { type: "string", default: "0.15" },
      json: { type: "boolean", default: false },
    },
  });
  const { library } = values;
  const threshold = Number(values.threshold);
  if (!(threshold > 0 && threshold <= 1)) {
    console.error("library-duplicates: --threshold is a number above 0, at most 1");
    return 2;
  }
  const prints = (existsSync(library) ? readdirSync(library, { withFileTypes: true }) : [])
    .filter((e) => e.isDirectory() && !isContainer(join(library, e.name)))
    .map((e) => e.name)
    .sort()
    .flatMap((id) => printOf(id, textOf(join(library, id))) ?? []);
  if (prints.length === 0) {
    console.error(`library-duplicates: no document with 200 words of section text in ${library}`);
    return 2;
  }
  const pairs = pairsOf(prints, threshold);
  if (values.json) {
    console.log(JSON.stringify({ compared: prints.length, pairs }, null, 1));
    return 0;
  }
  console.log(`${prints.length} documents compared, ${pairs.length} pair(s) to read`);
  for (const p of pairs) console.log(`  ${p.via === "text" ? p.score.toFixed(3) : `${p.score} letters`}  [${p.via}]  ${p.a}  ${p.b}`);
  return 0;
}

if (import.meta.main) process.exit(main());
