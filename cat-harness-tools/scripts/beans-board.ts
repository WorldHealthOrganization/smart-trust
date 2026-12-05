#!/usr/bin/env bun
/**
 * The bean work-plan board ("Plans and work") for ANY checkout, as a
 * standalone page in that checkout's own published site.
 *
 * ## Why this exists
 *
 * `gen-docs-pages.ts` + `state-visualizer.ts` draw the board for a platform
 * layer, as a themed page on that layer's Jekyll site. A folio (qou) keeps its
 * own bean store and publishes its own site, which is not a Jekyll site, so
 * neither generator reaches it. This draws the SAME board there:
 *
 * - the data is `lib/bean-index.ts`, the projection `gen-docs-pages.ts` uses,
 *   so the two boards cannot disagree about what the work plan holds;
 * - the renderer is the harness's own `kg-render.js` + `work-plan.js` +
 *   `work-plan.css`, inlined byte for byte (the same files the docs site
 *   serves), so there is one board, not a copy of one.
 *
 * Output, in `--out`:
 *
 * ```
 * index.html    the page: `<div data-fa-workplan data-fa-workplan-only="beans">`
 * index.json    folio-bean-index/v1, fetched by the page (relative URL)
 * <id>/index.html      ONE bean, rendered: its own IRI, `<board>/<id>/`
 * <id>/index.jsonld    the same bean as a JSON-LD node whose `@id` is that IRI
 * ```
 *
 * ## Every bean has its own IRI
 *
 * Owner, 2026-11-29: *"beans need their own IRI and rendering in KG (and
 * linked from beans page)"*, and *"not ? , not #, proper IRI for bean"*. A
 * `?q=` search or a `#` fragment names a VIEW of the board, not the bean. So
 * each bean is a path, `<board>/<id>/`, serving a page that renders it with no
 * script, and a JSON-LD node naming the same IRI. The node's `@id` is the
 * relative `./`, which resolves to that path whether it is read from the
 * page's embedded block or from `index.jsonld` beside it, so no site address
 * has to be passed in. Each item of `index.json` carries `page: "<id>/"`, and
 * `work-plan.js` links a bean there when it is present.
 *
 * The page carries no navbar of its own: a folio's publish rails every
 * standalone page (`rail-standalone-pages.ts --foreign-site`).
 *
 * It does NOT open from `file://` (the data is fetched); over any HTTP root it
 * works with no configuration, because the data path is relative.
 *
 * A checkout with no mounted bean store is an ERROR (exit 3), never an empty
 * board: "no store" and "a store with nothing in it" are opposite facts.
 *
 * Usage:
 *   bun run cat-harness-tools/scripts/beans-board.ts --repo <checkout> --out <site>/beans \
 *     [--harness <cat-harness dir>] [--repo-web https://github.com/<o>/<r>] \
 *     [--title "<heading>"]
 *
 * @module scripts/beans-board
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { remark } from "remark";
import remarkGfm from "remark-gfm";
import remarkHtml from "remark-html";
import { join, resolve } from "node:path";

import { detectRepoUrl } from "../src/core/git-refs.js";
import { readBeans } from "./beans.js";
import { beanIndexOf } from "./lib/bean-index.ts";
import { siteDirFor, siteFileFor } from "../schemas/kg/cat-harness.ts";
import { HARNESS_ROOT } from "./lib/roots.ts";

/** One `--flag value` (or `--flag=value`) from argv. */
function arg(name: string): string | undefined {
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === `--${name}`) return argv[i + 1];
    if (argv[i].startsWith(`--${name}=`)) return argv[i].slice(name.length + 3);
  }
  return undefined;
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** A script or stylesheet body, safe inside its element. */
function inlineSafe(body: string, tag: "script" | "style"): string {
  return body.replace(new RegExp(`</${tag}`, "gi"), `<\\/${tag}`);
}

/**
 * The type-scale tokens `work-plan.css` names, from the site chrome's own
 * stylesheet: the `:root { … }` block that declares `--fa-text-xs` (it holds
 * the font stacks too). Read, not restated, so the board here and on the docs
 * site use one scale. The stylesheet has many `:root` blocks; the first is the
 * navbar's, which is why this matches on the token rather than the position.
 */
function tokenBlock(harness: string): string {
  const css = readFileSync(join(harness, siteFileFor(harness, "assets/css/docs-ui.css")), "utf8");
  const m = [...css.matchAll(/:root\s*\{[^}]*\}/g)].find((b) => b[0].includes("--fa-text-xs:"));
  if (!m) throw new Error("beans-board: site-chrome/assets/css/docs-ui.css carries no :root block declaring --fa-text-xs");
  return m[0];
}

/**
 * Shared standalone page ground tokens so both `/beans/` and `/beans/<id>/`
 * render on the same dark/light surface system (`data-fa-scheme` and
 * `prefers-color-scheme`) with >= 4.5:1 text contrast in both schemes.
 */
const STANDALONE_SHELL_CSS = `
:root {
  --bb-ground: #121211;
  --bb-ink: #ffffff;
  --bb-ink-2: #c3c2b7;
  --bb-muted: #9a9890;
}
:root[data-fa-scheme="light"] {
  --bb-ground: #f4f4f0;
  --bb-ink: #0b0b0b;
  --bb-ink-2: #4a4946;
  --bb-muted: #64635e;
}
@media (prefers-color-scheme: light) {
  :root:not([data-fa-scheme="dark"]) {
    --bb-ground: #f4f4f0;
    --bb-ink: #0b0b0b;
    --bb-ink-2: #4a4946;
    --bb-muted: #64635e;
  }
}
body {
  margin: 0;
  padding: 1.25rem 1.5rem 3.5rem;
  font-family: var(--fa-font-sans);
  background: var(--bb-ground);
  color: var(--bb-ink);
}
.bb-shell {
  max-width: 72rem;
  margin: 0 auto;
}
.bb-head h1 {
  font-size: var(--fa-text-xl);
  line-height: 1.25;
  margin: 0.45rem 0 0.35rem;
  color: var(--bb-ink);
}
.bb-head p {
  font-size: var(--fa-text-sm);
  margin: 0 0 1rem;
  color: var(--bb-ink-2);
}
.bb-head a {
  color: var(--bb-ink);
  text-decoration: underline;
  text-underline-offset: 0.15em;
}
`;

/** The page. Everything it runs is inlined; only the data is fetched. */
export function boardPage(opts: { title: string; repoWeb: string; harness: string }): string {
  const asset = (p: string) => readFileSync(join(opts.harness, siteDirFor(opts.harness), "assets", p), "utf8");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(opts.title)}</title>
<meta name="fa-beans-src" content="index.json">
<style>
${inlineSafe(tokenBlock(opts.harness), "style")}
${STANDALONE_SHELL_CSS}
</style>
<style>
${inlineSafe(asset("css/work-plan.css"), "style")}
</style>
</head>
<body>
<div class="bb-shell">
<header class="bb-head">
<h1>${esc(opts.title)}</h1>
<p>The bean work plan of <a href="${esc(opts.repoWeb)}">${esc(opts.repoWeb.replace(/^https:\/\/github\.com\//, ""))}</a>.
Each bean links to its own page and its file on the branch that keeps the store.</p>
</header>
<div class="fa-workplan" data-fa-workplan data-fa-workplan-only="beans">
  <p class="fa-workplan-fallback">This view needs JavaScript. The data is
  <a href="index.json">a plain JSON file</a>.</p>
</div>
</div>
<script>
${inlineSafe(asset("js/kg-render.js"), "script")}
</script>
<script>
${inlineSafe(asset("js/work-plan.js"), "script")}
</script>
</body>
</html>
`;
}

/** One bean's fields, as `beanPage` reads them. */
export interface BeanPageInput {
  id: string;
  title: string;
  status: string;
  type: string;
  priority: string;
  parent: string;
  blocking: string[];
  blockedBy: string[];
  createdAt?: string;
  updatedAt?: string;
  /** The bean's Markdown body. */
  body: string;
  /** Where the bean's file is on the forge, or undefined. */
  source?: string;
  edit?: string;
}

/** Summary metadata of a neighbour bean (parent, child, blocker, or blocked). */
export interface BeanSummaryMeta {
  title: string;
  status?: string;
  type?: string;
  priority?: string;
}

/** The DCMI and schema.org terms a bean node uses. Standard terms only. */
const BEAN_CONTEXT = {
  dcterms: "http://purl.org/dc/terms/",
  schema: "https://schema.org/",
} as const;

/**
 * A bean as a JSON-LD node. `@id` is `./` (see the module note), and every
 * other bean it names is `../<id>/`, the sibling IRI.
 */
export function beanNode(b: BeanPageInput, title: (id: string) => string | undefined): Record<string, unknown> {
  const ref = (id: string) => ({ "@id": `../${id}/`, "dcterms:identifier": id, ...(title(id) ? { "dcterms:title": title(id) } : {}) });
  return {
    "@context": BEAN_CONTEXT,
    "@id": "./",
    "@type": "schema:CreativeWork",
    "dcterms:identifier": b.id,
    "dcterms:title": b.title,
    "schema:additionalType": b.type,
    "schema:creativeWorkStatus": b.status,
    ...(b.priority ? { "schema:keywords": `priority:${b.priority}` } : {}),
    ...(b.createdAt ? { "dcterms:created": b.createdAt } : {}),
    ...(b.updatedAt ? { "dcterms:modified": b.updatedAt } : {}),
    ...(b.parent ? { "dcterms:isPartOf": ref(b.parent) } : {}),
    ...(b.blockedBy.length ? { "dcterms:requires": b.blockedBy.map(ref) } : {}),
    ...(b.blocking.length ? { "dcterms:isRequiredBy": b.blocking.map(ref) } : {}),
    ...(b.source ? { "dcterms:source": { "@id": b.source } } : {}),
    "dcterms:description": b.body.trim(),
  };
}

const PREVIEW_LIMIT = 4;
const TYPE_DISPLAY: Record<string, string> = { task: "story", plan: "work plan" };
const STATUS_RANK: Record<string, number> = { "in-progress": 0, todo: 1, draft: 2, completed: 3, scrapped: 4 };
const TYPE_RANK: Record<string, number> = { milestone: 0, epic: 1, feature: 2, task: 3, bug: 3 };

function displayType(t: string): string {
  return TYPE_DISPLAY[t] ?? (t || "item");
}

function displayStatus(s: string): string {
  return s === "in-progress" ? "in progress" : (s || "unknown");
}

function formatStamp(iso: string | undefined): string {
  if (!iso) return "—";
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(iso);
  return m ? `<time datetime="${esc(iso)}">${esc(m[1])} ${esc(m[2])} UTC</time>` : esc(iso);
}

const LOG_PARA_RE = /^(?:\*\*(?:Progress|Handover|Status)\s+update\b|(?:Progress|Handover|Status)\s+update\s*\(|-\s+\*\*\d{4}-\d{2}-\d{2}T)/i;

/**
 * Separate trailing append-only progress/handover paragraphs from the authored
 * specification body so a long epic's prose stays scannable while every log
 * entry remains accessible right below it.
 */
function splitTrailingLogs(raw: string): { mainMd: string; logsMd: string[] } {
  const trimmed = raw.trim();
  if (!trimmed) return { mainMd: "", logsMd: [] };
  const blocks = trimmed.split(/\n{2,}/);
  let cut = blocks.length;
  while (cut > 0) {
    const cand = blocks[cut - 1]!.trim();
    if (!cand || cand.startsWith("#") || cand.startsWith("```") || !LOG_PARA_RE.test(cand)) break;
    cut--;
  }
  return {
    mainMd: blocks.slice(0, cut).join("\n\n"),
    logsMd: blocks.slice(cut),
  };
}

/**
 * What a bean body may link to, so a reference written as plain text or code
 * (`qou-ijm3`, `PR #10843`, `bef0fa0fc2de`, `QOU/Foo/Bar.lean`) is a link on
 * the rendered page. Owner, 2026-12-04: *"links to bean should be clickable"*.
 */
export interface BodyLinkContext {
  /** The page of a bean in this store, relative to the page being drawn, or undefined. */
  bean: (id: string) => string | undefined;
  /** The forge address of the repository the beans are about (`https://github.com/<o>/<r>`). */
  repoWeb?: string;
  /** A repository path (exact, or a unique suffix) resolved to its forge address, or undefined. */
  file?: (path: string) => string | undefined;
}

/** A bean id's shape. Only ids the store holds are linked, so a citation key never is. */
const BEAN_ID_RE = /\b[a-z][a-z0-9]*-[a-z0-9]{3,8}\b/g;
/**
 * A pull-request or issue reference: `PR #12`, `PR 1234`, `issue #12`, `#12`, `o/r#12`.
 * Two digits at least for a bare `#n`, so a heading-like `#1` is left alone.
 */
const FORGE_REF_RE =
  /\b([A-Za-z0-9-]+\/[A-Za-z0-9._-]+)#(\d+)\b|\b(PRs?|[Pp]ull request|[Ii]ssues?|[Cc]loses|[Ff]ixes|[Rr]esolves)\s+#?(\d{2,})\b|(?<![\w/&#])#(\d{2,})\b/g;
const SHA_RE = /^[0-9a-f]{7,40}$/;
const PATH_RE = /^\.?\/?([\w.@+-]+(?:\/[\w.@+-]+)*?)\/?(?::(\d+)(?:-\d+)?)?$/;

type MdNode = { type: string; value?: string; url?: string; title?: null; children?: MdNode[] };

/** The URL one whole reference resolves to, or undefined. */
function refUrl(text: string, ctx: BodyLinkContext, code: boolean): string | undefined {
  const t = text.trim();
  const page = ctx.bean(t);
  if (page) return page;
  if (ctx.repoWeb) {
    FORGE_REF_RE.lastIndex = 0;
    const m = FORGE_REF_RE.exec(t);
    if (m && m.index === 0 && m[0].length === t.length) return forgeUrl(m, ctx.repoWeb);
    if (code && SHA_RE.test(t) && /\d/.test(t) && /[a-f]/.test(t)) return `${ctx.repoWeb}/commit/${t}`;
  }
  if (code && ctx.file) {
    const p = PATH_RE.exec(t);
    // A bare name (`ACCURACY.md`) resolves only as an exact root path, never by suffix.
    if (p && (p[1]!.includes("/") || /\.[A-Za-z0-9]+$/.test(p[1]!))) {
      const u = ctx.file(p[1]!);
      if (u) return p[2] ? `${u}#L${p[2]}` : u;
    }
  }
  return undefined;
}

function forgeUrl(m: RegExpExecArray, repoWeb: string): string {
  if (m[1]) return `https://github.com/${m[1]}/issues/${m[2]}`;
  if (m[4]) return `${repoWeb}/${/^p/i.test(m[3]!) ? "pull" : "issues"}/${m[4]}`;
  return `${repoWeb}/issues/${m[5]}`;
}

/** A text node split into text and links at every bean id and forge reference. */
function linkText(value: string, ctx: BodyLinkContext): MdNode[] {
  const hits: { start: number; end: number; url: string }[] = [];
  for (const m of value.matchAll(BEAN_ID_RE)) {
    const page = ctx.bean(m[0]);
    if (page) hits.push({ start: m.index!, end: m.index! + m[0].length, url: page });
  }
  if (ctx.repoWeb) {
    for (const m of value.matchAll(FORGE_REF_RE)) {
      hits.push({ start: m.index!, end: m.index! + m[0].length, url: forgeUrl(m as RegExpExecArray, ctx.repoWeb) });
    }
  }
  if (hits.length === 0) return [{ type: "text", value }];
  hits.sort((a, b) => a.start - b.start || b.end - a.end);
  const out: MdNode[] = [];
  let at = 0;
  for (const h of hits) {
    if (h.start < at) continue;
    if (h.start > at) out.push({ type: "text", value: value.slice(at, h.start) });
    out.push({ type: "link", url: h.url, title: null, children: [{ type: "text", value: value.slice(h.start, h.end) }] });
    at = h.end;
  }
  if (at < value.length) out.push({ type: "text", value: value.slice(at) });
  return out;
}

/** The remark transform: link references in text and inline code, never inside a link. */
function linkReferences(ctx: BodyLinkContext) {
  const walk = (node: MdNode): void => {
    if (!node.children || node.type === "link" || node.type === "linkReference") return;
    const next: MdNode[] = [];
    for (const c of node.children) {
      if (c.type === "text") next.push(...linkText(c.value ?? "", ctx));
      else if (c.type === "inlineCode") {
        const url = refUrl(c.value ?? "", ctx, true);
        next.push(url ? { type: "link", url, title: null, children: [c] } : c);
      } else {
        walk(c);
        next.push(c);
      }
    }
    node.children = next;
  };
  return () => (tree: MdNode) => walk(tree);
}

function renderMarkdown(md: string, links?: BodyLinkContext): string {
  if (!md.trim()) return "";
  let p = remark().use(remarkGfm);
  if (links) p = p.use(linkReferences(links));
  return String(p.use(remarkHtml, { sanitize: true }).processSync(md));
}

/**
 * A resolver from a repository path to its forge address, over the files git
 * tracks in `repo`. An exact path wins; otherwise a path is resolved only when
 * exactly one tracked file ends with it (`QOU/Foo.lean` under a Lake root).
 */
export function fileResolver(repo: string, repoWeb: string): ((path: string) => string | undefined) | undefined {
  const r = spawnSync("git", ["-C", repo, "ls-files", "-z"], { encoding: "utf8", maxBuffer: 1 << 28 });
  if (r.status !== 0 || !r.stdout) return undefined;
  const files = r.stdout.split("\0").filter(Boolean);
  const exact = new Set(files);
  const dirs = new Set<string>();
  const byBase = new Map<string, string[]>();
  for (const f of files) {
    const base = f.slice(f.lastIndexOf("/") + 1);
    byBase.set(base, [...(byBase.get(base) ?? []), f]);
    for (let i = f.indexOf("/"); i > 0; i = f.indexOf("/", i + 1)) dirs.add(f.slice(0, i));
  }
  const url = (kind: string, p: string) => `${repoWeb}/${kind}/HEAD/${p.split("/").map(encodeURIComponent).join("/")}`;
  return (raw: string) => {
    const p = raw.replace(/\/$/, "");
    if (exact.has(p)) return url("blob", p);
    if (dirs.has(p)) return url("tree", p);
    if (!p.includes("/")) return undefined;
    const cands = (byBase.get(p.slice(p.lastIndexOf("/") + 1)) ?? []).filter((f) => f.endsWith(`/${p}`));
    return cands.length === 1 ? url("blob", cands[0]!) : undefined;
  };
}

const BEAN_PAGE_CSS = `
.bb-bean-view.fa-workplan {
  margin: 0;
}
.bb-breadcrumb {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
  font-size: var(--fa-text-xs);
  color: var(--fa-wp-ink-2);
  margin: 0 0 0.75rem;
}
.bb-breadcrumb a {
  color: var(--fa-wp-ink);
  text-decoration: underline;
  text-underline-offset: 0.15em;
  display: inline-flex;
  align-items: center;
  min-height: 24px;
}
.bb-breadcrumb-sep {
  color: var(--fa-wp-muted);
}
.bb-hero {
  margin-bottom: 1rem;
}
.bb-badges {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
  margin: 0 0 0.55rem;
}
.bb-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  padding: 0.18rem 0.6rem;
  border-radius: 999px;
  border: 1px solid var(--fa-wp-border);
  background: var(--fa-wp-track);
  color: var(--fa-wp-ink);
  font-size: var(--fa-text-xs);
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  line-height: 1.35;
}
.bb-pill.is-id {
  text-transform: none;
  letter-spacing: 0;
  font-family: var(--fa-font-mono, ui-monospace, monospace);
  font-weight: 500;
  background: transparent;
  color: var(--fa-wp-ink-2);
}
.bb-pill.is-status.is-in-progress {
  color: var(--fa-wp-series-text);
  border-color: var(--fa-wp-series);
  background: transparent;
}
.bb-pill.is-status.is-completed {
  color: var(--fa-wp-good-text);
  border-color: var(--fa-wp-good-text);
  background: transparent;
}
.bb-pill.is-priority.is-prio-critical {
  color: var(--fa-wp-critical-text);
  border-color: var(--fa-wp-critical-text);
  background: transparent;
}
.bb-pill.is-priority.is-prio-high {
  color: var(--fa-wp-warning-text);
  border-color: var(--fa-wp-warning-text);
  background: transparent;
}
.bb-hero h1 {
  font-size: var(--fa-text-xl);
  line-height: 1.3;
  margin: 0 0 0.65rem;
  color: var(--fa-wp-ink);
  overflow-wrap: anywhere;
}
.bb-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 1rem;
  padding-top: 0.55rem;
  border-top: 1px solid var(--fa-wp-border);
  font-size: var(--fa-text-xs);
  color: var(--fa-wp-ink-2);
}
.bb-stamps {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem 1rem;
}
.bb-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}
.bb-actions .fa-workplan-action {
  display: inline-flex;
  align-items: center;
  min-height: 28px;
  padding: 0.15rem 0.6rem;
}
.bb-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(18rem, 1fr));
  gap: 1rem;
  margin-bottom: 1rem;
}
.bb-meta {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--fa-text-sm);
}
.bb-meta tr + tr th,
.bb-meta tr + tr td {
  border-top: 1px solid var(--fa-wp-border);
}
.bb-meta th {
  text-align: left;
  padding: 0.42rem 0.9rem 0.42rem 0;
  vertical-align: top;
  font-weight: 600;
  font-size: var(--fa-text-xs);
  text-transform: uppercase;
  letter-spacing: 0.02em;
  color: var(--fa-wp-muted);
  white-space: nowrap;
  width: 6.5rem;
}
.bb-meta td {
  padding: 0.42rem 0;
  color: var(--fa-wp-ink);
  overflow-wrap: anywhere;
}
.bb-meta a,
.bb-rel-list a {
  color: var(--fa-wp-ink);
  text-decoration: underline;
  text-underline-offset: 0.15em;
}
.bb-meta code,
.bb-rel-list code {
  font-family: var(--fa-font-mono, ui-monospace, monospace);
  font-size: var(--fa-text-xs);
  color: var(--fa-wp-ink-2);
}
.bb-rel-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 0.25rem;
}
.bb-rel-row {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.35rem 0.5rem;
  padding: 0.2rem 0;
  font-size: var(--fa-text-sm);
  min-height: 24px;
}
.bb-rel-row a {
  display: inline-flex;
  align-items: center;
  min-height: 24px;
}
.bb-progress-wrap {
  margin: 0.6rem 0 0.85rem;
}
.bb-progress-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 0.5rem;
  margin-bottom: 0.3rem;
  font-size: var(--fa-text-xs);
  color: var(--fa-wp-ink-2);
}
/* Pure-CSS accessible "Show all N (+M more)" / "Show less" disclosure (zero JS). */
details.bb-more {
  display: flex;
  flex-direction: column;
  margin-top: 0.25rem;
}
details.bb-more > summary.bb-more-btn {
  order: 2;
  align-self: flex-start;
  list-style: none;
  display: inline-flex;
  align-items: center;
  min-height: 28px;
  margin-top: 0.45rem;
  padding: 0.2rem 0.65rem;
}
details.bb-more > summary.bb-more-btn::-webkit-details-marker {
  display: none;
}
details.bb-more[open] > summary.bb-more-btn .bb-more-closed {
  display: none;
}
details.bb-more:not([open]) > summary.bb-more-btn .bb-more-open {
  display: none;
}
details.bb-more > .bb-rel-list,
details.bb-more > .bb-log-list {
  order: 1;
}
.bb-body {
  line-height: 1.6;
  font-size: var(--fa-text-sm);
  color: var(--fa-wp-ink);
  overflow-wrap: anywhere;
}
.bb-body > :first-child { margin-top: 0; }
.bb-body > :last-child { margin-bottom: 0; }
.bb-body h1, .bb-body h2, .bb-body h3, .bb-body h4 {
  color: var(--fa-wp-ink);
  line-height: 1.3;
  margin: 1.35rem 0 0.5rem;
}
.bb-body h2 {
  font-size: var(--fa-text-base, 1rem);
  padding-bottom: 0.25rem;
  border-bottom: 1px solid var(--fa-wp-border);
}
.bb-body h3 { font-size: var(--fa-text-sm); }
.bb-body p, .bb-body ul, .bb-body ol, .bb-body blockquote, .bb-body pre, .bb-body table {
  margin: 0 0 0.85rem;
}
.bb-body ul, .bb-body ol { padding-left: 1.35rem; }
.bb-body li + li { margin-top: 0.25rem; }
.bb-body a {
  color: var(--fa-wp-ink);
  text-decoration: underline;
  text-underline-offset: 0.15em;
}
.bb-body code {
  font-family: var(--fa-font-mono, ui-monospace, monospace);
  font-size: 0.9em;
  background: var(--fa-wp-track);
  padding: 0.1rem 0.32rem;
  border-radius: 4px;
}
.bb-body pre {
  background: var(--fa-wp-track);
  border: 1px solid var(--fa-wp-border);
  border-radius: 6px;
  padding: 0.75rem 0.9rem;
  overflow-x: auto;
}
.bb-body pre code {
  background: none;
  padding: 0;
}
.bb-body blockquote {
  border-left: 3px solid var(--fa-wp-series);
  padding: 0.15rem 0 0.15rem 0.85rem;
  color: var(--fa-wp-ink-2);
}
.bb-body table {
  width: 100%;
  border-collapse: collapse;
  font-variant-numeric: tabular-nums;
  font-size: var(--fa-text-xs);
}
.bb-body th, .bb-body td {
  border: 1px solid var(--fa-wp-border);
  padding: 0.38rem 0.6rem;
  text-align: left;
}
.bb-body th {
  background: var(--fa-wp-track);
  font-weight: 600;
}
.bb-logs {
  margin-top: 1.25rem;
  padding-top: 1rem;
  border-top: 1px solid var(--fa-wp-border);
}
.bb-log-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 0.55rem;
}
.bb-log-item {
  border-left: 2px solid var(--fa-wp-border);
  padding: 0.25rem 0 0.25rem 0.75rem;
  color: var(--fa-wp-ink-2);
  font-size: var(--fa-text-xs);
}
.bb-log-item > :first-child { margin-top: 0; }
.bb-log-item > :last-child { margin-bottom: 0; }
`;

/** One bean's page: rendered with no script, and its JSON-LD node embedded. */
export function beanPage(
  b: BeanPageInput,
  opts: {
    boardTitle: string;
    harness: string;
    title: (id: string) => string | undefined;
    children: string[];
    lookup?: (id: string) => BeanSummaryMeta | undefined;
    /** The forge address, for `PR #n`, `#n` and commit links in the body. */
    repoWeb?: string;
    /** Resolves a repository path in the body to its forge address. */
    file?: (path: string) => string | undefined;
  },
): string {
  const asset = (p: string) => readFileSync(join(opts.harness, siteDirFor(opts.harness), "assets", p), "utf8");
  const metaOf = (id: string): BeanSummaryMeta | undefined => {
    if (opts.lookup) return opts.lookup(id);
    const t = opts.title(id);
    return t === undefined ? undefined : { title: t };
  };

  const linkInline = (id: string) => {
    const m = metaOf(id);
    return m === undefined
      ? `<code>${esc(id)}</code> (not in this store)`
      : `<a href="../${encodeURIComponent(id)}/">${esc(m.title)}</a> <a href="../${encodeURIComponent(id)}/"><code>${esc(id)}</code></a>`;
  };

  const relRow = (id: string, showType = false) => {
    const m = metaOf(id);
    if (m === undefined) {
      return `<li class="bb-rel-row"><code>${esc(id)}</code> (not in this store)</li>`;
    }
    const st = m.status
      ? `<span class="fa-workplan-bean-status is-${esc(m.status)}">${esc(displayStatus(m.status))}</span>`
      : "";
    const tp = showType && m.type
      ? `<span class="fa-workplan-tree-type is-${esc(m.type)}">${esc(displayType(m.type))}</span>`
      : "";
    const href = `../${encodeURIComponent(id)}/`;
    return `<li class="bb-rel-row">${tp}${st}<a href="${href}">${esc(m.title)}</a> <a href="${href}"><code>${esc(id)}</code></a></li>`;
  };

  const collapsibleRelList = (ids: string[], showType = false) => {
    if (ids.length === 0) return `<span class="fa-workplan-bean-empty">None</span>`;
    const head = ids.slice(0, PREVIEW_LIMIT).map((id) => relRow(id, showType)).join("");
    const tail = ids.slice(PREVIEW_LIMIT).map((id) => relRow(id, showType)).join("");
    if (!tail) return `<ul class="bb-rel-list">${head}</ul>`;
    const extra = ids.length - PREVIEW_LIMIT;
    return (
      `<ul class="bb-rel-list">${head}</ul>` +
      `<details class="bb-more">` +
      `<summary class="fa-workplan-action bb-more-btn">` +
      `<span class="bb-more-closed">Show all ${ids.length} (+${extra} more)</span>` +
      `<span class="bb-more-open">Show less</span>` +
      `</summary>` +
      `<ul class="bb-rel-list">${tail}</ul>` +
      `</details>`
    );
  };

  const sortedChildren = [...opts.children].sort((a, c) => {
    const ma = metaOf(a);
    const mc = metaOf(c);
    const sa = ma?.status !== undefined ? (STATUS_RANK[ma.status] ?? 5) : 5;
    const sc = mc?.status !== undefined ? (STATUS_RANK[mc.status] ?? 5) : 5;
    if (sa !== sc) return sa - sc;
    const ta = ma?.type !== undefined ? (TYPE_RANK[ma.type] ?? 4) : 4;
    const tc = mc?.type !== undefined ? (TYPE_RANK[mc.type] ?? 4) : 4;
    if (ta !== tc) return ta - tc;
    return a.localeCompare(c);
  });

  let childProgressHtml = "";
  if (sortedChildren.length > 0) {
    let closed = 0;
    let inProg = 0;
    let todo = 0;
    let knownStatus = 0;
    for (const cid of sortedChildren) {
      const st = metaOf(cid)?.status;
      if (!st) continue;
      knownStatus++;
      if (st === "completed" || st === "scrapped") closed++;
      else if (st === "in-progress") inProg++;
      else todo++;
    }
    if (knownStatus > 0) {
      const pct = Math.round((closed / sortedChildren.length) * 100);
      childProgressHtml =
        `<div class="bb-progress-wrap">` +
        `<div class="bb-progress-head">` +
        `<span>${closed} of ${sortedChildren.length} closed · ${inProg} in progress · ${todo} open</span>` +
        `<strong>${pct}%</strong>` +
        `</div>` +
        `<div class="fa-workplan-bar-track"><span class="fa-workplan-bar-fill" style="width:${Math.max(2, pct)}%"></span></div>` +
        `</div>`;
    }
  }

  const links: BodyLinkContext = {
    bean: (id) => (id === b.id ? "./" : metaOf(id) ? `../${encodeURIComponent(id)}/` : undefined),
    repoWeb: opts.repoWeb,
    file: opts.file,
  };
  const { mainMd, logsMd } = splitTrailingLogs(b.body);
  const mainBodyHtml = renderMarkdown(mainMd, links);
  let logsHtml = "";
  if (logsMd.length > 0) {
    const newestFirst = [...logsMd].reverse();
    const visibleLogs = newestFirst.slice(0, PREVIEW_LIMIT).map((m) => `<li class="bb-log-item">${renderMarkdown(m, links)}</li>`).join("");
    const olderLogs = newestFirst.slice(PREVIEW_LIMIT).map((m) => `<li class="bb-log-item">${renderMarkdown(m, links)}</li>`).join("");
    const extraLogs = newestFirst.length - PREVIEW_LIMIT;
    logsHtml =
      `<div class="bb-logs">` +
      `<h2 class="fa-workplan-panel-title">Progress &amp; handover log (${newestFirst.length})</h2>` +
      `<ul class="bb-log-list">${visibleLogs}</ul>` +
      (olderLogs
        ? `<details class="bb-more">` +
          `<summary class="fa-workplan-action bb-more-btn">` +
          `<span class="bb-more-closed">Show all ${newestFirst.length} log entries (+${extraLogs} more)</span>` +
          `<span class="bb-more-open">Show less</span>` +
          `</summary>` +
          `<ul class="bb-log-list">${olderLogs}</ul>` +
          `</details>`
        : "") +
      `</div>`;
  }

  const metaRows: [string, string][] = [
    ["Id", `<code>${esc(b.id)}</code>`],
    ["Status", esc(displayStatus(b.status))],
    ["Type", esc(displayType(b.type))],
    ["Priority", esc(b.priority || "—")],
    ["Part of", b.parent ? linkInline(b.parent) : "—"],
    ["Created", formatStamp(b.createdAt)],
    ["Updated", formatStamp(b.updatedAt)],
  ];

  const hasDeps = b.blockedBy.length > 0 || b.blocking.length > 0;
  const depRows: [string, string][] = [
    ["Blocked by", collapsibleRelList(b.blockedBy)],
    ["Blocks", collapsibleRelList(b.blocking)],
  ];

  const actions = [
    b.source ? `<a class="fa-workplan-action" href="${esc(b.source)}">Source</a>` : "",
    b.edit ? `<a class="fa-workplan-action" href="${esc(b.edit)}">Edit</a>` : "",
    `<a class="fa-workplan-action" href="index.jsonld">JSON-LD</a>`,
  ].filter(Boolean).join("");

  const parentCrumb = b.parent
    ? `<span class="bb-breadcrumb-sep" aria-hidden="true">/</span> <span>${linkInline(b.parent)}</span>`
    : "";

  const node = JSON.stringify(beanNode(b, opts.title), null, 2);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(b.title)} (${esc(b.id)})</title>
<link rel="alternate" type="application/ld+json" href="index.jsonld">
<script type="application/ld+json">
${inlineSafe(node, "script")}
</script>
<style>
${inlineSafe(tokenBlock(opts.harness), "style")}
${STANDALONE_SHELL_CSS}
</style>
<style>
${inlineSafe(asset("css/work-plan.css"), "style")}
${BEAN_PAGE_CSS}
</style>
</head>
<body>
<div class="bb-shell">
<main class="fa-workplan bb-bean-view">
<nav class="bb-breadcrumb" aria-label="Breadcrumb">
  <a href="../">${esc(opts.boardTitle)}</a>
  ${parentCrumb}
</nav>
<header class="fa-workplan-panel bb-hero">
  <div class="bb-badges">
    <span class="bb-pill is-id">${esc(b.id)}</span>
    <span class="bb-pill is-type is-${esc(b.type)}">${esc(displayType(b.type))}</span>
    <span class="bb-pill is-status is-${esc(b.status)}">${esc(displayStatus(b.status))}</span>
    ${b.priority ? `<span class="bb-pill is-priority is-prio-${esc(b.priority)}">priority: ${esc(b.priority)}</span>` : ""}
  </div>
  <h1>${esc(b.title)}</h1>
  <div class="bb-toolbar">
    <div class="bb-stamps">
      <span>Created ${formatStamp(b.createdAt)}</span>
      <span>Updated ${formatStamp(b.updatedAt)}</span>
    </div>
    <div class="bb-actions">${actions}</div>
  </div>
</header>
<div class="bb-grid">
  <section class="fa-workplan-panel" aria-label="Metadata">
    <h2 class="fa-workplan-panel-title">Details</h2>
    <table class="bb-meta"><tbody>
${metaRows.map(([k, v]) => `      <tr><th scope="row">${k}</th><td>${v}</td></tr>`).join("\n")}
    </tbody></table>
  </section>
  <section class="fa-workplan-panel" aria-label="Dependencies">
    <h2 class="fa-workplan-panel-title">Dependencies${hasDeps ? ` (${b.blockedBy.length + b.blocking.length})` : ""}</h2>
    <table class="bb-meta"><tbody>
${depRows.map(([k, v]) => `      <tr><th scope="row">${k}</th><td>${v}</td></tr>`).join("\n")}
    </tbody></table>
  </section>
</div>
${sortedChildren.length > 0 ? `<section class="fa-workplan-panel bb-hero" aria-label="Child work items">
  <h2 class="fa-workplan-panel-title">Contains — ${sortedChildren.length} work ${sortedChildren.length === 1 ? "item" : "items"}</h2>
  ${childProgressHtml}
  ${collapsibleRelList(sortedChildren, true)}
</section>` : ""}
<div class="fa-workplan-panel">
<section class="bb-body">
${mainBodyHtml || (!logsHtml ? `<p class="fa-workplan-empty">No description recorded.</p>` : "")}
${logsHtml}
</section>
</div>
</main>
</div>
</body>
</html>
`;
}

function main(): void {
  const repo = resolve(arg("repo") ?? process.cwd());
  const out = arg("out");
  if (!out) {
    console.error("beans-board: --out <dir> is required");
    process.exit(2);
  }
  const harness = resolve(arg("harness") ?? HARNESS_ROOT);
  const repoWeb = arg("repo-web") ?? detectRepoUrl(repo);
  if (!repoWeb) {
    console.error(`beans-board: cannot tell ${repo}'s forge address; pass --repo-web`);
    process.exit(2);
  }
  const beans = readBeans(repo);
  if (beans === null) {
    console.error(`beans-board: ${repo} has no bean store (mount it with state-mount.ts first); no board written`);
    process.exit(3);
  }
  const index = beanIndexOf(beans, { repoRoot: repo, repoWeb });
  const boardTitle = arg("title") ?? "Plans and work";
  const doc = index.document as {
    fileWeb: string;
    fileRef: string;
    items: (Omit<BeanPageInput, "body" | "source" | "edit"> & { file: string; page?: string })[];
    plan?: { milestones?: { id: string; page?: string }[] };
  };
  // Each bean's IRI, relative to the index, so the board links it.
  for (const it of doc.items) it.page = `${encodeURIComponent(it.id)}/`;
  for (const m of doc.plan?.milestones ?? []) m.page = `${encodeURIComponent(m.id)}/`;
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "index.json"), JSON.stringify(index.document, null, 2) + "\n");
  writeFileSync(join(out, "index.html"), boardPage({ title: boardTitle, repoWeb, harness }));
  const titles = new Map(doc.items.map((i) => [i.id, i.title]));
  const summaries = new Map<string, BeanSummaryMeta>(
    doc.items.map((i) => [i.id, { title: i.title, status: i.status, type: i.type, priority: i.priority }]),
  );
  const bodies = new Map(index.beans.map((b) => [b.id, b.body]));
  const children = new Map<string, string[]>();
  for (const i of doc.items) if (i.parent) children.set(i.parent, [...(children.get(i.parent) ?? []), i.id]);
  const forge = (verb: string, file: string) =>
    `${doc.fileWeb}/${verb}/${encodeURI(doc.fileRef)}/${file.split("/").map(encodeURIComponent).join("/")}`;
  // The repository the beans are about, for PR, issue, commit and path links.
  const repoWebBase = repoWeb.replace(/\.git$/, "").replace(/\/$/, "");
  const files = fileResolver(repo, repoWebBase);
  for (const it of doc.items) {
    const b: BeanPageInput = {
      ...it,
      body: bodies.get(it.id) ?? "",
      source: doc.fileWeb && it.file ? forge("blob", it.file) : undefined,
      edit: doc.fileWeb && it.file ? forge("edit", it.file) : undefined,
    };
    const dir = join(out, it.id);
    mkdirSync(dir, { recursive: true });
    writeFileSync(
      join(dir, "index.html"),
      beanPage(b, {
        boardTitle,
        harness,
        title: (id) => titles.get(id),
        lookup: (id) => summaries.get(id),
        children: children.get(it.id) ?? [],
        repoWeb: repoWebBase,
        file: files,
      }),
    );
    writeFileSync(join(dir, "index.jsonld"), JSON.stringify(beanNode(b, (id) => titles.get(id)), null, 2) + "\n");
  }
  const open = beans.filter((b) => b.status === "todo" || b.status === "in-progress" || b.status === "draft").length;
  console.log(
    `beans-board: ${beans.length} bean(s) (${open} open), ${index.edges.length} block edge(s) -> ${join(out, "index.html")}`,
  );
}

if (import.meta.main) main();
