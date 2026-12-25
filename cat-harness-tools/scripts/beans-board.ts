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
 *     [--title "<heading>"] [--inline-bodies]
 *
 * ## Bean pages are THIN (owner, 2026-12-13)
 *
 * A bean page carries its identity, title, status, relations and a one-line
 * description, and nothing else: it LINKS one shared stylesheet and one shared
 * script (`assets/bean-page.css`, `assets/bean-page.js`), and the script
 * fetches the bean's file from `raw.githubusercontent.com` and renders the
 * body with `lib/bean-body.ts`, the renderer a full page uses. So an edited
 * bean shows its new text with no republish (owner: *"only need republish for
 * new beans/bean stats.. updated beans automatic refresh"*), and the board no
 * longer repeats a 33 KB stylesheet and the bean's body on each of thousands
 * of pages. `refs.json` tells the script which ids are beans and which paths
 * resolve. A store that is not on github.com, or `--inline-bodies`, gets the
 * full self-contained pages.
 *
 * @module scripts/beans-board
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { detectRepoUrl } from "../src/core/git-refs.js";
import { readBeans } from "./beans.js";
import { beanIndexOf } from "./lib/bean-index.ts";
import { PREVIEW_LIMIT, beanBodySectionHtml, renderMarkdown, type BodyLinkContext } from "./lib/bean-body.ts";
import { NAVBAR_LINKED } from "./lib/harness-rail.ts";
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

export type { BodyLinkContext };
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
/**
 * Where a thin bean page gets what it does not carry. All four are URLs the
 * page uses as written: `rawUrl` absolute (the forge), the rest relative to
 * the page.
 */
export interface BeanShell {
  /** The bean's file as plain text, e.g. `https://raw.githubusercontent.com/<o>/<r>/<ref>/<file>`. */
  rawUrl: string;
  /** The one shared stylesheet ({@link beanPageCss}). */
  cssHref: string;
  /** The one shared script (`lib/bean-page-client.ts`, bundled). */
  scriptHref: string;
  /** The board's reference table ({@link BeanRefs}): which ids are beans, which paths resolve. */
  refsHref: string;
  /** The forge address of the repository the beans are about, for `PR #n` and commit links. */
  repoWeb?: string;
}

/**
 * The board's reference table, one file for every thin page: the bean ids the
 * store holds, and every repository path a bean body names that resolved to a
 * forge address when the board was built. A `files` value under the board's
 * forge address is written relative to it (`blob/HEAD/<path>`); an absolute
 * URL is used as it is.
 */
export interface BeanRefs {
  $schema: "folio-bean-refs/v1";
  beans: string[];
  files: Record<string, string>;
}

/**
 * A thin page's JSON-LD: the node's IDENTITY only (thin-page rule, "link,
 * don't embed"). The whole node, body and relations, is `index.jsonld`.
 */
export function beanStub(b: BeanPageInput): Record<string, unknown> {
  return {
    "@context": BEAN_CONTEXT,
    "@id": "./",
    "@type": "schema:CreativeWork",
    "dcterms:identifier": b.id,
    "dcterms:title": b.title,
    "schema:additionalType": b.type,
    "schema:creativeWorkStatus": b.status,
  };
}

/** One line of the body's prose, for `<meta name="description">`, at most 200 characters. */
export function beanDescription(b: BeanPageInput): string {
  const text = b.body
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[`*_>#|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const lead = `${displayType(b.type)}, ${displayStatus(b.status)}.`;
  const out = text ? `${lead} ${text}` : `${lead} ${b.title}`;
  return out.length > 200 ? `${out.slice(0, 199).replace(/\s+\S*$/, "")}…` : out;
}

/** A thin page's body section: empty, named, and filled by the shared script. */
function shellBody(b: BeanPageInput, sh: BeanShell): string {
  const file = b.source ? `<a href="${esc(b.source)}">its file on GitHub</a>` : `<a href="${esc(sh.rawUrl)}">its file</a>`;
  return `<section class="bb-body" aria-live="polite" data-bb-id="${esc(b.id)}" data-bb-src="${esc(sh.rawUrl)}" data-bb-refs="${esc(sh.refsHref)}"${
    sh.repoWeb ? ` data-bb-repo-web="${esc(sh.repoWeb)}"` : ""
  }>
<p class="fa-workplan-empty bb-loading">Loading the bean's text from ${file}.</p>
<noscript><p>This page loads the bean's text with JavaScript. Read it in ${file}, or as <a href="index.jsonld">JSON-LD</a>.</p></noscript>
</section>`;
}

/** The one stylesheet every thin bean page links: what a full page inlines, once. */
export function beanPageCss(harness: string): string {
  const workPlan = readFileSync(join(harness, siteDirFor(harness), "assets", "css/work-plan.css"), "utf8");
  return `${tokenBlock(harness)}\n${STANDALONE_SHELL_CSS}\n${workPlan}\n${BEAN_PAGE_CSS}`;
}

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
    /**
     * Draw a THIN page (owner, 2026-12-13: "raw better... only need republish
     * for new beans/bean stats.. updated beans automatic refresh"): no body
     * and no stylesheet in the page. The body is fetched from the bean's file
     * on the forge and rendered by the shared script; the style is the shared
     * stylesheet. See {@link BeanShell}.
     */
    shell?: BeanShell;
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
  const bodyHtml = opts.shell ? "" : beanBodySectionHtml(b.body, links);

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

  const sh = opts.shell;
  const node = JSON.stringify(sh ? beanStub(b) : beanNode(b, opts.title), null, 2);
  const style = sh
    ? `<link rel="stylesheet" href="${esc(sh.cssHref)}">
<script src="${esc(sh.scriptHref)}" defer></script>`
    : `<style>
${inlineSafe(tokenBlock(opts.harness), "style")}
${STANDALONE_SHELL_CSS}
</style>
<style>
${inlineSafe(asset("css/work-plan.css"), "style")}
${BEAN_PAGE_CSS}
</style>`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(b.title)} (${esc(b.id)})</title>
${sh ? `<meta name="description" content="${esc(beanDescription(b))}">\n${NAVBAR_LINKED}\n` : ""}<link rel="alternate" type="application/ld+json" href="index.jsonld">
<script type="application/ld+json">
${inlineSafe(node, "script")}
</script>
${style}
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
    <span data-bb-field="status" class="bb-pill is-status is-${esc(b.status)}">${esc(displayStatus(b.status))}</span>
    ${b.priority ? `<span class="bb-pill is-priority is-prio-${esc(b.priority)}">priority: ${esc(b.priority)}</span>` : ""}
  </div>
  <h1>${esc(b.title)}</h1>
  <div class="bb-toolbar">
    <div class="bb-stamps">
      <span>Created ${formatStamp(b.createdAt)}</span>
      <span>Updated <span data-bb-field="updated_at">${formatStamp(b.updatedAt)}</span></span>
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
${sh ? shellBody(b, sh) : `<section class="bb-body">\n${bodyHtml}\n</section>`}
</div>
</main>
</div>
</body>
</html>
`;
}

/** The shared files of a thin board, relative to `--out`. */
export const BEAN_ASSETS = { css: "assets/bean-page.css", js: "assets/bean-page.js", refs: "refs.json" } as const;

/**
 * The raw-file base of a bean store on GitHub (`https://raw.githubusercontent.com/<o>/<r>/refs/heads/<ref>`),
 * or undefined when the store is not on github.com. `raw.githubusercontent.com`
 * answers any origin (`Access-Control-Allow-Origin: *`) for a public repository.
 */
export function rawBaseOf(fileWeb: string | undefined, fileRef: string | undefined): string | undefined {
  const m = /^https:\/\/github\.com\/([^/]+)\/([^/]+?)(?:\.git)?\/?$/.exec(fileWeb ?? "");
  if (!m || !fileRef) return undefined;
  return `https://raw.githubusercontent.com/${m[1]}/${m[2]}/refs/heads/${fileRef.split("/").map(encodeURIComponent).join("/")}`;
}

/** `lib/bean-page-client.ts`, bundled for the browser and minified. */
async function bundleBeanClient(): Promise<string> {
  const r = await Bun.build({
    entrypoints: [join(import.meta.dir, "lib", "bean-page-client.ts")],
    target: "browser",
    format: "iife",
    minify: true,
  });
  if (!r.success) throw new Error(`beans-board: the bean page script did not bundle: ${r.logs.map(String).join("; ")}`);
  return await r.outputs[0]!.text();
}

async function main(): Promise<void> {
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
  const resolveFile = fileResolver(repo, repoWebBase);
  // Thin pages, unless told otherwise or the store is not on GitHub (no raw host).
  const rawBase = process.argv.includes("--inline-bodies") ? undefined : rawBaseOf(doc.fileWeb, doc.fileRef);
  // Every path a body names that resolves, recorded for the browser, which has no tree to resolve against.
  const resolved: Record<string, string> = {};
  const files = resolveFile && rawBase
    ? (p: string) => {
        const u = resolveFile(p);
        // Stored relative to the forge address when under it; the script puts it back.
        if (u) resolved[p] = u.startsWith(`${repoWebBase}/`) ? u.slice(repoWebBase.length + 1) : u;
        return u;
      }
    : resolveFile;
  if (rawBase) {
    mkdirSync(join(out, "assets"), { recursive: true });
    writeFileSync(join(out, BEAN_ASSETS.css), beanPageCss(harness));
    writeFileSync(join(out, BEAN_ASSETS.js), await bundleBeanClient());
  }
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
        ...(rawBase && it.file
          ? {
              shell: {
                rawUrl: `${rawBase}/${it.file.split("/").map(encodeURIComponent).join("/")}`,
                cssHref: `../${BEAN_ASSETS.css}`,
                scriptHref: `../${BEAN_ASSETS.js}`,
                refsHref: `../${BEAN_ASSETS.refs}`,
                repoWeb: repoWebBase,
              },
            }
          : {}),
      }),
    );
    // The browser renders the body; walk it here only to record which paths resolve.
    if (rawBase && files) renderMarkdown(b.body, { bean: () => undefined, repoWeb: repoWebBase, file: files });
    writeFileSync(join(dir, "index.jsonld"), JSON.stringify(beanNode(b, (id) => titles.get(id)), null, 2) + "\n");
  }
  if (rawBase) {
    const refs: BeanRefs = { $schema: "folio-bean-refs/v1", beans: doc.items.map((i) => i.id).sort(), files: resolved };
    writeFileSync(join(out, BEAN_ASSETS.refs), JSON.stringify(refs) + "\n");
  }
  const open = beans.filter((b) => b.status === "todo" || b.status === "in-progress" || b.status === "draft").length;
  console.log(
    `beans-board: ${beans.length} bean(s) (${open} open), ${index.edges.length} block edge(s) -> ${join(out, "index.html")}`,
  );
}

if (import.meta.main) await main();
