#!/usr/bin/env bun
/**
 * The repository's own pages, and the README that mirrors the landing.
 *
 * @module scripts/standard-pages
 * @covers folio, docs
 *
 * ## What it does (owner, qou thread, 2026-12-04, issue #940)
 *
 * 1. **Standard repository files become site pages.** *"standard pages like
 *    CONTRIBUTING.md, LICENSE.md etc should be accessible from landing page
 *    … if present, link to nice rendered version (with rendered linking to
 *    source via usual feedback/edit)"*. Each file of {@link STANDARD_FILES}
 *    the repository holds is rendered at `about/<id>/` with the usual edit,
 *    source and feedback links, and the landing lists it. An absent file is
 *    not mentioned anywhere.
 * 2. **One source, two outputs.** *"README.md should look very much like the
 *    landing page … same rendering content source pipeline, just .md vs .html
 *    outputs"*, and on the owner's card the same morning: the owner edits
 *    `INDEX.md`; `README.md` is GENERATED. {@link landingModel} is the one
 *    model; {@link landingHtml} and {@link readmeMarkdown} are its two
 *    renderers, so the two cannot say different things.
 * 3. **No source-pointer prose.** *"'This preamble is the file INDEX.md …'
 *    should not be in text on landing page, use usual chrome for editing
 *    source content"*. The landing's preamble carries the ✎ Edit · Source ·
 *    📣 Feedback chrome pointing at `INDEX.md`; {@link sourcePointerProse}
 *    finds sentences that say it in words instead.
 * 4. **"What changed from main" only on a feature build.** *"makes no sense
 *    on main. only feature. better here to have a link to list of feature
 *    builds"*. A `preview` build ({@link BUILD_TYPE_ENV}) links the review
 *    page; a `full` build links the list of feature builds instead.
 *
 * ## CLI
 *
 *   bun run folio-assistant-core/scripts/standard-pages.ts [--repo <root>] --write
 *   bun run folio-assistant-core/scripts/standard-pages.ts [--repo <root>] --check [--site <built site dir>]
 *
 * `--write` regenerates `README.md` from `INDEX.md`. `--check` reports, each
 * finding with its file, what is wrong and the command that clears it:
 * a stale or hand-edited `README.md`, source-pointer prose in `INDEX.md`, and
 * (with `--site`) a present standard file whose page or landing link is
 * missing from the built site. A repository with no `INDEX.md` is not opted
 * in: nothing is generated and nothing is reported.
 *
 * Exit codes: 0 clean or written · 1 findings under `--check` · 2 usage.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, posix, relative, resolve } from "node:path";
import { remark } from "remark";
import remarkGfm from "remark-gfm";
import remarkHtml from "remark-html";
import { readDeclaration } from "@litlfred/cat-harness-tools/schemas/kg/cat-harness.js";
import { detectRepoUrl, ownerRepo } from "@litlfred/cat-harness-tools/src/core/git-refs.js";
import { BUILD_TYPE_ENV, buildTypeOf } from "@litlfred/cat-harness-tools/scripts/lib/build-type.ts";
import { PREVIEW_PREFIX } from "@litlfred/cat-harness-tools/schemas/sdlc/preview-prefix.ts";
import { editUrl, feedbackUrl, sourceUrl, type BlockActionsConfig } from "./block-actions.js";

/** One kind of standard repository file: its page id, title and the names GitHub recognises for it. */
export interface StandardFileKind {
  id: string;
  title: string;
  names: string[];
}

/**
 * The standard files, in the order the landing lists them. Names are the
 * community-health files GitHub itself recognises, plus the common
 * provenance files (CONTRIBUTORS, AUTHORS, NOTICE, CITATION.cff). README is
 * not here: it is the landing's own Markdown twin, not a page of it.
 */
export const STANDARD_FILES: readonly StandardFileKind[] = [
  { id: "contributing", title: "Contributing", names: ["CONTRIBUTING.md", "CONTRIBUTING", "CONTRIBUTING.txt"] },
  { id: "code-of-conduct", title: "Code of conduct", names: ["CODE_OF_CONDUCT.md", "CODE_OF_CONDUCT", "CODE_OF_CONDUCT.txt"] },
  { id: "governance", title: "Governance", names: ["GOVERNANCE.md", "GOVERNANCE", "GOVERNANCE.txt"] },
  { id: "security", title: "Security policy", names: ["SECURITY.md", "SECURITY", "SECURITY.txt"] },
  { id: "support", title: "Support", names: ["SUPPORT.md", "SUPPORT", "SUPPORT.txt"] },
  { id: "changelog", title: "Changelog", names: ["CHANGELOG.md", "CHANGELOG", "CHANGELOG.txt", "CHANGES.md", "HISTORY.md"] },
  { id: "contributors", title: "Contributors", names: ["CONTRIBUTORS.md", "CONTRIBUTORS", "CONTRIBUTORS.txt"] },
  { id: "authors", title: "Authors", names: ["AUTHORS.md", "AUTHORS", "AUTHORS.txt"] },
  { id: "citation", title: "How to cite", names: ["CITATION.cff", "CITATION.md", "CITATION"] },
  { id: "license", title: "License", names: ["LICENSE.md", "LICENSE", "LICENSE.txt", "LICENCE.md", "LICENCE", "COPYING"] },
  { id: "notice", title: "Notice", names: ["NOTICE.md", "NOTICE", "NOTICE.txt"] },
];

/** Where GitHub looks for a community-health file, in its own order. */
const SEARCH_DIRS = ["", ".github", "docs"];

/** The site directory the pages live under. */
export const ABOUT_DIR = "about";

/** The preamble's source, owned by the repository's owner. */
export const INDEX_FILE = "INDEX.md";

/** The generated twin. */
export const README_FILE = "README.md";

/** One standard file the repository holds. */
export interface StandardFile {
  id: string;
  title: string;
  /** Repository-relative path of the source. */
  source: string;
  /** Site-relative directory of its page, ending in `/`. */
  href: string;
}

/** Every standard file present, first match per kind. */
export function standardFiles(repoRoot: string): StandardFile[] {
  const out: StandardFile[] = [];
  for (const k of STANDARD_FILES) {
    found: for (const d of SEARCH_DIRS) {
      for (const n of k.names) {
        const source = d ? `${d}/${n}` : n;
        if (existsSync(join(repoRoot, source))) {
          out.push({ id: k.id, title: k.title, source, href: `${ABOUT_DIR}/${k.id}/` });
          break found;
        }
      }
    }
  }
  return out;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

async function mdToHtml(md: string): Promise<string> {
  return String(await remark().use(remarkGfm).use(remarkHtml, { sanitize: false }).process(md)).trim();
}

/**
 * Relative links in a rendered standard file, made to work from its page:
 * a link to another standard file goes to that file's page, a link into the
 * repository goes to the file on GitHub (or stays as it was when no
 * repository is known). Absolute URLs, anchors and mailto are untouched.
 */
export function rebaseLinks(html: string, source: string, files: readonly StandardFile[], cfg: BlockActionsConfig): string {
  const bySource = new Map(files.map((f) => [f.source, f]));
  return html.replace(/(href|src)="([^"]*)"/g, (all, attr: string, url: string) => {
    if (!url || /^([a-z][a-z0-9+.-]*:|#|\/)/i.test(url)) return all;
    const [path, frag] = url.split("#", 2) as [string, string | undefined];
    const target = posix.normalize(posix.join(posix.dirname(source), decodeURI(path)));
    if (target.startsWith("..")) return all;
    const page = bySource.get(target);
    if (page) return `${attr}="../${esc(page.id)}/${frag ? `#${esc(frag)}` : ""}"`;
    const blob = sourceUrl(cfg, target);
    return blob ? `${attr}="${esc(blob)}${frag ? `#${esc(frag)}` : ""}"` : all;
  });
}

/** The ✎ Edit · Source · 📣 Feedback line for a repository file: the usual chrome, never prose. */
export function sourceChrome(cfg: BlockActionsConfig, source: string, page: string): string {
  const edit = editUrl(cfg, source);
  const src = sourceUrl(cfg, source);
  const fb = feedbackUrl(cfg, { label: basename(source), source, page });
  const links = [
    edit && `<a class="ba-edit" data-fa-link="edit" data-src="${esc(source)}" href="${esc(edit)}" title="Edit ${esc(source)} on GitHub">✎ Edit</a>`,
    src && `<a data-fa-link="source" data-src="${esc(source)}" href="${esc(src)}" title="${esc(source)} on GitHub">Source</a>`,
    fb && `<a class="ba-feedback" data-fa-link="feedback" data-src="${esc(source)}" href="${esc(fb)}" title="Give feedback on ${esc(source)} (opens a GitHub issue)">📣 Feedback</a>`,
  ].filter(Boolean);
  return links.length ? `<p class="block-actions fa-source-chrome">${links.join(" · ")}</p>\n` : "";
}

/** A standard file's page body: title, chrome, then the file rendered (Markdown) or shown as text. */
export async function standardPageBody(repoRoot: string, f: StandardFile, files: readonly StandardFile[], cfg: BlockActionsConfig): Promise<string> {
  const text = readFileSync(join(repoRoot, f.source), "utf-8");
  const body = /\.md$/i.test(f.source) ? rebaseLinks(await mdToHtml(text), f.source, files, cfg) : `<pre class="fa-standard-text">${esc(text)}</pre>`;
  return `<h1>${esc(f.title)}</h1>\n${sourceChrome(cfg, f.source, `${f.href}index.html`)}<div class="fa-standard-page">\n${body}\n</div>\n`;
}

/** A Jekyll page for a standard file: in the layout, out of the nav, body held raw. */
export function standardJekyllPage(layout: string, title: string, body: string, raw: (s: string) => string[]): string {
  if (!/^[A-Za-z0-9_-]+$/.test(layout)) throw new Error(`standard-pages: layout must be a bare name, not ${JSON.stringify(layout)}`);
  return [`---`, `layout: ${layout}`, `title: ${JSON.stringify(title)}`, `nav_exclude: true`, `---`, ``, ...raw(body), ``].join("\n");
}

/** A document on the landing. */
export interface LandingDocument {
  title: string;
  /** Site-relative page. */
  page: string;
  /** The documents that declare themselves part of this one (`meta.partOf`), listed under it. */
  parts?: { title: string; page: string }[];
}

/** The one model both the landing (HTML) and README.md (Markdown) are rendered from. */
export interface LandingModel {
  /** Title of the repository, from its declaration, else the directory name. */
  title: string;
  /** `INDEX.md`, verbatim, or undefined when the repository has none. */
  preamble?: string;
  documents: LandingDocument[];
  /** The other pages the site publishes (`landingLinks`). */
  also: { title: string; href: string }[];
  standard: StandardFile[];
  /** `preview` on a feature build, `full` on main or a release. */
  buildType: "preview" | "full";
  /** owner/repo, when known. */
  repo?: string;
  /** The published site's URL, when known. */
  siteUrl?: string;
}

/** The GitHub Pages URL a repository publishes to. */
export function pagesUrlFor(repo: string | undefined): string | undefined {
  const m = repo ? /^([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+)$/.exec(repo) : null;
  return m ? `https://${m[1]!.toLowerCase()}.github.io/${m[2]}` : undefined;
}

/** The repository this checkout belongs to: `GITHUB_REPOSITORY`, else its GitHub origin. */
export function repoOfCheckout(repoRoot: string): string | undefined {
  if (process.env.GITHUB_REPOSITORY) return process.env.GITHUB_REPOSITORY;
  const origin = detectRepoUrl(repoRoot);
  return origin && /github\.com[/:]/.test(origin) ? ownerRepo(origin) : undefined;
}

/** The build type from the environment; a refused value is an error, not a silent `full`. */
export function currentBuildType(env: Readonly<Record<string, string | undefined>> = process.env): "preview" | "full" {
  const t = buildTypeOf(env);
  if ("refused" in t) throw new Error(t.refused);
  return t.type;
}

export function landingModel(
  repoRoot: string,
  parts: { documents: LandingDocument[]; also: { title: string; href: string }[]; buildType?: "preview" | "full"; repo?: string; siteUrl?: string },
): LandingModel {
  const index = join(repoRoot, INDEX_FILE);
  const preamble = existsSync(index) ? readFileSync(index, "utf-8") : undefined;
  const decl = readDeclaration(repoRoot) as { title?: string } | undefined;
  const repo = parts.repo ?? repoOfCheckout(repoRoot);
  return {
    title: decl?.title ?? basename(resolve(repoRoot)),
    ...(preamble !== undefined && preamble.trim() ? { preamble } : {}),
    documents: parts.documents,
    also: parts.also,
    standard: standardFiles(repoRoot),
    buildType: parts.buildType ?? currentBuildType(),
    ...(repo ? { repo } : {}),
    ...(parts.siteUrl ?? pagesUrlFor(repo) ? { siteUrl: parts.siteUrl ?? pagesUrlFor(repo) } : {}),
  };
}

/**
 * The list of feature builds, relative to main's landing: the preview
 * directory's own page, which reads the list of previews from the graph
 * when it loads (each preview registers its `folio:PreviewGraph` node there
 * when it is published), so the landing never holds a stale list.
 */
export const FEATURE_BUILDS_HREF = `${PREVIEW_PREFIX}/`;

/** The "About this repository" list, as HTML. Empty when no standard file is present. */
export function standardListHtml(files: readonly StandardFile[]): string {
  if (!files.length) return "";
  return `<h2>About this repository</h2>\n<ul class="fa-repo-pages">\n${files.map((f) => `<li><a href="${esc(f.href)}">${esc(f.title)}</a></li>`).join("\n")}\n</ul>\n`;
}

/**
 * The landing's body. `reviewHref` is the review page; it is linked on a
 * preview only. `docList` is the built document list (it carries the
 * formats a build knows of); `preambleHtml` the rendered `INDEX.md`.
 */
export function landingHtml(m: LandingModel, o: { preambleHtml: string; docList: string; reviewHref: string; docListStyle?: string; cfg: BlockActionsConfig }): string {
  // INDEX.md's relative links were written for GitHub: a link to a standard
  // file goes to its page, any other repository path to the file on GitHub.
  const preamble = o.preambleHtml
    ? `${rebaseLinks(o.preambleHtml, INDEX_FILE, m.standard, o.cfg).replace(/href="\.\.\/([a-z-]+)\/"/g, `href="${ABOUT_DIR}/$1/"`)}${m.preamble !== undefined ? sourceChrome(o.cfg, INDEX_FILE, "index.html") : ""}`
    : "";
  const changes =
    m.buildType === "preview"
      ? `<p><a href="${esc(o.reviewHref)}">What changed from main</a></p>\n`
      : `<p><a href="${esc(FEATURE_BUILDS_HREF)}">Feature builds</a></p>\n`;
  return (
    `<h1>Documents</h1>\n${preamble}${changes}${o.docListStyle ?? ""}<ul class="fa-doc-list">\n${o.docList}\n</ul>` +
    (m.also.length ? `\n<h2>Also on this site</h2>\n<ul>\n${m.also.map((l) => `<li><a href="${esc(l.href)}">${esc(l.title)}</a></li>`).join("\n")}\n</ul>` : "") +
    (m.standard.length ? `\n${standardListHtml(m.standard)}` : "")
  );
}

/** The banner that marks README.md generated. The check reads it back. */
export const README_BANNER =
  "<!-- GENERATED from INDEX.md by folio-assistant-core/scripts/standard-pages.ts. Do not edit this file: edit INDEX.md, then run `bun run folio-assistant-core/scripts/standard-pages.ts --write`. -->";

const mdLink = (text: string, href: string) => `[${text.replace(/[\\[\]]/g, "\\$&")}](${href.replace(/ /g, "%20")})`;

/**
 * README.md: the landing as Markdown. Documents and site pages link the
 * published site (relative links would not resolve on GitHub); standard
 * files link the files themselves, which GitHub renders.
 */
export function readmeMarkdown(m: LandingModel): string {
  const site = m.siteUrl?.replace(/\/$/, "");
  const at = (p: string) => (site ? `${site}/${p.replace(/^\.\//, "").replace(/index\.html$/, "")}` : undefined);
  const out: string[] = [README_BANNER, "", `# ${m.title}`, ""];
  if (m.preamble) out.push(m.preamble.trim(), "");
  if (site) out.push(`**Web view:** ${site}/`, "");
  if (m.documents.length) {
    out.push("## Documents", "");
    for (const d of m.documents) {
      out.push(`- ${at(d.page) ? mdLink(d.title, at(d.page)!) : d.title}`);
      for (const p of d.parts ?? []) out.push(`  - ${at(p.page) ? mdLink(p.title, at(p.page)!) : p.title}`);
    }
    out.push("");
  }
  if (m.also.length) {
    out.push("## Also on this site", "");
    for (const l of m.also) out.push(`- ${at(l.href) ? mdLink(l.title, at(l.href)!) : l.title}`);
    out.push("");
  }
  if (m.standard.length) {
    out.push("## About this repository", "");
    for (const f of m.standard) out.push(`- ${mdLink(f.title, f.source)}`);
    out.push("");
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
}

/** The documents of a folio as the landing lists them: title with status, page. Read without building. */
export async function folioLandingDocuments(repoRoot: string): Promise<LandingDocument[]> {
  const { folioDocuments } = await import("./cross-document-refs.ts");
  const { folioDir } = await import("@litlfred/cat-harness-tools/schemas/kg/cat-harness.js");
  const out: LandingDocument[] = [];
  for (const d of folioDocuments(folioDir(repoRoot))) {
    const manifest = (await import(d.path)).default as { title?: string; meta?: { status?: unknown } };
    const status = typeof manifest.meta?.status === "string" ? manifest.meta.status : undefined;
    const title = manifest.title ?? d.slug;
    out.push({ title: status ? `${title} - ${status}` : title, page: `en/${d.slug}/index.html` });
  }
  return out;
}

/** The model for README generation, with the same documents and links a build's landing shows. */
export async function readmeModel(repoRoot: string): Promise<LandingModel> {
  const { landingLinks } = await import("./build-document-site.ts");
  const also = landingLinks(readDeclaration(repoRoot), (p) => existsSync(join(repoRoot, p)));
  // README describes main: the review link never appears in it.
  return landingModel(repoRoot, { documents: await folioLandingDocuments(repoRoot), also, buildType: "full" });
}

/** One QA finding: where, what, and the action that clears it. */
export interface Finding {
  check: "readme-generated" | "source-pointer-prose" | "standard-page-rendered" | "standard-page-linked";
  file: string;
  line?: number;
  message: string;
  action: string;
}

/**
 * Sentences that point at a file's source in words ("This preamble is the
 * file INDEX.md … Edit it to change this text"). The page's chrome says
 * that; prose that repeats it is noise on the landing and in README.md.
 */
export const SOURCE_POINTER_PATTERNS: readonly RegExp[] = [
  /\bthis (?:preamble|page|text|section) is (?:the file|generated from|in)\b/i,
  /\bedit (?:it|this file|the file) to change this\b/i,
  /\bto change this text\b/i,
];

export function sourcePointerProse(file: string, text: string): Finding[] {
  const out: Finding[] = [];
  text.split("\n").forEach((l, i) => {
    if (SOURCE_POINTER_PATTERNS.some((p) => p.test(l))) {
      out.push({
        check: "source-pointer-prose",
        file,
        line: i + 1,
        message: `the text points at its own source in words: ${JSON.stringify(l.trim().slice(0, 120))}`,
        action: `delete line ${i + 1} of ${file}; the page's ✎ Edit · Source · 📣 Feedback links already point at ${file}`,
      });
    }
  });
  return out;
}

/** README.md against what INDEX.md generates. */
export function readmeFindings(repoRoot: string, expected: string): Finding[] {
  const p = join(repoRoot, README_FILE);
  const actual = existsSync(p) ? readFileSync(p, "utf-8") : undefined;
  if (actual === expected) return [];
  const action = `run \`bun run folio-assistant-core/scripts/standard-pages.ts --write\`, then commit ${README_FILE}`;
  if (actual === undefined) return [{ check: "readme-generated", file: README_FILE, message: `${README_FILE} is missing; ${INDEX_FILE} generates it`, action }];
  if (!actual.startsWith(README_BANNER)) {
    return [
      {
        check: "readme-generated",
        file: README_FILE,
        message: `${README_FILE} is hand-written, but ${INDEX_FILE} exists and ${README_FILE} is generated from it`,
        action: `move any text you want to keep from ${README_FILE} into ${INDEX_FILE}, then ${action}`,
      },
    ];
  }
  const a = actual.split("\n");
  const e = expected.split("\n");
  let i = 0;
  while (i < a.length && i < e.length && a[i] === e[i]) i++;
  return [
    {
      check: "readme-generated",
      file: README_FILE,
      line: i + 1,
      message: `${README_FILE} differs from what ${INDEX_FILE} generates, first at line ${i + 1} (hand-edited, or ${INDEX_FILE} or the documents changed)`,
      action: `put the change in ${INDEX_FILE} if it is wanted, then ${action}`,
    },
  ];
}

/** A built site against the standard files present: each needs its page and a landing link. */
export function siteFindings(site: string, files: readonly StandardFile[]): Finding[] {
  const out: Finding[] = [];
  const landingPath = [join(site, "index.html"), join(site, "index.md")].find(existsSync);
  const landing = landingPath ? readFileSync(landingPath, "utf-8") : "";
  for (const f of files) {
    const dir = join(site, ...f.href.split("/").filter(Boolean));
    if (![join(dir, "index.html"), join(dir, "index.md")].some(existsSync)) {
      out.push({
        check: "standard-page-rendered",
        file: f.source,
        message: `${f.source} is present but the site has no page for it at ${f.href}`,
        action: `rebuild the site with build-document-site.ts (it renders every standard file); if the build ran, report the missing ${f.href} as a bug against issue #940`,
      });
    }
    if (!landing.includes(`href="${f.href}"`)) {
      out.push({
        check: "standard-page-linked",
        file: f.source,
        message: `the landing (${landingPath ? relative(site, landingPath) : "missing"}) does not link ${f.href}`,
        action: `rebuild the site with build-document-site.ts; its landing lists every standard file under "About this repository"`,
      });
    }
  }
  return out;
}

/** Every finding for a repository; empty when it has no INDEX.md (not opted in) and no site was given. */
export async function checkRepository(repoRoot: string, site?: string): Promise<Finding[]> {
  const out: Finding[] = [];
  const index = join(repoRoot, INDEX_FILE);
  if (existsSync(index)) {
    out.push(...sourcePointerProse(INDEX_FILE, readFileSync(index, "utf-8")));
    out.push(...readmeFindings(repoRoot, readmeMarkdown(await readmeModel(repoRoot))));
  }
  if (site) out.push(...siteFindings(site, standardFiles(repoRoot)));
  return out;
}

export function formatFinding(f: Finding): string {
  return `✗ [${f.check}] ${f.file}${f.line ? `:${f.line}` : ""}: ${f.message}\n    → ${f.action}`;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const opt = (n: string) => {
    const i = args.indexOf(`--${n}`);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const repo = resolve(opt("repo") ?? process.cwd());
  if (args.includes("--help") || (!args.includes("--write") && !args.includes("--check"))) {
    console.log("usage: bun run folio-assistant-core/scripts/standard-pages.ts [--repo <root>] (--write | --check [--site <built site dir>])");
    process.exit(args.includes("--help") ? 0 : 2);
  }
  if (args.includes("--write")) {
    if (!existsSync(join(repo, INDEX_FILE))) {
      console.error(`· ${INDEX_FILE} absent: README.md is not generated in this repository`);
      process.exit(0);
    }
    const md = readmeMarkdown(await readmeModel(repo));
    writeFileSync(join(repo, README_FILE), md);
    console.error(`✓ ${README_FILE} written from ${INDEX_FILE} (${md.split("\n").length} lines)`);
    process.exit(0);
  }
  const site = opt("site");
  const findings = await checkRepository(repo, site ? resolve(site) : undefined);
  for (const f of findings) console.error(formatFinding(f));
  if (findings.length) {
    console.error(`✗ ${findings.length} finding(s)`);
    process.exit(1);
  }
  console.error(`✓ standard pages and README clean (${standardFiles(repo).length} standard file(s)${existsSync(join(repo, INDEX_FILE)) ? ", README generated from INDEX.md" : ", no INDEX.md"})`);
}

export { BUILD_TYPE_ENV };
