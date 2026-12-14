/**
 * Hierarchical numbers for a paper (owner, 2026-11-29: "i expected numbers
 * like I.2.3 vol I, chapt 2, section 3 etc. thats needed for sc-math papers").
 *
 * A chapter inside Part II is `II.1`, `II.2`, …, counted from 1 in each Part;
 * its sections are `II.1.1`, …, and its subsections `II.1.1.1`. From the
 * first chapter whose directory starts `appendix-` or `annex-`, every chapter
 * is an annex lettered `A`, `B`, …. Chapters before the first Part (an
 * introduction, a note) are not numbered, as a book leaves its front matter
 * unnumbered. A paper with no Parts numbers its chapters 1, 2, ….
 *
 * Numbered blocks (theorems, definitions, remarks, …; not proofs) share one
 * counter per chapter: "Proposition II.1.4" is the fourth numbered block of
 * chapter II.1. The number is plain text inside the kind label, so anything
 * matching `<span class="fa-block-kind">[^<]*</span>` still matches.
 */
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Chapter, Paper } from "@litlfred/cat-harness-tools/schemas/types.js";

/** A Part's or volume's number as a book prints it. */
function roman(n: number): string {
  const table: [number, string][] = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
  let out = "";
  for (const [v, r] of table) while (n >= v) { out += r; n -= v; }
  return out;
}

/** An annex's letter: A … Z, then AA, AB, …. */
function letters(n: number): string {
  let s = "";
  for (n++; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

const ANNEX = /^(appendix|annex)-/;

/** One chapter reference as the numbering sees it. */
export interface NumberedChapterRef { label?: string; dir: string; partTitle?: string }

/** Each chapter's number, by chapter label, from the paper's chapter list. */
export function chapterNumbers(refs: readonly NumberedChapterRef[]): Map<string, string> {
  const out = new Map<string, string>();
  const hasParts = refs.some((r) => r.partTitle?.trim());
  let part = 0;
  let inPart = 0;
  let annex = -1;
  let plain = 0;
  for (const r of refs) {
    if (annex < 0 && ANNEX.test(r.dir)) annex = 0;
    let n: string | undefined;
    if (annex >= 0) n = letters(annex++);
    else if (hasParts) {
      if (r.partTitle?.trim()) { part++; inPart = 0; }
      if (part > 0) n = `${roman(part)}.${++inPart}`;
    } else n = String(++plain);
    if (n && r.label) out.set(r.label, n);
  }
  return out;
}

/** Each chapter's number, read from the paper manifest and its chapter manifests. */
export async function documentNumbering(manifestPath: string): Promise<Map<string, string>> {
  const docDir = dirname(manifestPath);
  const paper = (await import(manifestPath)).default as Paper;
  const refs: NumberedChapterRef[] = [];
  for (const c of paper.chapters) {
    const chPath = join(docDir, c.dir, `${c.dir}.ts`);
    const label = existsSync(chPath) ? ((await import(chPath)).default as Chapter).label : undefined;
    refs.push({ label, dir: c.dir, partTitle: c.partTitle });
  }
  return chapterNumbers(refs);
}

/** Block kinds that take a number; a proof does not. */
export const NUMBERED_KINDS = new Set(["theorem", "proposition", "lemma", "corollary", "conjecture", "claim", "axiom", "hypothesis", "definition", "remark", "example", "notation", "construction"]);

const ANCHOR = /^<a id="([^"]+)"><\/a>\s*$/;
const FENCE = /^\s*(```|~~~)/;
const BLOCK = /^<div class="fa-block fa-block-([a-z0-9-]+)"/;
const KIND = /<span class="fa-block-kind">([^<]*)<\/span>/;

/**
 * The paper's markdown with its chapter, section and subsection headings and
 * its numbered blocks numbered. A chapter heading is the `## ` line right
 * after its `<a id="<chapter label>"></a>` anchor; a chapter not in `numbers`
 * (front matter) leaves its sections and blocks unnumbered too.
 */
export function numberHeadings(markdown: string, numbers: ReadonlyMap<string, string>): string {
  const lines = markdown.split("\n");
  let chapter: string | undefined;
  let sec = 0;
  let sub = 0;
  let blk = 0;
  let kind: string | undefined;
  let fenced = false;
  let anchor: string | undefined;
  const num = (n: string) => `<span class="fa-num">${n}</span> `;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]!;
    if (FENCE.test(l)) fenced = !fenced;
    if (fenced) continue;
    const a = ANCHOR.exec(l);
    if (a) { anchor = a[1]; continue; }
    if (l.trim() === "") continue;
    const prev = anchor;
    anchor = undefined;
    if (l.startsWith("## ")) {
      chapter = prev ? numbers.get(prev) : undefined;
      sec = sub = blk = 0;
      if (chapter) lines[i] = `## ${num(chapter)}${l.slice(3)}`;
      continue;
    }
    if (!chapter) continue;
    if (l.startsWith("### ")) { sub = 0; lines[i] = `### ${num(`${chapter}.${++sec}`)}${l.slice(4)}`; continue; }
    if (l.startsWith("#### ") && sec) { lines[i] = `#### ${num(`${chapter}.${sec}.${++sub}`)}${l.slice(5)}`; continue; }
    const b = BLOCK.exec(l);
    if (b) { kind = b[1]; continue; }
    if (kind && NUMBERED_KINDS.has(kind) && KIND.test(l)) {
      const n = `${chapter}.${++blk}`;
      lines[i] = l.replace(KIND, (_all, k: string) => `<span class="fa-block-kind">${k} ${n}</span>`);
      kind = undefined;
    } else if (KIND.test(l)) kind = undefined;
  }
  return lines.join("\n");
}
