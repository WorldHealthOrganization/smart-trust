/**
 * Automated checkers for the `render-*` QA criteria: defects a reader of the
 * RENDERED block sees even though the source validates.
 *
 * Owner, 2026-12-15, of a qou block on the site ("need QA to check for these
 * rendering errros"): `:val[…]` tokens printed as italic math, red KaTeX
 * errors where a token sat inside `$…$`, TeX source leaking into the text, and
 * the block's kind label printed twice ("CONJECTURE … Conjecture.").
 *
 * Each checker reads the block's `.md` and, where the check is about output,
 * runs the same value substitution the site renderer runs
 * (`render-markdown.ts`: `substituteValuesInMarkdown(resolveLiquidValues(md))`),
 * so a verdict is about what the page shows, not about the source alone.
 *
 * - `render-value-resolves` — no value reference survives substitution: no
 *   `:val[…]` token, no `⟦unresolved: …⟧`, no `[TODO name]` marker. When no
 *   value registry is configured, every `:val[…]` fails: the site renderer
 *   prints it raw in that case.
 * - `render-value-outside-math` — no `:val[…]` inside `$…$` / `$$…$$`. Inside
 *   math the token only renders when a renderer runs the math-text pass; any
 *   other renderer hands it to KaTeX as `:val[ew_tri_…]`, which shows as
 *   italic letters with the underscores read as subscripts, or as a red parse
 *   error. Write the value outside the math, or as a Liquid `{{ … }}`
 *   reference, which is resolved before any math is parsed.
 * - `render-tex-outside-math` — no TeX control word (`\alpha`, `\approx`) in
 *   the prose after substitution: it reaches the page as text. `\cite`,
 *   `\ref` and `\eqref`, which the renderers turn into links, are allowed.
 * - `render-math-parses` — every math span parses in KaTeX after
 *   substitution. "Undefined control sequence" is not counted here: a folio's
 *   macros are declared on its paper, which this per-block check does not
 *   read. Without KaTeX installed the result is `n/a`, never `pass`.
 * - `render-kind-label-once` — the body does not open with the block's own
 *   kind label (`**Conjecture.**`): the renderer already prints it above the
 *   body, so the page says it twice.
 *
 * @module pipeline/qa-checkers-render
 */

import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import type { CheckerHit, CheckerPaths, CheckerResult } from "../schemas/sdlc/block-qa.ts";
import { kindHeading } from "../schemas/content/translation.ts";
import { resolveLiquidValues } from "./liquid-values";
import { substituteValuesInMarkdown } from "./render-value";
import { getValueRegistry } from "./value-registry-di";

const VAL = /:val\[([A-Za-z_][A-Za-z0-9_]*)\](?:\{[^}]*\})?/g;
const FENCE = /(```[\s\S]*?```|~~~[\s\S]*?~~~)/;
/**
 * `$$…$$`, then `$…$`. Inline math may run across a single line break, as
 * remark-math reads it; a blank line ends the paragraph and so the math.
 */
const MATH = /(\$\$[\s\S]*?\$\$|\$(?:[^$\n]|\n(?![ \t]*\n))+\$)/;

function readMd(path: string | undefined): string | undefined {
  if (!path || !existsSync(path)) return undefined;
  return readFileSync(path, "utf-8");
}

/** 1-based line of `offset` in `src`. */
function lineAt(src: string, offset: number): number {
  let n = 1;
  for (let i = 0; i < offset && i < src.length; i++) if (src.charCodeAt(i) === 10) n++;
  return n;
}

/** A span of the source: prose, math or fenced code, with its offset. */
interface Span {
  kind: "prose" | "math" | "code";
  text: string;
  at: number;
}

/** Split Markdown the way `substituteValuesInMarkdown` does: fences, then `$$…$$` / `$…$`. */
export function spans(md: string): Span[] {
  const out: Span[] = [];
  let at = 0;
  md.split(FENCE).forEach((chunk, i) => {
    if (i % 2 === 1) out.push({ kind: "code", text: chunk, at });
    else {
      let inner = at;
      chunk.split(MATH).forEach((seg, j) => {
        out.push({ kind: j % 2 === 1 ? "math" : "prose", text: seg, at: inner });
        inner += seg.length;
      });
    }
    at += chunk.length;
  });
  return out;
}

/** What the site renderer makes of the block's Markdown, before KaTeX. */
export function renderedMarkdown(md: string): string {
  return substituteValuesInMarkdown(resolveLiquidValues(md));
}

function registryConfigured(): boolean {
  try {
    getValueRegistry();
    return true;
  } catch {
    return false;
  }
}

const result = (hits: CheckerHit[], notes?: string): CheckerResult =>
  hits.length ? { result: "fail", hits, ...(notes ? { notes } : {}) } : { result: "pass", hits, ...(notes ? { notes } : {}) };

const hit = (file: string, src: string, at: number, text: string): CheckerHit => ({
  file,
  line: lineAt(src, at),
  text: text.replace(/\s+/g, " ").trim().slice(0, 200),
});

// ── render-value-resolves ────────────────────────────────────────

const UNRESOLVED = /:val\[[A-Za-z0-9_]+\]|⟦unresolved: [^⟧]*⟧|\[TODO [A-Za-z0-9_]+\]/g;

export function checkRenderValueResolves(p: CheckerPaths): CheckerResult {
  const md = readMd(p.md);
  if (md === undefined) return { result: "n/a", hits: [] };
  if (!md.includes(":val[") && !md.includes("{{")) return { result: "pass", hits: [] };
  const file = p.md!;
  if (md.includes(":val[") && !registryConfigured()) {
    const hits = [...md.matchAll(VAL)].map((m) => hit(file, md, m.index!, `${m[0]} — no value registry is configured, so the renderer prints this token raw`));
    return result(hits, "no value registry configured: the content repository's preload (configureValueRegistry) did not run");
  }
  const out = renderedMarkdown(md);
  // Offsets in the output do not map to the source; report the source line of the same token when there is one.
  const hits = [...out.matchAll(UNRESOLVED)].map((m) => {
    const name = m[0].match(/[A-Za-z0-9_]+(?=\]|$)/)?.[0] ?? m[0];
    const srcAt = md.indexOf(name);
    return hit(file, md, srcAt >= 0 ? srcAt : 0, `renders as ${m[0]}`);
  });
  return result(hits);
}

// ── render-value-outside-math ────────────────────────────────────

export function checkRenderValueOutsideMath(p: CheckerPaths): CheckerResult {
  const md = readMd(p.md);
  if (md === undefined) return { result: "n/a", hits: [] };
  if (!md.includes(":val[")) return { result: "pass", hits: [] };
  const hits: CheckerHit[] = [];
  for (const s of spans(md)) {
    if (s.kind !== "math") continue;
    for (const m of s.text.matchAll(VAL)) hits.push(hit(p.md!, md, s.at + m.index!, `${m[0]} inside math: ${s.text}`));
  }
  return result(hits);
}

// ── render-tex-outside-math ──────────────────────────────────────

/** Control words a renderer turns into something else in prose. */
const PROSE_TEX_OK = new Set(["cite", "citep", "citet", "citealp", "ref", "eqref"]);
const CONTROL_WORD = /(?<!\\)\\([A-Za-z]+)/g;

export function checkRenderTexOutsideMath(p: CheckerPaths): CheckerResult {
  const md = readMd(p.md);
  if (md === undefined) return { result: "n/a", hits: [] };
  if (!md.includes("\\")) return { result: "pass", hits: [] };
  // After the site's rewrites: `\text{boson $\oplus$ fermion}` is math there.
  const out = siteTexRewrites(renderedMarkdown(md));
  const hits: CheckerHit[] = [];
  for (const s of spans(out)) {
    if (s.kind !== "prose") continue;
    // Inline code and HTML comments are not prose a reader sees as text.
    // A citation's optional argument (`\cite[\S 3]{key}`) goes with the citation.
    const blank = (m: string) => " ".repeat(m.length);
    const text = s.text
      .replace(/`[^`\n]*`/g, blank)
      .replace(/<!--[\s\S]*?-->/g, blank)
      .replace(/\\(?:cite[pt]?|citealp)(?:\[[^\]]*\])*\{[^}]*\}/g, blank);
    for (const m of text.matchAll(CONTROL_WORD)) {
      if (PROSE_TEX_OK.has(m[1]!)) continue;
      const near = text.slice(Math.max(0, m.index! - 40), m.index! + 60);
      const srcAt = md.indexOf(near.trim().slice(0, 30));
      hits.push(hit(p.md!, md, srcAt >= 0 ? srcAt : 0, `\\${m[1]} outside math: …${near}…`));
    }
  }
  return result(hits);
}

// ── render-math-parses ───────────────────────────────────────────

type Katex = { renderToString: (tex: string, opts: Record<string, unknown>) => string };
let katexMod: Katex | null | undefined;
function katex(): Katex | null {
  if (katexMod !== undefined) return katexMod;
  try {
    katexMod = createRequire(import.meta.url)("katex") as Katex;
  } catch {
    katexMod = null;
  }
  return katexMod;
}

/**
 * The two rewrites the document site makes before KaTeX sees a span
 * (folio-assistant-core `build-document-site.ts`, `texInMarkdown`), so this
 * check does not fail what the page renders: `\text{$n$-body}` becomes
 * `\text{\(n\)-body}`, and mathtools' `psmallmatrix` becomes `smallmatrix`
 * in parentheses.
 */
function siteTexRewrites(md: string): string {
  return md
    .replace(/\\text\{([^{}]*)\}/g, (m, body: string) => {
      if (!body.includes("$")) return m;
      let open = true;
      return `\\text{${body.replace(/\$/g, () => ((open = !open) ? "\\)" : "\\("))}}`;
    })
    .replace(/\\begin\{psmallmatrix\}/g, "\\left(\\begin{smallmatrix}")
    .replace(/\\end\{psmallmatrix\}/g, "\\end{smallmatrix}\\right)");
}

export function checkRenderMathParses(p: CheckerPaths): CheckerResult {
  const md = readMd(p.md);
  if (md === undefined) return { result: "n/a", hits: [] };
  if (!md.includes("$")) return { result: "pass", hits: [] };
  const k = katex();
  if (!k) return { result: "n/a", hits: [], notes: "katex is not installed here, so math was not parsed" };
  const out = siteTexRewrites(renderedMarkdown(md));
  const hits: CheckerHit[] = [];
  for (const s of spans(out)) {
    if (s.kind !== "math") continue;
    const display = s.text.startsWith("$$");
    const tex = display ? s.text.slice(2, -2) : s.text.slice(1, -1);
    try {
      k.renderToString(tex, { throwOnError: true, displayMode: display, strict: "ignore" });
    } catch (e) {
      const msg = (e as Error).message;
      if (/Undefined control sequence/.test(msg)) continue;
      const srcAt = md.indexOf(tex.slice(0, 30));
      hits.push(hit(p.md!, md, srcAt >= 0 ? srcAt : 0, `${msg.slice(0, 100)} — in: ${tex.slice(0, 80)}`));
    }
  }
  return result(hits);
}

// ── render-kind-label-once ───────────────────────────────────────

/**
 * The block's kind, from its manifest: the builder it is made with
 * (`export default conjecture({`), else a top-level `kind:` field. A nested
 * `kind:` (an authorNote's `kind: "status"`) is not the block's.
 */
export function blockKind(tsSrc: string): string | undefined {
  const builder = tsSrc.match(/export\s+default\s+([a-z][A-Za-z]*)\s*\(/)?.[1];
  if (builder && builder !== "defineBlock") return builder.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
  return tsSrc.match(/^ {2}kind:\s*["']([a-z][a-z-]*)["']/m)?.[1];
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The body opens with `label` as a lead-in: `**Label.**`, `*Label.*`, `_Label._`, `Label.` or `Label:`. */
export function opensWithLabel(md: string, label: string): RegExpMatchArray | null {
  const l = escapeRe(label);
  return md.trimStart().match(new RegExp(`^(?:\\*\\*|\\*|__|_)?${l}(?:\\s*\\([^)]*\\))?[.:](?:\\*\\*|\\*|__|_)?(?=\\s|$)|^(?:\\*\\*|\\*|__|_)${l}(?:\\*\\*|\\*|__|_)[.:]?(?=\\s|$)`, "i"));
}

export function checkRenderKindLabelOnce(p: CheckerPaths): CheckerResult {
  const md = readMd(p.md);
  const kind = p.ts && existsSync(p.ts) ? blockKind(readFileSync(p.ts, "utf-8")) : undefined;
  if (md === undefined || !kind) return { result: "n/a", hits: [] };
  const label = kindHeading(kind, "en");
  if (!label) return { result: "pass", hits: [] };
  const m = opensWithLabel(md, label);
  if (!m) return { result: "pass", hits: [] };
  const at = md.length - md.trimStart().length;
  return result([hit(p.md!, md, at, `body opens with "${m[0]}", and the ${kind} heading already says "${label}"`)]);
}
