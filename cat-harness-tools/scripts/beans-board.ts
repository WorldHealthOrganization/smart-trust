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
body { margin: 0; padding: 1rem 1.5rem 3rem; font-family: var(--fa-font-sans); background: Canvas; color: CanvasText; }
.bb-head h1 { font-size: var(--fa-text-xl); margin: 0.5rem 0 0.25rem; }
.bb-head p { font-size: var(--fa-text-sm); margin: 0 0 1rem; opacity: 0.8; }
</style>
<style>
${inlineSafe(asset("css/work-plan.css"), "style")}
</style>
</head>
<body>
<header class="bb-head">
<h1>${esc(opts.title)}</h1>
<p>The bean work plan of <a href="${esc(opts.repoWeb)}">${esc(opts.repoWeb.replace(/^https:\/\/github\.com\//, ""))}</a>.
Each bean links to its file on the branch that keeps the store.</p>
</header>
<div class="fa-workplan" data-fa-workplan data-fa-workplan-only="beans">
  <p class="fa-workplan-fallback">This view needs JavaScript. The data is
  <a href="index.json">a plain JSON file</a>.</p>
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

/** One bean's page: rendered with no script, and its JSON-LD node embedded. */
export function beanPage(
  b: BeanPageInput,
  opts: { boardTitle: string; harness: string; title: (id: string) => string | undefined; children: string[] },
): string {
  const link = (id: string) => {
    const t = opts.title(id);
    return t === undefined
      ? `<code>${esc(id)}</code> (not in this store)`
      : `<a href="../${encodeURIComponent(id)}/">${esc(t)}</a> <code>${esc(id)}</code>`;
  };
  const list = (ids: string[]) => (ids.length ? `<ul>${ids.map((i) => `<li>${link(i)}</li>`).join("")}</ul>` : "none");
  const body = String(remark().use(remarkGfm).use(remarkHtml, { sanitize: true }).processSync(b.body));
  const rows: [string, string][] = [
    ["Id", `<code>${esc(b.id)}</code>`],
    ["Status", esc(b.status)],
    ["Type", esc(b.type)],
    ["Priority", esc(b.priority || "—")],
    ["Part of", b.parent ? link(b.parent) : "—"],
    ["Blocked by", list(b.blockedBy)],
    ["Blocks", list(b.blocking)],
    ["Contains", list(opts.children)],
    ["Created", esc(b.createdAt ?? "—")],
    ["Updated", esc(b.updatedAt ?? "—")],
  ];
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
body { margin: 0; padding: 1rem 1.5rem 3rem; font-family: var(--fa-font-sans); background: Canvas; color: CanvasText; max-width: 60rem; }
.bb-head h1 { font-size: var(--fa-text-xl); margin: 0.5rem 0 0.25rem; }
.bb-head p, .bb-meta { font-size: var(--fa-text-sm); }
.bb-meta th { text-align: left; padding: 0.2rem 1rem 0.2rem 0; vertical-align: top; font-weight: 600; }
.bb-meta td { padding: 0.2rem 0; }
.bb-meta ul { margin: 0; padding-left: 1.1rem; }
.bb-body { margin-top: 1.5rem; }
</style>
</head>
<body>
<header class="bb-head">
<p><a href="../">${esc(opts.boardTitle)}</a></p>
<h1>${esc(b.title)}</h1>
<p>${[b.source ? `<a href="${esc(b.source)}">source</a>` : "", b.edit ? `<a href="${esc(b.edit)}">edit</a>` : "", `<a href="index.jsonld">JSON-LD</a>`].filter(Boolean).join(" · ")}</p>
</header>
<table class="bb-meta"><tbody>
${rows.map(([k, v]) => `<tr><th scope="row">${k}</th><td>${v}</td></tr>`).join("\n")}
</tbody></table>
<section class="bb-body">
${body}
</section>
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
  const bodies = new Map(index.beans.map((b) => [b.id, b.body]));
  const children = new Map<string, string[]>();
  for (const i of doc.items) if (i.parent) children.set(i.parent, [...(children.get(i.parent) ?? []), i.id]);
  const forge = (verb: string, file: string) =>
    `${doc.fileWeb}/${verb}/${encodeURI(doc.fileRef)}/${file.split("/").map(encodeURIComponent).join("/")}`;
  for (const it of doc.items) {
    const b: BeanPageInput = {
      ...it,
      body: bodies.get(it.id) ?? "",
      source: doc.fileWeb && it.file ? forge("blob", it.file) : undefined,
      edit: doc.fileWeb && it.file ? forge("edit", it.file) : undefined,
    };
    const dir = join(out, it.id);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "index.html"), beanPage(b, { boardTitle, harness, title: (id) => titles.get(id), children: children.get(it.id) ?? [] }));
    writeFileSync(join(dir, "index.jsonld"), JSON.stringify(beanNode(b, (id) => titles.get(id)), null, 2) + "\n");
  }
  const open = beans.filter((b) => b.status === "todo" || b.status === "in-progress" || b.status === "draft").length;
  console.log(
    `beans-board: ${beans.length} bean(s) (${open} open), ${index.edges.length} block edge(s) -> ${join(out, "index.html")}`,
  );
}

if (import.meta.main) main();
