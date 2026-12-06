#!/usr/bin/env bun
/**
 * Does any Markdown page ask a reader to compare too many siblings at once?
 *
 * @covers skill, methodology
 *
 * The rule is the `chunk-capacity` skill (cat-harness `skills/ui/ui-core/`),
 * and its evidence the `chunk-capacity` methodology: a reader holds about 3 to
 * 5 chunks at once, and Miller's 7 is the old warning line. So this reports
 *
 *   - a list with more than {@link WARN_AT} items at one level;
 *   - more than {@link WARN_AT} sibling headings under one parent heading;
 *   - an exemption marker that gives no reason.
 *
 * A list a reader scans rather than compares (an index, a bibliography) is
 * exempted by the line before it:
 *
 *   <!-- chunk-capacity: exempt — alphabetical index, scanned not compared -->
 *
 * Before a heading, the marker exempts that heading's sibling group. Tables,
 * fenced code and front matter are not counted.
 *
 * It REPORTS by default (exit 0 with findings): it counts structure and cannot
 * judge whether a grouping is meaningful. `--strict` exits 1 on any finding.
 *
 * Usage:
 *   bun run cat check:chunk-capacity [paths…]
 *   bun run cat check:chunk-capacity -- --strict
 *   bun run cat check:chunk-capacity -- --json
 */

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { layerRootsIn } from "../schemas/kg/cat-harness.ts";

const REPO = resolve(import.meta.dir, "../..");

/** More siblings than this is a finding: Miller's 7, the old heuristic. */
export const WARN_AT = 7;
/** What to regroup toward: Cowan's measured 3 to 5. */
export const TARGET = "3 to 5";

export type ChunkFinding = {
  file: string;
  line: number;
  kind: "list" | "headings" | "exemption";
  count: number;
  message: string;
};

const MARKER = /<!--\s*chunk-capacity:\s*exempt\b(.*?)-->/;
const ITEM = /^(\s*)(?:[-*+]|\d+[.)])\s+\S/;
const HEADING = /^(#{1,6})\s+\S/;
const FENCE = /^\s*(```|~~~)/;

function markerReason(rest: string): string {
  return rest.replace(/^\s*[—–:-]+\s*/, "").trim();
}

/** The findings in one Markdown text. Pure, so it can be tested. */
export function chunkFindings(text: string, file: string): ChunkFinding[] {
  const lines = text.split("\n");
  const out: ChunkFinding[] = [];
  let i = 0;
  // Front matter.
  if (lines[0]?.trim() === "---") {
    i = 1;
    while (i < lines.length && lines[i].trim() !== "---") i++;
    i++;
  }

  let inFence = false;
  let pendingExempt = false; // the next list or heading is exempt
  // Lists: one counter per indent, each with the line it started on.
  let stack: Array<{ indent: number; count: number; line: number; exempt: boolean }> = [];
  let listExempt = false;
  // Headings: parent key -> children; exempt groups.
  const groups = new Map<string, { count: number; line: number; level: number; exempt: boolean }>();
  const parents: string[] = []; // parents[level] = key of the latest heading at that level
  let blankRun = 0;

  const closeTo = (indent: number) => {
    while (stack.length && stack[stack.length - 1].indent > indent) {
      const s = stack.pop()!;
      if (s.count > WARN_AT && !s.exempt)
        out.push({ file, line: s.line, kind: "list", count: s.count, message: `list of ${s.count} items at one level; group them into ${TARGET}` });
    }
  };
  const endList = () => {
    closeTo(-1);
    stack = [];
    listExempt = false;
  };

  for (; i < lines.length; i++) {
    const ln = lines[i];
    const n = i + 1;
    if (FENCE.test(ln)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;

    const m = MARKER.exec(ln);
    if (m) {
      if (!markerReason(m[1])) out.push({ file, line: n, kind: "exemption", count: 0, message: "exemption marker gives no reason" });
      pendingExempt = true;
      continue;
    }

    if (ln.trim() === "") {
      blankRun++;
      continue;
    }

    const item = ITEM.exec(ln);
    if (item) {
      const indent = item[1].replace(/\t/g, "    ").length;
      if (!stack.length) {
        listExempt = pendingExempt;
        pendingExempt = false;
      }
      closeTo(indent);
      const top = stack[stack.length - 1];
      if (top && top.indent === indent) top.count++;
      else stack.push({ indent, count: 1, line: n, exempt: listExempt });
      blankRun = 0;
      continue;
    }

    // A line indented under an item continues it; anything else ends the list.
    if (stack.length && /^\s+\S/.test(ln) && !(blankRun > 0 && !/^\s{2,}/.test(ln))) {
      blankRun = 0;
      continue;
    }
    if (stack.length) endList();
    blankRun = 0;

    const h = HEADING.exec(ln);
    if (h) {
      const level = h[1].length;
      let parent = "";
      for (let l = level - 1; l >= 1; l--) if (parents[l]) { parent = parents[l]; break; }
      const key = `${parent}>${level}`;
      const g = groups.get(key) ?? { count: 0, line: n, level, exempt: false };
      g.count++;
      if (pendingExempt) g.exempt = true;
      groups.set(key, g);
      parents[level] = `${key}#${g.count}`;
      for (let l = level + 1; l <= 6; l++) parents[l] = "";
      pendingExempt = false;
      continue;
    }
    if (!ln.trimStart().startsWith("|")) pendingExempt = false;
  }
  endList();

  for (const g of groups.values())
    if (g.count > WARN_AT && !g.exempt)
      out.push({ file, line: g.line, kind: "headings", count: g.count, message: `${g.count} sibling level-${g.level} headings under one parent; add a level or merge, toward ${TARGET}` });

  return out.sort((a, b) => a.line - b.line);
}

function markdownUnder(p: string, acc: string[]) {
  if (!existsSync(p)) return;
  const st = statSync(p);
  if (st.isFile()) {
    if (p.endsWith(".md")) acc.push(p);
    return;
  }
  for (const e of readdirSync(p)) {
    if (e === "node_modules" || e.startsWith(".")) continue;
    markdownUnder(join(p, e), acc);
  }
}

/** Default scope: the skills, methodologies and docs of every declared layer. */
export function defaultPaths(): string[] {
  const out: string[] = [];
  for (const root of layerRootsIn(REPO)) for (const d of ["skills", "methodologies", "docs"]) out.push(join(root, d));
  return out;
}

export function scan(paths: string[]): ChunkFinding[] {
  const files: string[] = [];
  for (const p of paths) markdownUnder(resolve(p), files);
  return files.flatMap((f) => chunkFindings(readFileSync(f, "utf8"), relative(REPO, f)));
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const strict = args.includes("--strict");
  const json = args.includes("--json");
  const paths = args.filter((a) => !a.startsWith("--"));
  const findings = scan(paths.length ? paths : defaultPaths());
  if (json) {
    console.log(JSON.stringify(findings, null, 2));
  } else if (findings.length === 0) {
    console.log(`✓ no list or heading group over ${WARN_AT} siblings`);
  } else {
    for (const f of findings.slice(0, 200)) console.log(`  ⚠ ${f.file}:${f.line}  ${f.kind}  ${f.message}`);
    if (findings.length > 200) console.log(`  … and ${findings.length - 200} more`);
    const files = new Set(findings.map((f) => f.file)).size;
    console.log(
      `\n${findings.length} finding(s) in ${files} file(s). Group, do not cut; exempt a scanned list with ` +
        "`<!-- chunk-capacity: exempt — <reason> -->`. Skill: chunk-capacity.",
    );
  }
  process.exit(strict && findings.length ? 1 : 0);
}
