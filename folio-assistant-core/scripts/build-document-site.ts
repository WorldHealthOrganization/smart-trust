#!/usr/bin/env bun
/**
 * build-document-site — a DOCUMENT folio rendered as a browsable site, for
 * staging previews and the review page. Bean `fyu2`, epic `q4jm`.
 *
 * ## Why this exists
 *
 * `folio-staging.yml` (bean `ojcx`) publishes whatever a folio's
 * `build_command` writes, and the platform had no command a document folio
 * could name. `publish.yml` builds a PAPER, through LaTeX. The document
 * adapter's `document_render_html` MCP tool renders one document to HTML, but
 * only as a tool call, through pandoc, into a build directory. A CI job wants a
 * command, a site directory, and no system install.
 *
 * So this reuses the adapter's own assembly, `buildDocumentMarkdown`, which
 * already emits `<a id="<label>">` before every labelled block, section and
 * chapter. Those anchors are what the review page and the ChangeSet link to.
 * It renders with `remark-html`, already a dependency, so no pandoc is
 * needed, and with `remark-gfm`, so a block's Markdown table is a `<table>`
 * rather than a paragraph of raw pipes (bean fz39, the owner's approval
 * 2026-09-23).
 *
 * ## Output
 *
 *   <out>/index.html             every document in the folio, linked
 *   <out>/en/<slug>/index.html   one page per document, block anchors intact
 *   <out>/en/<slug>/media/       the document's images, copied from folio/<slug>/media/
 *   <out>/en/review/index.html   what changed from main, read from the preview's
 *                                changeset.json when opened (bean txut)
 *   <out>/outline.json           every document's chapters, sections and blocks
 *                                in manifest order, for the review page's
 *                                outline and minimap (bean eb4l)
 *   <out>/<slug>/blocks/         a lazy document's block text, as data (bean v433)
 *   <out>/<slug>/kg/             every block's knowledge-graph node, as the generator writes it now
 *   <out>/<slug>/graph.jsonld    the document's graph: every node in one file, each @id absolute
 *   <out>/v<major>/<@id>/        each node at its IRI: index.html and index.jsonld
 *   <out>/values.jsonld          every {{ … }} value the text refers to, as KG nodes
 *
 * Pages are under the page locale and data is not (issue #2527): see
 * `document-site-route.ts`, which says where each one goes.
 *
 * ## The outline's section keys are the ChangeSet's
 *
 * `folio-assistant-core/schemas/changeset.ts` names a section
 * `<manifest dir, relative to the folio>::<label ?? title>`, from the text of
 * the manifest. The outline writes exactly that key, so the review page can
 * join the two without guessing, and a test holds them equal on a real folio.
 * A section REFERENCE (its own `.ts`) is skipped here, as the Markdown build
 * skips it.
 *
 * ## Failure is loud
 *
 * A folio with no document, or a document whose assembly reports an error,
 * exits non-zero. So does a block with no `.jsonld` node, or a stale one
 * ({@link documentGraph}). A site that silently omitted a document would be a preview
 * that reads "that document was deleted" to a reviewer.
 *
 * Raw HTML in the assembled Markdown is kept (`sanitize: false`), because the
 * block anchors ARE raw HTML. The content is the folio's own, published by
 * the folio's own workflow, which is the same trust the build command already
 * has.
 */
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, posix, relative, resolve } from "node:path";
import { remark } from "remark";
import remarkDirective from "remark-directive";
import remarkGfm from "remark-gfm";
import remarkHtml from "remark-html";
import remarkMath from "remark-math";
import { visit } from "unist-util-visit";

import { findDeclarationFile, folioDir, readDeclaration, visualisationResolves, visualisationsOf, type CatHarnessDeclaration } from "@litlfred/cat-harness-tools/schemas/kg/cat-harness.js";
import { loadContributions, readHarnessConfig } from "@litlfred/cat-harness-tools/schemas/kg/harness-config.js";
import { detectRepoUrl, ownerRepo } from "@litlfred/cat-harness-tools/src/core/git-refs.js";
import { blockSuggestionKind, folioPanelEntries, panelForm, panelFormFromYaml, panelKinds } from "../schemas/submission-kinds.ts";
import { BLOCK_ACTIONS_CSS, DEFAULT_TEMPLATE, compactActionsScript, injectBlockActions, readIssueForm, type BlockActionsConfig, type BlockContext } from "./block-actions.js";
import type { Chapter, Paper, Section, SectionRef } from "@litlfred/cat-harness-tools/schemas/types.js";
import { buildDocumentMarkdown } from "@litlfred/cat-harness-tools/pipeline/render-markdown.js";
import { mergePoSources, poResolveContext, resolvePoSources } from "@litlfred/cat-harness-tools/pipeline/po-resolve.js";
import { parsePo, translateManifestText } from "@litlfred/cat-harness-tools/pipeline/po-inject.js";
import { SEARCH_POST_BUILD_META, searchDocumentMeta } from "@litlfred/cat-harness-tools/scripts/lib/search-markers.js";
import { loadBlocksUnder } from "@litlfred/cat-harness-tools/pipeline/block-module.js";
import { blockToJsonLd, serialise as serialiseNode } from "@litlfred/cat-harness-tools/pipeline/gen-block-jsonld.js";
import { leanIndex } from "@litlfred/cat-harness-tools/pipeline/proof-qualifier.js";
import * as instanceDocumentContext from "@litlfred/cat-harness-tools/pipeline/instance-document-context.js";
import { atInstanceContext } from "@litlfred/cat-harness-tools/pipeline/instance-document-context.js";
import { graphDocument, libraryNodes, nodeIri, nodeIriFiles, nodeSitePath, type PublishedNode } from "./lib/node-iri-files.ts";
import { writeValuesJsonLd } from "@litlfred/cat-harness-tools/pipeline/gen-values-jsonld.js";
import { bundleEditorProfiles } from "@litlfred/cat-harness-tools/pipeline/editor-profiles.js";
import { ContributionRegistry, type FolioContribution } from "@litlfred/cat-harness-tools/schemas/content/contributions.js";
import { reviewPageHtml } from "@litlfred/cat-harness-tools/scripts/gen-review-page.js";
import { darkRules } from "@litlfred/cat-harness-tools/scripts/lib/scheme-css.ts";
import { visualiserNavDeclaration, type VisualiserNavEntry } from "@litlfred/cat-harness-tools/scripts/lib/navbar.js";
import { wrapRaw } from "@litlfred/cat-harness-tools/scripts/lib/liquid-raw.ts";
import { landingHtml, landingModel, standardJekyllPage, standardPageBody } from "./standard-pages.ts";
import { scopeCss } from "./scope-css.js";
import { lightenDataElements, linkBlockTitles, linkKindLabels, structuredAssets, structuredAssetsBody } from "./structured-assets.ts";

/** The structured-assets page's folder, beside the document page. */
const ASSETS_DIR = "assets";
import { linkedSvgFigures, liveFigures, withLiveFigures } from "./live-figures.js";
import { documentTexFences, texSvgIndex } from "./document-tex-fences.ts";
import { glossaryEntries, linkGlossaryTables, linkTerms, termLinks as glossaryTermLinks, type GlossaryEntry, type TermLink } from "./glossary-term-links.ts";
import { findReferenceList, libraryLinks, linkCitations, type LibraryLink } from "./citation-links.ts";
import { externalGlossaries, firstGlossaryLabel, withExternalGlossaries } from "./external-glossaries.ts";
import { referenceSegment, yearOf } from "../schemas/reference.ts";
import { collect } from "./bibliography-page.ts";
import { DOC_CLASS, DOCUMENT_END_MARKER, PAGE_LOCALE, documentDataDir, documentExportDir, documentPage, documentPageDir, fromPageDir, hydratedPage, rebaseHtmlUrls, REVIEW_PAGE_DIR } from "./document-site-route.js";
import { LOCALE_STYLE, abstractLabel, partLabel, declaredLocales, directionOf, publishesLocale, hreflangLinks, languageSwitcher, markUntranslated, nativeName, translationNote } from "./document-locales.ts";
import { latestNames } from "./document-export.ts";
import { blockLean, docsFromIndex, nodeFromIndex, linkFromPage, leanDocs, leanDocsAll, leanSourceContext, pagesUrlOf, readDocsIndex, type BlockLeanFacts, type LeanLinkContext } from "./block-lean.ts";
/** The Lean render's declaration index, read once per build (leanLinks); here, above the CLI, so it is initialised before `import.meta.main` runs. */
const docsIndexCache = new Map<string, ReturnType<typeof readDocsIndex>>();
import { figureTitlesBelow, numberFigures } from "./figure-numbers.ts";
import { documentNumbering, numberHeadings } from "./section-numbers.ts";
import { BIB_REVIEW_FILE, BibReviewLogSchema, summarizeLog } from "../schemas/bib-review.ts";
import { bibReviewScript } from "./bib-review-runtime.ts";
import { privateStoreOf } from "./check-private-store.ts";
import { crossDocumentIndex, folioDocuments, siteCrossDocumentLinks, siteCrossDocumentRefs } from "./cross-document-refs.ts";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/**
 * Tables, set apart from the narrative in the ArchiMate poster's look
 * (cat-harness-tools `archimate/scripts/figure-theme.ts`, THEME): a white card
 * with a deep ink header strip, pale banded rows and light rules, centred,
 * with room above and below. White in light and dark mode alike, as figures
 * are, so a table reads the same on every document page. Owner, 2026-11-01:
 * tables "run into narrative text", "use theme stylings", "smart-ra poster
 * colors/styling". `scope` prefixes every selector (the themed page).
 */
export function tableStyle(scope = ""): string {
  const s = scope ? `${scope} ` : "";
  return `
  ${s}table { display: block; box-sizing: border-box; width: max-content; min-width: 0; max-width: 100%; overflow-x: auto; margin: 1.5rem 0; border-collapse: collapse;
    background: #fff; color: #2d3748; border: 1px solid #14213d; border-radius: 6px; box-shadow: 0 1px 4px rgba(20, 33, 61, .18); font-size: .92em; }
  ${s}th, ${s}td { border: 1px solid #c9cfd8; padding: .4rem .65rem; text-align: left; vertical-align: top; background: #fff; color: #2d3748; }
  ${s}thead th { background: #14213d; color: #fff; font-weight: 600; border-color: #14213d; }
  ${s}tbody tr:nth-child(even) > td { background: #f3f4f6; }
  ${s}table a { color: #0b5cad; }
  ${s}table code { color: inherit; background: none; padding: 0; }
  /* The card is white in both modes, so its cells are too: a dark theme's own
     "th, td" fill (just-the-docs dark: #302d36) put ink on ink, and its
     "table { min-width: 100% }" stretched the card past its rows into a white
     strip (owner, 2026-11-08: "light mode hard to read", "and dark mode",
     "ugly white padding on right"). */
  /* Tables sit at the start of the reading column, never centred or pushed past it ("tables should be left aligned",
     2026-11-02); a table wider than the column scrolls inside it. */
`;
}

/** The standalone page's own stylesheet. Light and dark follow the reader's system setting. */
/**
 * The document's Contents as a CARD (owner, 2026-11-28: *"TOC should be a card
 * like other sites"*): a bordered, rounded panel under the title, as the
 * landing pages' cards are, rather than a bare list between the title and the
 * first chapter. The same rules on the standalone page and, scoped, on the
 * themed one.
 */
export const CONTENTS_CARD_STYLE = `
  .fa-contents { border: 1px solid rgba(127,127,127,.35); border-radius: 10px; padding: .75rem 1.25rem; margin: 1rem 0 1.5rem; background: rgba(127,127,127,.06); box-shadow: 0 1px 3px rgba(0,0,0,.08); }
  .fa-contents .fa-contents-title { margin: .25rem 0 .5rem; }
  /* Condensed, and no list numbers on the left (owner, 2026-11-29: "can
     condense TOC card. dont need numbers there on lhs"); nested rows indent
     as the rail's do ("same layout on LHS navbar and TOC card"). */
  .fa-contents ol { list-style: none; margin: 0 0 .35rem; padding-inline-start: 0; line-height: 1.3; }
  /* The rule above drops the browser's markers, but on the themed page
     just-the-docs numbers every ordered-list item itself, with
     ".main-content ol > li::before { content: counter(step-counter) }" (and
     lower-alpha one level down). That rule outranks a bare ".fa-contents li",
     so the card still showed "1", "a", "b" — drawn over the disclosure
     triangles of the expandable rows (owner, 2026-11-30: "it shows both the
     opening closing triangles as well as a b ... overlaid on top of each
     other"; 2026-12-01: "done need #s and letters"). The card carries its own
     numbers in the titles (I.1.1 …), so the theme's counters go, everywhere
     in it (qou bean qou-tocm). Scoped, the selector reads
     ".fa-doc .fa-contents ol > li::before", which outranks the theme's. */
  .fa-contents ol > li::before { content: none; display: none; }
  .fa-contents ol > li { counter-increment: none; }
  /* The triangle of a top-level row sits outside its text, so the top list
     keeps room for it inside the card's border instead of drawing it over the
     edge. */
  .fa-contents details.fa-contents-card > ol { padding-inline-start: 1rem; }
  .fa-contents ol ol { margin: .1rem 0; padding-inline-start: 1rem; font-size: .92em; }
  .fa-contents li { margin: .05rem 0; }
  .fa-contents summary { cursor: pointer; }
  .fa-contents summary.fa-contents-title { margin: .25rem 0 .5rem; }
  .fa-contents details:not([open]) > summary.fa-contents-title { margin-bottom: .25rem; }
  .fa-contents details.fa-contents-sub > summary { list-style-position: outside; }
  .fa-contents details.fa-contents-sub > ol { margin-top: .15rem; }
  /* On a touch screen every row that opens or closes is a 44 px target
     (owner, 2026-12-14: the triangles are "hard to click on touch schreen";
     qou bean uimb). The rows were 19-24 px tall at 412 px; the padding makes
     the whole summary row, triangle and title, the target. */
  @media (pointer: coarse) {
    .fa-contents summary { min-height: 44px; box-sizing: border-box; padding-block: .6rem; }
    .fa-contents summary.fa-contents-title { margin-block: 0; }
  }`;

const PAGE_STYLE = `<style>
  :root { color-scheme: light dark; --fg: #1b1b1b; --bg: #fdfdfb; --muted: #5b5b5b; --link: #0b5cad; }
  ${darkRules(`:root { --fg: #e8e8e6; --bg: #161616; --muted: #a8a8a4; --link: #7db4ff; }`)}
  body { margin: 0; font: 1.05rem/1.6 system-ui, sans-serif; color: var(--fg); background: var(--bg); }
  /* The column and its gutters belong to main, not body: the harness rail sets
     body padding-left to clear its strip, which replaced a body's own gutter and
     put the text flush against the rail (owner, 2026-10-05). No tag names in
     this comment: the rail injector finds the page's first body and main tags
     by text. */
  main { max-width: 46rem; margin: 0 auto; padding: 2rem 1.5rem 4rem; }
  a { color: var(--link); }
  a:focus-visible { outline: 3px solid var(--link); outline-offset: 2px; }
  h1, h2, h3 { line-height: 1.25; }
${tableStyle()}  :target, main [id] { scroll-margin-top: 1rem; }
  .katex-display { overflow-x: auto; overflow-y: hidden; }
  /* Nothing in the column may be wider than the screen. Display math is lazy:
     until KaTeX reaches it, it is a raw TeX line in a pre, and a long Lean name
     in code has no break point. Either one widened a phone's layout viewport
     to ~1500px, so the page shrank to half the screen and the header and the
     language menu were laid out for that width (mathlib4 preview, 2026-12-07). */
  main pre { overflow-x: auto; max-width: 100%; }
  main :is(p, li, td, dd) code { overflow-wrap: anywhere; }
  dfn.defterm { font-style: italic; font-weight: inherit; }
  .cite { color: var(--muted); }
  .fa-blk:empty { min-height: 3rem; }
  .fa-chap:not([data-filled]) { padding: .25rem 0 1rem; }
  .fa-chap-open { font: inherit; font-size: .85rem; cursor: pointer; }
  @media (pointer: coarse) { .fa-chap-open { min-height: 44px; padding-inline: .9rem; } }
  .fa-blk:not([data-filled]):empty::before { content: "Loading…"; display: block; padding: .75rem 0; color: var(--muted); font-size: .9rem; }
  .fa-blk-lost { padding: .75rem 0; color: var(--muted); font-size: .9rem; }
  .fa-one-page { font-size: .85rem; color: var(--muted); }
  .fa-downloads { font-size: .9rem; color: var(--muted); }
${CONTENTS_CARD_STYLE}
  /* A figure's drawing centred, its title under it centred at no more than
     67% of the column (owner, 2026-11-17; figure-numbers.ts moves the title). */
  .fa-numbered { margin: .75em 0; }
  .fa-numbered > p { max-width: 67%; margin: .2em auto; text-align: center; }
  .fa-numbered > p:has(> img), .fa-numbered > p:has(> svg), .fa-numbered > p:has(> object) { max-width: none; }
  .fa-numbered > p img, .fa-numbered > p object { margin-inline: auto; }
  .fa-numbered-table > p { max-width: none; margin-inline: 0; text-align: start; }
  @media (max-width: 49.99rem) { .fa-numbered > p { max-width: none; } }
  .fa-live-figure, .fa-live-figure img { display: block; max-width: 100%; height: auto; }
  .fa-live-figure-note { display: block; font-size: .85rem; color: var(--muted); }
</style>`;

/** A page's language, its direction, and what else its head carries (the `hreflang` links of a translated document). */
export interface PageMeta {
  lang?: string;
  dir?: "ltr" | "rtl";
  head?: string;
}

/** A readable page shell. Light and dark follow the reader's system setting. */
export function page(title: string, body: string, math?: MathOptions, tail = "", meta: PageMeta = {}): string {
  return `<!doctype html>
<html lang="${esc(meta.lang ?? "en")}"${meta.dir === "rtl" ? ` dir="rtl"` : ""}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
${PAGE_STYLE}${math ? mathHead(math) : ""}${meta.head ?? ""}
</head>
<body>
<main>
${body}
</main>${tail}
</body>
</html>
`;
}

// ── Themed pages: the document inside the site's layout (--document-layout) ─
//
// A standalone page wears only the injected rail. On a folio site that Jekyll
// builds, the document page can instead name the site's layout, as the landing
// can (`landingPage`), and wear the full chrome: top bar, search, sidebar.
// Inside the layout the standalone page's stylesheet would restyle the theme
// (`:root`, `body`, `main`, `a`, `table`), so a themed page carries its own,
// every rule under {@link DOC_CLASS}, and inherits the theme's colours and
// type. The page is built standalone first, so [edit]/[feedback] (which need
// the head and body tags) go in the one way, and is then taken apart.

export { DOC_CLASS };

/** The themed page's own rules: what the standalone stylesheet does that the theme does not. */
const THEMED_STYLE = `
.${DOC_CLASS} :target, .${DOC_CLASS} [id] { scroll-margin-top: 4rem; }
.${DOC_CLASS} .katex-display { overflow-x: auto; overflow-y: hidden; }
.${DOC_CLASS} dfn.defterm { font-style: italic; font-weight: inherit; }
.${DOC_CLASS} .cite { opacity: .72; }
.${DOC_CLASS} .fa-blk:empty { min-height: 3rem; }
.${DOC_CLASS} .fa-chap:not([data-filled]) { padding: .25rem 0 1rem; }
.${DOC_CLASS} .fa-chap-open { font: inherit; font-size: .85rem; cursor: pointer; }
@media (pointer: coarse) { .${DOC_CLASS} .fa-chap-open { min-height: 44px; padding-inline: .9rem; } }
.${DOC_CLASS} .fa-blk:not([data-filled]):empty::before { content: "Loading…"; display: block; padding: .75rem 0; opacity: .6; font-size: .9rem; }
.${DOC_CLASS} .fa-blk-lost { padding: .75rem 0; opacity: .75; font-size: .9rem; }
.${DOC_CLASS} .fa-one-page { font-size: .85rem; opacity: .72; }
.${DOC_CLASS} .fa-downloads { font-size: .9rem; }
${scopeCss(CONTENTS_CARD_STYLE, `.${DOC_CLASS}`)}
.${DOC_CLASS} .pc-bar { position: static; background: none; }
${tableStyle(`.${DOC_CLASS}`)}`;

/** A layout name as front matter may carry it, or a throw. */
function layoutName(layout: string, what: string): string {
  if (!/^[A-Za-z0-9_-]+$/.test(layout)) throw new Error(`${what} layout ${JSON.stringify(layout)} is not a layout name`);
  return layout;
}

/**
 * Give each heading the assembly anchored an `id` of its own, `h-<label>`, so
 * the theme's "On this page" (docs-ui.js, which lists `h2[id]`/`h3[id]`) has
 * destinations. The anchor before the heading keeps its id, which every
 * existing link uses. Unique against every id on the page; a heading that
 * already has an id is left alone.
 */
export function headingIds(html: string): string {
  const taken = new Set(idsIn(html));
  return html.replace(/(<p><a id="([^"]+)"><\/a><\/p>\s*<(h[1-6]))(\s[^>]*)?>/g, (m, lead: string, label: string, _tag: string, attrs = "") => {
    if (/\sid=/.test(attrs)) return m;
    let id = `h-${label}`;
    for (let n = 2; taken.has(id); n++) id = `h-${label}-${n}`;
    taken.add(id);
    return `${lead} id="${id}"${attrs}>`;
  });
}

/**
 * The markers that put a page's whole text in the site's search, as a scope
 * of its own (`search-split.ts` in cat-harness-tools): read after the build,
 * since the page is out of the theme's index, and indexed as one document
 * whose hits open at `./`, the page's directory. Owner, 2026-11-28: *"Papers
 * and folio should have the search that should be part of a harness
 * feature"*.
 */
export const SEARCH_DOCUMENT_MARKERS = SEARCH_POST_BUILD_META + searchDocumentMeta("./");

/** A standalone page with {@link SEARCH_DOCUMENT_MARKERS} in its head. */
export function searchableDocument(html: string): string {
  return html.replace("</head>", `${SEARCH_DOCUMENT_MARKERS}\n</head>`);
}

/**
 * A standalone document page (from {@link page}, actions already injected) as
 * a JEKYLL page in `layout`: front matter, then one Liquid raw block holding
 * the scoped styles, the head's scripts and stylesheet links (KaTeX), the
 * document in a `div.fa-doc`, the page's trailing scripts, and
 * {@link DOCUMENT_END_MARKER} where a later step adds to the page. Out of
 * the theme's search (`search_exclude`): the page is far larger than the
 * theme's index wants. With `search`, it carries {@link SEARCH_DOCUMENT_MARKERS},
 * so the site's search gives its text a scope of its own instead.
 */
/** What a themed page's front matter tells the harness chrome about its languages (head_custom.html `fa-translation-meta`). */
export interface PageLocales {
  /** Every language the page is published in, the source included. */
  available?: readonly string[];
  /** On a translated page: its review state and the source it was translated from. */
  status?: string;
  source?: string;
}

export function themedDocumentPage(layout: string, title: string, html: string, lang?: string, locales: PageLocales = {}, search = false): string {
  layoutName(layout, "document");
  const h0 = html.indexOf("<head>\n");
  const h1 = html.indexOf("</head>");
  const b0 = html.indexOf("<body>\n<main>\n");
  const b1 = html.lastIndexOf("</body>");
  if (h0 < 0 || h1 < h0 || b0 < h1 || b1 < b0) throw new Error("themedDocumentPage: not a page this command built");
  let head = html.slice(h0 + "<head>\n".length, h1);
  if (!head.includes(PAGE_STYLE)) throw new Error("themedDocumentPage: the page's stylesheet is not the standalone one");
  head = head.replace(PAGE_STYLE, "").replace(/<meta [^>]*>\n?/g, "").replace(/<title>[\s\S]*?<\/title>\n?/, "");
  const styles: string[] = [];
  head = head.replace(/<style>([\s\S]*?)<\/style>/g, (_m, css: string) => (styles.push(scopeCss(css, `.${DOC_CLASS}`)), ""));
  const inner = html.slice(b0 + "<body>\n<main>\n".length, b1);
  const end = inner.lastIndexOf("\n</main>");
  if (end < 0) throw new Error("themedDocumentPage: the page has no main column");
  const body = [
    `<style>${THEMED_STYLE}${styles.join("")}</style>`,
    ...(head.trim() ? [head.trim()] : []),
    `<div class="${DOC_CLASS}">`,
    inner.slice(0, end),
    `</div>${inner.slice(end + "\n</main>".length).replace(/\n+$/, "")}`,
    ...(search ? [SEARCH_DOCUMENT_MARKERS] : []),
    DOCUMENT_END_MARKER,
  ].join("\n");
  // `available_locales` is what the language menu and the coverage badge read:
  // without it every translation showed struck through and the badge read
  // "1/6 languages" (owner, 2026-11-29: "shows no translations").
  const loc = [
    ...(locales.available?.length ? [`available_locales: ${JSON.stringify([...locales.available])}`] : []),
    ...(locales.status ? [`translation_status: ${JSON.stringify(locales.status)}`] : []),
    ...(locales.source ? [`translation_source: ${JSON.stringify(locales.source)}`] : []),
  ];
  return [`---`, `layout: ${layout}`, `title: ${JSON.stringify(title)}`, ...(lang ? [`lang: ${JSON.stringify(lang)}`] : []), ...loc, `search_exclude: true`, `---`, ...wrapRaw(body), ``].join("\n");
}

/**
 * The page's contents, declared for the harness rail (owner, 2026-10-07:
 * *"LHS navbar should show page TOCs"*). The rail indexes headings that carry
 * an `id`, and a document's headings carry none: the assembly writes each
 * chapter's and section's label as an anchor JUST BEFORE its heading
 * (`<p><a id="sec:1-1"></a></p>` then `<h3>`), because those ids are what the
 * review page, the change-sets and the comment notes link to. So the index is
 * declared, pointing at those anchors, rather than moving an id every other
 * link already depends on.
 *
 * Chapters are rows and their sections are the rows' children, one level, as
 * the declaration allows. A heading with no anchor before it is not a
 * destination and is left out. Absent when fewer than two rows result: an
 * index of the one chapter in view is a menu that does nothing.
 */
export function pageContents(html: string): string {
  const entries = contentsEntries(html);
  return entries.length < 2 ? "" : visualiserNavDeclaration(entries) + "\n";
}

/** A row of the page's contents: a Part's rows are its chapters, a chapter's its sections. */
interface ContentsRow { label: string; href: string; part?: boolean; items?: ContentsRow[]; /** The label as HTML, its math kept as `code.math-inline` for KaTeX. */ html?: string }

/** A heading's inline math, kept so KaTeX sets it in the Contents card as it does in the heading. */
const INLINE_MATH = /<code class="[^"]*\bmath-inline\b[^"]*">[\s\S]*?<\/code>/g;

/**
 * A heading as the Contents card writes it: its text, escaped, with its inline
 * math kept as the `code.math-inline` element KaTeX renders (owner,
 * 2026-11-29: the card showed `\mathrm{SU}(2)` and `\mathfrak{V}` as raw TeX,
 * because the label was the heading's text and the math lost its element).
 * A heading's `.fa-num` number is kept the same way. Every other tag is
 * dropped, as the plain label drops it.
 */
export function contentsLabelHtml(h: string): string {
  const kept: string[] = [];
  // A heading's own number (`<span class="fa-num">II.1</span>`, section-numbers.ts)
  // is kept as its element too, so the rail can read it from the card.
  const marked = h.replace(INLINE_MATH, (m) => `\u0000${kept.push(m) - 1}\u0000`).replace(/<span class="fa-num">[^<]*<\/span>/g, (m) => `\u0000${kept.push(m) - 1}\u0000`);
  let t = "";
  let inTag = false;
  for (const ch of marked) {
    if (ch === "<") inTag = true;
    else if (ch === ">" && inTag) inTag = false;
    else if (!inTag) t += ch;
  }
  // The text between tags is already HTML (its entities encoded), so it is
  // written back as it stands; only a bare "<" or "&" is escaped.
  t = t.replace(/&(?!(?:[a-z]+|#\d+|#x[0-9a-f]+);)/gi, "&amp;").replace(/\s+/g, " ").trim();
  return t.replace(/\u0000(\d+)\u0000/g, (_m, i: string) => kept[Number(i)]!);
}

/** The characters outside tags, by a scan, so nothing half-stripped is left to read as markup. */
function outsideTags(h: string): string {
  let t = "";
  let inTag = false;
  for (const ch of h) {
    if (ch === "<") inTag = true;
    else if (ch === ">" && inTag) inTag = false;
    else if (!inTag) t += ch;
  }
  return t;
}

/** An origin remote on github.com itself, by its host, not a substring anywhere in the URL. */
const GITHUB_ORIGIN = /^(?:https?:\/\/(?:[^@/]+@)?github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)/;

/** Greek letters and common operators a contents label can show as text, where KaTeX does not run (the rail's JSON). */
const TEX_TEXT: Record<string, string> = {
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ε", varepsilon: "ε", zeta: "ζ", eta: "η", theta: "θ", vartheta: "ϑ", iota: "ι", kappa: "κ",
  lambda: "λ", mu: "μ", nu: "ν", xi: "ξ", pi: "π", varpi: "ϖ", rho: "ρ", varrho: "ϱ", sigma: "σ", varsigma: "ς", tau: "τ", upsilon: "υ", phi: "φ", varphi: "φ",
  chi: "χ", psi: "ψ", omega: "ω", Gamma: "Γ", Delta: "Δ", Theta: "Θ", Lambda: "Λ", Xi: "Ξ", Pi: "Π", Sigma: "Σ", Upsilon: "Υ", Phi: "Φ", Psi: "Ψ", Omega: "Ω",
  otimes: "⊗", oplus: "⊕", times: "×", cdot: "·", to: "→", infty: "∞", leq: "≤", geq: "≥", le: "≤", ge: "≥", neq: "≠", in: "∈", partial: "∂", hbar: "ħ", ell: "ℓ",
  // Named operators read as their own names (owner, 2026-12-05: "$x \\log x$" lost its log).
  log: "log", ln: "ln", exp: "exp", sin: "sin", cos: "cos", tan: "tan", det: "det", dim: "dim", ker: "ker", deg: "deg", gcd: "gcd", lim: "lim", max: "max", min: "min", sup: "sup", inf: "inf",
};

/**
 * Inline TeX as plain text, for a place that cannot typeset it: `\chi` -> χ,
 * `\mathrm{tr}_M` -> tr_M, `\mathfrak{V}` -> V. Never leaves a backslash
 * command for a reader to see (owner, 2026-11-29: the contents showed
 * "\Delta\mathrm{tr}_M machinery").
 */
export function texToText(tex: string): string {
  // One pass, command by command: `\Delta\mathrm{tr}` must not first become `\Deltatr`.
  const FONT = /^(?:mathrm|mathbf|mathit|mathsf|mathcal|mathfrak|mathbb|operatorname|text|textrm|textit|boldsymbol|mathscr)$/;
  return tex
    .replace(/\\([A-Za-z]+)\s*(?:\{([^{}]*)\})?/g, (m, name: string, arg: string | undefined) =>
      FONT.test(name)
        ? (arg ?? "")
        : // A named operator keeps the space after it: `\log x` is "log x", not "logx".
          (TEX_TEXT[name] ?? "") + (arg === undefined && /^[a-z]+$/.test(TEX_TEXT[name] ?? "") && /\s$/.test(m) ? " " : "") + (arg ?? ""))
    .replace(/\\[,;:! ]/g, " ")
    .replace(/[{}]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * The Parts (`h2.fa-part`, {@link withParts}), chapters (`h2`) and sections
 * (`h3`) that carry an anchor, in document order. A chapter after a Part
 * heading is that Part's row; one before the first Part (an introduction)
 * stays at the top.
 */
function contentsTree(html: string): ContentsRow[] {
  const entries: ContentsRow[] = [];
  // The characters outside tags, read by a scan rather than a tag-stripping
  // regex (nothing half-stripped is left to read as markup), then the
  // entities decoded in one pass. The labels are data for the rail's JSON and
  // are escaped again wherever they are written as HTML.
  const text = (h: string) => {
    let t = "";
    let inTag = false;
    for (const ch of h) {
      if (ch === "<") inTag = true;
      else if (ch === ">" && inTag) inTag = false;
      else if (!inTag) t += ch;
    }
    const ent: Record<string, string> = { quot: '"', lt: "<", gt: ">", "#x27": "'", "#39": "'", amp: "&" };
    return t.replace(/&(quot|lt|gt|#x27|#39|amp);/g, (_m, e: string) => ent[e]!).replace(/\s+/g, " ").trim();
  };
  // A heading's math is `code.math-inline` until KaTeX runs; read as text, its
  // TeX source would reach the contents raw. Each is held out by a marker, so
  // the plain label gets a text fallback and the HTML label keeps the math.
  const MATH = /<code class="[^"]*\bmath-inline\b[^"]*">([\s\S]*?)<\/code>/g;
  const escHtml = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const labels = (h: string): { label: string; html?: string } => {
    const tex: string[] = [];
    const marked = text(h.replace(MATH, (_m, t: string) => `\uE000${tex.push(text(t)) - 1}\uE001`));
    if (!tex.length) return { label: marked };
    const label = marked.replace(/\uE000(\d+)\uE001/g, (_m, i: string) => texToText(tex[Number(i)]!)).replace(/\s+/g, " ").trim();
    const html = escHtml(marked).replace(/\uE000(\d+)\uE001/g, (_m, i: string) => `<code class="math-inline">${escHtml(tex[Number(i)]!)}</code>`);
    return { label, html };
  };
  let part: ContentsRow | undefined;
  let chapter: ContentsRow | undefined;
  const re = /<p><a id="([^"]+)"><\/a><\/p>\s*<(h2|h3)\b([^>]*)>([\s\S]*?)<\/\2>/g;
  for (const m of html.matchAll(re)) {
    const row: ContentsRow = { ...labels(m[4]!), html: contentsLabelHtml(m[4]!), href: `#${m[1]}` };
    if (!row.label) continue;
    if (m[2] === "h2" && /\bclass="[^"]*\bfa-part\b/.test(m[3]!)) {
      part = { ...row, part: true };
      chapter = undefined;
      entries.push(part);
    } else if (m[2] === "h2") {
      chapter = row;
      if (part) part.items = [...(part.items ?? []), row];
      else entries.push(row);
    } else if (chapter) chapter.items = [...(chapter.items ?? []), row];
    else if (part) part.items = [...(part.items ?? []), row];
    else entries.push(row);
  }
  return entries;
}

/**
 * {@link contentsTree} as the rail declares it: two levels. Under a Part its
 * chapters, without their sections (the rail folds one level); under a
 * chapter its sections.
 */
function contentsEntries(html: string): VisualiserNavEntry[] {
  return contentsTree(html).map((r) => ({
    label: r.label,
    href: r.href,
    ...(r.items?.length ? { items: r.items.map((c) => ({ label: c.label, href: c.href })) } : {}),
  }));
}

/** A Part's number as a book prints it. */
export function romanNumeral(n: number): string {
  const table: [number, string][] = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
  let out = "";
  for (const [v, r] of table) while (n >= v) { out += r; n -= v; }
  return out;
}

/** Where each Part of a paper begins: the chapter that carries its `partTitle`. */
export interface PartStart {
  chapter: string;
  n: number;
  title: string;
  dir?: string;
  /** Every chapter directory of the Part, in manifest order. */
  dirs?: string[];
  /** A Part that opens at or after the first annex (`appendix-`/`annex-`): its chapters are lettered, and it is not a volume, so it has no number. */
  annex?: boolean;
  /** The Part's scope, one paragraph (`partSummary` on the chapter reference that opens it). */
  summary?: string;
  /** The Part's own page, relative to the document's page ({@link partPageDir}). */
  href?: string;
}

const ANNEX_DIR = /^(appendix|annex)-/;

/** A Part's number as the site prints it: `0` for the front matter, then I, II, … as the PDF numbers its Parts. */
export function partNumber(p: Pick<PartStart, "n">): string {
  return p.n === 0 ? "0" : romanNumeral(p.n);
}

/** A Part's own page, under the document's: `vol-0`, `vol-ii`, …, or `part-<n>` for a Part that is not a volume. */
export function partPageDir(p: Pick<PartStart, "n" | "annex">): string {
  return p.annex ? `part-${p.n}` : `vol-${partNumber(p).toLowerCase()}`;
}

/**
 * The Parts a paper declares (`partTitle` on a chapter reference: the PDF
 * prints a `\part` there), numbered from 1 as LaTeX numbers them. A Part
 * whose first chapter has no label has nowhere to go on the page and is left
 * out, but still counts, so the numbers match the PDF.
 */
export async function documentParts(manifestPath: string): Promise<PartStart[]> {
  const docDir = dirname(manifestPath);
  const paper = (await import(manifestPath)).default as Paper;
  const parts: PartStart[] = [];
  let n = 0;
  // Vol 0: the chapters before the first declared Part (the introduction and
  // the other front matter) are a volume of their own (owner, 2026-11-29:
  // "Vol 0 = intro + authrontoes + etc."). Only when some Part is declared.
  const first = paper.chapters[0];
  // The chapter directories of the Part being read, whether or not it is kept.
  let dirs: string[] = [];
  if (first && !first.partTitle?.trim() && paper.chapters.some((c) => c.partTitle?.trim())) {
    const chPath = join(docDir, first.dir, `${first.dir}.ts`);
    const label = existsSync(chPath) ? ((await import(chPath)).default as Chapter).label : undefined;
    // Its scope, if any, is on its first chapter's reference, which carries no partTitle.
    const summary = (first as { partSummary?: string }).partSummary?.trim();
    if (label) parts.push({ chapter: label, n: 0, title: "Front matter", dir: first.dir, dirs, ...(summary ? { summary } : {}) });
  }
  let annex = false;
  for (const chRef of paper.chapters) {
    if (ANNEX_DIR.test(chRef.dir)) annex = true;
    const title = chRef.partTitle?.trim();
    if (!title) { dirs.push(chRef.dir); continue; }
    n++;
    dirs = [chRef.dir];
    const chPath = join(docDir, chRef.dir, `${chRef.dir}.ts`);
    if (!existsSync(chPath)) continue;
    const label = ((await import(chPath)).default as Chapter).label;
    const summary = (chRef as { partSummary?: string }).partSummary?.trim();
    if (label) parts.push({ chapter: label, n, title, dir: chRef.dir, dirs, ...(annex ? { annex } : {}), ...(summary ? { summary } : {}) });
  }
  return parts;
}

/**
 * Each Part's heading, just before its first chapter's anchor (owner,
 * 2026-11-28: "toplevel of displayed content not displayed" — the PDF had
 * Parts I-IV and the page, its contents and the rail had none). An `h2` with
 * its own anchor, so the contents and the rail list it as the top level, and
 * reads "Part II Structural Mechanics", which the rail shows as `II`.
 */
export function withParts(html: string, parts: readonly PartStart[], render: (t: string) => string = escapeText, label: (n: string) => string = (n) => `Vol ${n}`): string {
  let out = html;
  for (const p of parts) {
    const at = out.indexOf(`<p><a id="${p.chapter}"></a></p>`);
    if (at < 0) continue;
    // A Part that is not a volume (the appendices) is headed by its title alone.
    const num = p.annex ? "" : `<span class="fa-part-num">${render(label(partNumber(p)))}</span> `;
    // Its scope and its own page, under the heading and outside it, so the
    // contents and the rail still read the heading alone.
    const page = p.href ? `${p.summary ? " " : ""}<a class="fa-part-page" href="${esc(p.href)}">Overview and key results \u2192</a>` : "";
    const lead = p.summary || page ? `<p class="fa-part-lead">${p.summary ? partSummaryHtml(p.summary) : ""}${page}</p>\n` : "";
    const head = `<p><a id="part-${p.n}"></a></p>\n<h2 class="fa-part">${num}<span class="fa-part-title">${render(p.title)}</span></h2>\n${lead}`;
    out = out.slice(0, at) + head + out.slice(at);
  }
  return out;
}

/** A Part's scope as HTML: escaped prose, TeX ligatures read ({@link texProse}), `$…$` left for KaTeX as `code.math-inline`. */
export function partSummaryHtml(text: string): string {
  return texProse(text)
    .split(/(\$[^$]+\$)/)
    .map((part, i) => (i % 2 ? `<code class="math-inline">${escapeText(part.slice(1, -1))}</code>` : escapeText(part)))
    .join("");
}

/** The tag a block carries to be listed among its Part's key results (owner, 2026-12-03: "key results are highlighted"). */
export const KEY_RESULT_TAG = "key-result";

/** A block a Part lists as a key result. */
export interface PartKeyResult { label: string; title: string; kind?: string; dir: string }

/** One chapter as a Part's page lists it. */
export interface PartChapter { dir: string; label?: string; title: string }

/**
 * Each chapter's title and label, and every block tagged {@link KEY_RESULT_TAG},
 * in manifest order, read from the chapter manifests and the blocks' own.
 */
export async function partContents(manifestPath: string, tag = KEY_RESULT_TAG): Promise<{ chapters: Map<string, PartChapter>; keyResults: PartKeyResult[] }> {
  const docDir = dirname(manifestPath);
  const paper = (await import(manifestPath)).default as Paper;
  const chapters = new Map<string, PartChapter>();
  const keyResults: PartKeyResult[] = [];
  for (const chRef of paper.chapters) {
    const chDir = join(docDir, chRef.dir);
    const chPath = join(chDir, `${chRef.dir}.ts`);
    if (!existsSync(chPath)) continue;
    const chapter = (await import(chPath)).default as Chapter;
    chapters.set(chRef.dir, { dir: chRef.dir, ...(chapter.label ? { label: chapter.label } : {}), title: chapter.title ?? chRef.dir });
    const walk = async (secs: Array<Section | SectionRef>) => {
      for (const sec of secs) {
        if (isRef(sec)) continue;
        for (const root of sec.blocks) {
          const ts = join(chDir, `${root}.ts`);
          if (!existsSync(ts)) continue;
          const b = (await import(ts)).default as { label?: string; title?: string; kind?: string; tags?: string[] };
          if (b.label && b.tags?.includes(tag)) keyResults.push({ label: b.label, title: b.title ?? b.label, ...(b.kind ? { kind: b.kind } : {}), dir: chRef.dir });
        }
        if (sec.subsections) await walk(sec.subsections);
      }
    };
    await walk(chapter.sections);
  }
  return { chapters, keyResults };
}

/**
 * A Part's own page (bean qou-uivm, owner 2026-12-11): its heading, its scope,
 * its chapters and its key results, each linked into the document. The front
 * matter's page (Vol 0) also lists every other Part with its scope and key
 * results, so a reader who starts there sees where the results are (owner,
 * 2026-11-28: "Volume 0 is the entry point that tells a physicist where the
 * results and key formulas are"). Links are relative to the Part's page, one
 * directory under the document's; `blockHref` gives a block's own page, from
 * the document's page, when it has one.
 */
export function partPageBody(
  doc: { title: string },
  part: PartStart,
  parts: readonly PartStart[],
  contents: { chapters: ReadonlyMap<string, PartChapter>; keyResults: readonly PartKeyResult[] },
  blockHref: (label: string) => string | undefined = () => undefined,
  label: (n: string) => string = (n) => `Vol ${n}`,
): string {
  const up = (h: string) => (/^[a-z]+:|^\//i.test(h) ? h : `../${h}`);
  const heading = (p: PartStart) => (p.annex ? escapeText(p.title) : `${escapeText(label(partNumber(p)))} \u00b7 ${escapeText(p.title)}`);
  const resultsOf = (p: PartStart) => contents.keyResults.filter((r) => (p.dirs ?? []).includes(r.dir));
  const resultList = (p: PartStart) => {
    const rs = resultsOf(p);
    if (!rs.length) return `<p class="fa-part-none">No key result of this part is marked yet.</p>`;
    return `<ul class="fa-part-results">\n${rs.map((r) => {
      const href = blockHref(r.label);
      const chapter = contents.chapters.get(r.dir)?.title;
      return `<li><a href="${esc(href ? up(href) : `../index.html#${r.label}`)}">${escapeText(r.title)}</a>${r.kind ? ` <span class="fa-part-kind">${escapeText(r.kind)}</span>` : ""}${chapter ? ` <span class="fa-part-in">in ${escapeText(chapter)}</span>` : ""}</li>`;
    }).join("\n")}\n</ul>`;
  };
  const chapterList = (p: PartStart) =>
    `<ol class="fa-part-chapters">\n${(p.dirs ?? []).map((d) => contents.chapters.get(d)).filter((c): c is PartChapter => !!c).map((c) =>
      `<li>${c.label ? `<a href="../index.html#${esc(c.label)}">${escapeText(c.title)}</a>` : escapeText(c.title)}</li>`).join("\n")}\n</ol>`;
  const out = [
    `<p class="fa-part-up"><a href="../index.html">\u2190 ${escapeText(doc.title)}</a></p>`,
    `<h1 class="fa-part">${heading(part)}</h1>`,
    part.summary ? `<p class="fa-part-lead">${partSummaryHtml(part.summary)}</p>` : "",
    `<h2>Chapters</h2>`,
    chapterList(part),
    `<h2>Key results</h2>`,
    resultList(part),
  ];
  if (part.n === 0) {
    out.push(`<h2>Where the results are</h2>`);
    for (const p of parts) {
      if (p === part) continue;
      out.push(`<h3><a href="../${esc(partPageDir(p))}/index.html">${heading(p)}</a></h3>`);
      if (p.summary) out.push(`<p>${partSummaryHtml(p.summary)}</p>`);
      out.push(resultList(p));
    }
  }
  return out.filter(Boolean).join("\n");
}

/**
 * Each Part's title in `locale`, from the catalogue of the chapter that opens
 * it (`translations/<locale>/<chapter>.po`, then the folio-wide and inherited
 * ones, as a chapter title is resolved), msgctxt "title". A title with no
 * translation stays the source's.
 */
export function translatedParts(manifestPath: string, parts: readonly PartStart[], locale: string): PartStart[] {
  if (!parts.length) return [...parts];
  const docDir = dirname(manifestPath);
  // A translation links no Part page: the Part pages are written in the source language only.
  const folioRoot = [resolve(docDir, "..", ".."), resolve(docDir, "..")].find((p) => existsSync(join(p, "translations"))) ?? docDir;
  const ctx = poResolveContext(folioRoot);
  return parts.map((p) => {
    if (!p.dir) return p;
    const map = mergePoSources(resolvePoSources({ folioRoot, locale, chapterSlug: p.dir, blockStem: p.dir }, ctx), parsePo);
    const { href: _page, ...rest } = p;
    return { ...rest, title: translateManifestText(p.title, map, "title") };
  });
}

const escapeText = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * A "Contents" list in the document itself, under its title (owner,
 * 2026-11-16: the handbook's page had its contents only in the side panel,
 * where a reader on a phone does not see it). The same chapters and sections
 * as the side panel ({@link pageContents}), each a link to its anchor, then
 * the numbered figures and tables by their captions. Not a
 * heading, so neither the theme's sidebar nor a lazy page's folding counts it
 * as a chapter. Absent when the document already has a "Contents" heading of
 * its own, or fewer than two chapters.
 */
/**
 * A back-matter index the Contents card and the rail list after the figures
 * and tables (owner, 2026-12-15: "need indices like bibliography, glossary in
 * the TOC and LHS navbar"): a bibliography, a glossary, a notation register,
 * an index of definitions. `href` is an anchor on the page (`#sec:...`) or a
 * page of the site, relative to the document's page, as the build command
 * gives it (`--index "Glossary=#sec:glossary"`). The folio names its indices;
 * the builder guesses none, since a section titled "Glossary" in one folio is
 * a chapter's local list in another. An anchor a document does not hold is
 * left off that document's card, so one list serves every document of a folio
 * whose back matter only some of them carry.
 */
export interface DocumentIndexLink {
  label: string;
  href: string;
}

/** The class that marks the indices' list in the card, which the rail reads (cat-harness-tools `contentsTreeOf`). */
export const CONTENTS_INDICES_CLASS = "fa-contents-indices";

/**
 * One `--index` value, `<label>=<href>`, split at its first `=`. Undefined
 * when either side is empty, or when the href is not an anchor or a relative
 * or http(s) address: a `javascript:` or `data:` link is never written.
 */
export function parseDocumentIndex(arg: string): DocumentIndexLink | undefined {
  const i = arg.indexOf("=");
  if (i <= 0) return undefined;
  const label = arg.slice(0, i).trim();
  const href = arg.slice(i + 1).trim();
  if (!label || !href) return undefined;
  if (/^[a-z][a-z0-9+.-]*:/i.test(href) && !/^https?:/i.test(href)) return undefined;
  return { label, href };
}

export function contentsList(html: string, indices: readonly DocumentIndexLink[] = []): string {
  // A document's OWN contents comes before its first chapter. A "Contents"
  // heading further down is a section inside some block (qou's
  // multi-link-jones-q1-extension block has a "## Contents" section), and it
  // took the whole paper's list away (owner, 2026-11-28: "TOC should be a card
  // like other sites" — the QOU page had no contents at all).
  const firstChapter = html.search(/<p><a id="[^"]+"><\/a><\/p>\s*<h2\b/);
  const front = firstChapter < 0 ? html : html.slice(0, firstChapter);
  if (/<h[1-6]\b[^>]*>\s*(table of )?contents\s*<\/h[1-6]>/i.test(front)) return "";
  const entries = contentsTree(html);
  if (entries.length < 2) return "";
  const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  type Row = { label: string; href?: string; items?: readonly Row[]; html?: string };
  // A Part's or a chapter's entries fold, closed when the page loads (owner,
  // 2026-11-29: "sub-vol/top-levle should be intially collapsed"); its own
  // link stays in the summary, so the entry is still one click from its text.
  const list = (rows: readonly Row[]): string =>
    `<ol>${rows.map((r) => {
      const link = `<a href="${esc(r.href ?? "")}">${r.html ?? esc(r.label)}</a>`;
      return `<li>${r.items?.length ? `<details class="fa-contents-sub"><summary>${link}</summary>${list(r.items)}</details>` : link}</li>`;
    }).join("")}</ol>`;
  const numbered = (kind: string) => {
    const rows: Row[] = [];
    const re = new RegExp(`<strong>(${kind} [^<]+?)\\.?</strong>\\s*(?:<em>([\\s\\S]*?)</em>)?\\s*<a href="#([^"]+)" class="block-anchor"`, "g");
    for (const m of html.matchAll(re)) {
      // A block whose heading carries no caption (one numbered by
      // figure-numbers.ts) prints it as the last italic line of its frame.
      let words: string | undefined = m[2];
      if (words === undefined) {
        const end = html.indexOf("</div>", m.index! + m[0].length);
        const frame = end < 0 ? "" : html.slice(m.index! + m[0].length, end);
        words = /^([\s\S]*?)<\/em><\/p>\s*$/.exec(frame.split("<p><em>").pop() ?? "")?.[1];
      }
      // The caption's words; escaped again below, before they reach the page.
      // Its inline math stays the `code.math-inline` element KaTeX sets, as a
      // heading's does (owner, 2026-11-29: the Figures list printed
      // "q \to 0" and "\sigma_0^4\sigma_1^{-1}" as raw TeX, because the
      // caption was read as text and its math lost its element).
      const raw = words ?? "";
      const caption = outsideTags(raw.replace(INLINE_MATH, (c) => texToText(outsideTags(c)))).trim();
      const captionHtml = contentsLabelHtml(raw);
      rows.push({ label: caption ? `${m[1]}. ${caption}` : m[1]!, href: `#${m[3]}`, ...(captionHtml ? { html: `${esc(m[1]!)}. ${captionHtml}` } : {}) });
    }
    // Folded: a paper's figures and tables run to hundreds of rows, and the
    // card is read for its chapters first.
    return rows.length ? `<details class="fa-contents-more"><summary class="fa-contents-title"><strong>${kind === "Figure" ? "Figures" : "Tables"}</strong> (${rows.length})</summary>\n${list(rows)}\n</details>\n` : "";
  };
  // The card folds (owner, 2026-11-29: "make content panelcard collapsbel"):
  // open when the page loads, closed by its title. A summary is not a
  // heading, so the side panel and a lazy page's folding still do not count it.
  // The indices, open: a handful of rows, read for themselves, unlike the
  // hundreds of figures and tables above them.
  const here = indices.filter((x) => !x.href.startsWith("#") || html.includes(`id="${x.href.slice(1)}"`));
  const indexRows = here.map((x) => `<li><a href="${esc(x.href)}">${esc(x.label)}</a></li>`).join("");
  const indexList = here.length ? `<details class="fa-contents-more" open><summary class="fa-contents-title"><strong>Indices</strong></summary>\n<ol class="${CONTENTS_INDICES_CLASS}">${indexRows}</ol>\n</details>\n` : "";
  return `<nav class="fa-contents" aria-label="Contents">\n<details class="fa-contents-card" open>\n<summary class="fa-contents-title"><strong>Contents</strong></summary>\n${list(entries)}\n${numbered("Figure")}${numbered("Table")}${indexList}</details>\n</nav>\n`;
}

// ── Lazy pages: the block text as data (bean v433, owner 2026-10-06) ────────
//
// *"that can be dynamic JS load of KG, as should of rest of content"*. A large
// document's page is a SHELL: every heading, every block anchor (so links, the
// review page, [edit]/[feedback] and the comment notes all still find their
// block) and an empty placeholder per block. Each block's rendered HTML is
// published as data, `<slug>/blocks/NNN.json`, in document order, a chunk of
// {@link LAZY_CHUNK} blocks each. The page loads the chunks near the reader,
// then the rest in idle time. `index.hydrated.html` is the whole document on one page,
// as before: a `file://` open (where fetch fails), a reader without
// JavaScript, and any tool that wants the text in the page all get that.
//
// Small documents stay one page: below {@link LAZY_THRESHOLD} blocks there is
// nothing to save, and one file is simpler to read and to test. Searching the
// comments is the dashboard's job (owner: "only the visualizer search for the
// PCs"), so nothing here needs the text in the page to be findable at once.

// ── The knowledge graph, published (owner 2026-10-14) ───────────────────────
//
// Every block is a KG node: its `<block>.jsonld`, written by
// `gen-block-jsonld.ts` and committed beside it. Bean v433 was asked for a
// *"dynamic JS load of KG"* and published rendered HTML only, and this
// builder never read a node, so a document folio's site carried no graph at
// all, and a folio that had never generated one looked no different
// (litlfred/dth-hrh, found 2026-10-14). The nodes are now published as data,
// one per block under `kg/` and all together in `graph.jsonld`, and a node
// that is missing, or that differs from what the generator would write now,
// fails the build: a site whose graph is silently absent or out of date is
// the failure this replaces.

/**
 * Whether a committed node differs from `current` ONLY by the old shared
 * `@base` (cat-harness-tools#2454's `awaitingRebase`). Read off the module
 * rather than imported by name, so a checkout pinned before #2454 still
 * builds: there the write boundary moves no base, a committed node never
 * differs that way, and the answer is `false`.
 */
const awaitingRebase: (committed: string | undefined, regenerated: string) => boolean =
  (instanceDocumentContext as { awaitingRebase?: (c: string | undefined, r: string) => boolean }).awaitingRebase ?? (() => false);

/** A document's block nodes, as committed, and what is wrong with them. */
export async function documentGraph(
  docDir: string,
  slug: string,
  contributions?: ContributionRegistry,
): Promise<{ nodes: Array<{ rel: string; text: string; label: string; source: string; current: string }>; errors: string[] }> {
  // A dependency's kinds (a DAK layer's personas, scenarios, requirements) are blocks too.
  const kinds = new Set(contributions?.contributedBuilders().values() ?? []);
  const { blocks, failures } = await loadBlocksUnder(docDir, kinds);
  const errors = failures.map((f) => `${relative(docDir, f.file)} did not load: ${f.error}`);
  const nodes: Array<{ rel: string; text: string; label: string; source: string; current: string }> = [];
  // The generator marks a proof `leanVerified` from its RESULT's Lean status,
  // so it is handed every block's Lean reference; without the same index a
  // proof node the generator wrote is always "stale" here (qou's site failed
  // on every such proof from 2026-12-19).
  const leanOf = leanIndex(new Map([...blocks].map(([k, v]) => [k, { block: v.block }])));
  for (const b of [...blocks.values()].sort((x, y) => x.file.localeCompare(y.file))) {
    const path = b.file.replace(/\.ts$/, ".jsonld");
    const rel = relative(docDir, path);
    if (!existsSync(path)) {
      errors.push(`${rel}: no KG node (run gen-block-jsonld.ts)`);
      continue;
    }
    const text = readFileSync(path, "utf-8");
    // The generator names the context of the layer the file sits in
    // (`atInstanceContext`, bean folio-assistant-63q4), so compare with that.
    // A node that differs ONLY by still carrying the old shared `@base` awaits
    // regeneration under its layer's release (IRI fix 1A, cat-harness-tools#2454)
    // and is not stale: the content layers regenerate when they re-pin.
    const current = serialiseNode(atInstanceContext(blockToJsonLd(b, slug, [], [], contributions, leanOf), path));
    if (text !== current && !awaitingRebase(text, current)) errors.push(`${rel}: KG node is stale (run gen-block-jsonld.ts)`);
    nodes.push({ rel, text, label: b.label, source: path, current });
  }
  return { nodes, errors };
}

/**
 * Each node served at its IRI, `<iriBase>v<major>/<@id>` (IRI fix 1A, a;
 * owner 2026-11-18): `<@id>/index.html` and `<@id>/index.jsonld` under the site, which is
 * published at the `iriBase` the folio declares (`scripts/lib/node-iri-files.ts`).
 * The block nodes above sit at `<doc>/kg/…`, a path no IRI names, and the
 * library's nodes were published nowhere. A folio that declares no
 * `iriBase` mints no IRI a site serves, and nothing is written. Returns the
 * errors: two sources publishing different nodes at one IRI.
 */
export function writeNodeIris(repoRoot: string, outDir: string, nodes: readonly PublishedNode[]): string[] {
  const iriBase = siteIriBase(repoRoot);
  if (iriBase === undefined) return [];
  const { files, collisions } = nodeIriFiles(nodes, iriBase);
  for (const [rel, content] of files) {
    const at = join(outDir, ...rel.split("/"));
    mkdirSync(dirname(at), { recursive: true });
    writeFileSync(at, content);
  }
  return collisions;
}

/**
 * Where a block's source text is kept on the forge: the `.md` its node names
 * (`text`, beside the node), on the branch the [edit] links open. Undefined
 * without a GitHub repository or a named text.
 */
export function sourceUrlOf(repoRoot: string, nodePath: string, nodeText: string, cfg?: Pick<BlockActionsConfig, "repo" | "branch">): string | undefined {
  if (!cfg?.repo) return undefined;
  let md: unknown;
  try {
    md = (JSON.parse(nodeText) as Record<string, unknown>)["text"];
  } catch {
    return undefined;
  }
  if (typeof md !== "string" || md === "" || /^[a-z][a-z0-9+.-]*:/i.test(md)) return undefined;
  const rel = relative(repoRoot, join(dirname(nodePath), md)).split(/[\\/]/).join("/");
  if (rel.startsWith("..")) return undefined;
  return `https://github.com/${cfg.repo}/blob/${encodeURI(cfg.branch ?? "main")}/${rel.split("/").map(encodeURIComponent).join("/")}`;
}

/** The `iriBase` the folio at `repoRoot` declares: where its site, and every IRI it mints, is published. Undefined when it declares none. */
export function siteIriBase(repoRoot: string): string | undefined {
  const declFile = findDeclarationFile(repoRoot);
  const iriBase = declFile === undefined ? undefined : (JSON.parse(readFileSync(join(repoRoot, declFile), "utf-8")) as { iriBase?: unknown }).iriBase;
  return typeof iriBase === "string" && iriBase !== "" ? iriBase : undefined;
}

/** The leaf a block's IRI usually ends in: its label, `:` as `-` (the loader's guess, {@link blockIriIndex}). */
export const iriLeafGuess = (label: string): string => label.replace(/:/g, "-");

/**
 * Where each block's own page is, for the loader's fallback ({@link LazyIndex}
 * `iri`): relative to the page in `pageDir`, as the directory most blocks share
 * (`at`, to which the loader adds {@link iriLeafGuess}) and the whole relative
 * path of every block whose page is elsewhere (`x`). Compact, because the shell
 * carries it for every block. Undefined when no block has a page.
 */
export function blockIriIndex(sitePaths: ReadonlyMap<string, string>, pageDir: string): LazyIndex["iri"] {
  const rel = new Map([...sitePaths].map(([label, p]) => [label, posix.relative(pageDir, p)] as const));
  const dirs = new Map<string, number>();
  for (const r of rel.values()) dirs.set(posix.dirname(r), (dirs.get(posix.dirname(r)) ?? 0) + 1);
  const top = [...dirs].sort((a, b) => b[1] - a[1])[0];
  if (top === undefined) return undefined;
  const at = `${top[0]}/`;
  const x: Record<string, string> = {};
  for (const [label, r] of rel) if (r !== at + iriLeafGuess(label)) x[label] = r;
  return { at, x };
}

/** Errors past this many are counted, not listed: one cause usually explains them all. */
const GRAPH_ERRORS_LISTED = 20;

/** The site's variable values (`gen-values-jsonld`), at the site root. */
export const VALUES_FILE = "values.jsonld";
/** Where the ✍ suggest editor's profile bundles are published, from the site root. */
export const SUGGEST_DIR = "assets/suggest";

export const LAZY_THRESHOLD = 200;

/**
 * First in a lazy page's body, so it runs before any block is laid out: a
 * page opened at a link draws its empty placeholders, and the links of blocks
 * not shown, at no height, so the text arriving above the link never pushes
 * it down (dth-hrh, owner 2026-10-31: "when this loads, it scrolls"). The
 * loader then folds what is above the link (`data-fold`) and adds a
 * "Show this chapter's text" button under each folded chapter's heading.
 */
export const LAZY_OPEN = `<script>if (location.hash.length > 1) document.documentElement.setAttribute("data-fa-open", "");</script>
<style>
html[data-fa-open] .fa-blk:not([data-filled]), html[data-fa-open] .fa-blk[data-fold] { min-height: 0; }
html[data-fa-open] .fa-blk[data-below]:not([data-filled]) { min-height: 3rem; }
html[data-fa-open] .fa-blk:not([data-below])::before { content: none; }
html[data-fa-open] p:has(+ .fa-blk:not([data-filled])) > .block-actions,
html[data-fa-open] p:has(+ .fa-blk[data-fold]) > .block-actions,
html[data-fa-open] p:has(+ .fa-blk[data-fold]) > .pc-note { display: none; }
.fa-unfold { font: inherit; font-size: .85rem; margin: .2rem 0 .8rem; padding: .35rem .8rem; border-radius: .4rem; cursor: pointer; }
</style>
`;
export const LAZY_CHUNK = 40;

export interface BlockSplit {
  /** The document with each listed block's body replaced by a placeholder. */
  shell: string;
  /** Each listed block's Markdown, in document order. */
  blocks: { label: string; markdown: string }[];
}

/**
 * Split the assembled Markdown at block anchors. A block runs from its
 * `<a id="<label>"></a>` line to the next anchor or structural heading; lines
 * inside a fenced code block are never read as either. Anchors that are not
 * block labels (sections, chapters) stay in the shell, with their headings.
 *
 * A heading inside a block's own Markdown (a proof's "## Proof outline") is
 * the block's text, not the document's structure. Ending the block there put
 * the rest of the block in the shell: on qou, 1,800 such headings left about
 * 4 MB of block text in a 7.6 MB shell, so the page was blank and its navbar
 * dead until all of it had loaded (owner, 2026-11-27). A heading is
 * structural when the next non-blank line is an anchor or another structural
 * heading: a chapter or section heading is followed by its first block's
 * anchor or a subsection, and a heading in a block is followed by its text.
 */
export function splitBlocks(markdown: string, labels: Set<string>): BlockSplit {
  const ANCHOR = /^<a id="([^"]+)"><\/a>\s*$/;
  const HEADING = /^#{1,6}\s/;
  const FENCE = /^\s*(```|~~~)/;
  const FRAME = /^<div class="fa-numbered[\s"][^>]*>\s*$/;
  const shell: string[] = [];
  const blocks: BlockSplit["blocks"] = [];
  let cur: { label: string; lines: string[] } | null = null;
  let inFence = false;
  const close = () => {
    if (cur) blocks.push({ label: cur.label, markdown: cur.lines.join("\n").trim() + "\n" });
    cur = null;
  };
  const lines = markdown.split("\n");
  // structural[i]: line i is a heading outside a fence whose next non-blank
  // line is an anchor or a structural heading. Computed back to front.
  const fenced: boolean[] = [];
  for (let i = 0, f = false; i < lines.length; i++) {
    if (FENCE.test(lines[i]!)) { fenced[i] = true; f = !f; } else fenced[i] = f;
  }
  const structural: boolean[] = new Array(lines.length).fill(false);
  let next: "anchor" | "structural" | "other" | "end" = "end";
  for (let i = lines.length - 1; i >= 0; i--) {
    const l = lines[i]!;
    if (l.trim() === "") continue;
    if (!fenced[i] && ANCHOR.test(l)) next = "anchor";
    else if (!fenced[i] && HEADING.test(l)) {
      structural[i] = next !== "other";
      next = structural[i] ? "structural" : "other";
    } else next = "other";
  }
  for (const [i, line] of lines.entries()) {
    if (!inFence) {
      const m = line.match(ANCHOR);
      if (m) {
        // A figure, table or diagram opens its frame (render-markdown.ts,
        // `.fa-numbered`) before its anchor and closes it after its text. Left
        // in the shell, the opener had no closer there, so every later block
        // of the page sat inside that frame: its 66% caption width put the
        // block icons mid-page (smart-ra, 2026-11-02). The opener goes with
        // its block, so the shell and each block stay balanced.
        // The opener follows the previous block's text when a block precedes
        // the figure in its section, so it is looked for there too: left at
        // the end of that block, the figure's chunk closed a frame it never
        // opened (dth-hrh, 2026-11-17).
        let opener: string[] = [];
        if (labels.has(m[1]!)) {
          const before = cur ? cur.lines : shell;
          let k = before.length - 1;
          while (k >= 0 && before[k]!.trim() === "") k--;
          if (k >= 0 && FRAME.test(before[k]!)) opener = before.splice(k);
        }
        close();
        shell.push(line);
        if (labels.has(m[1]!)) {
          shell.push("", `<div class="fa-blk" data-blk="${esc(m[1]!)}"></div>`, "");
          cur = { label: m[1]!, lines: opener.filter((l) => l.trim() !== "").concat("") };
        }
        continue;
      }
      if (HEADING.test(line) && (structural[i] || !cur)) {
        close();
        shell.push(line);
        continue;
      }
    }
    if (FENCE.test(line)) inFence = !inFence;
    if (cur) cur.lines.push(line);
    else shell.push(line);
  }
  close();
  return { shell: shell.join("\n"), blocks };
}

/**
 * Split a lazy page's shell Markdown into chapters (owner, 2026-11-27: *"load
 * one chapter at a time, as reader needs/requests it"*). A chapter starts at a
 * heading one level below the title (the first heading after it), with the
 * anchor lines just above it. `head` is everything before the first chapter;
 * each chapter's `lead` (its anchor and heading) stays in the shell and its
 * `body` (sections, block placeholders) is published as data. Fenced lines are
 * never read as headings.
 */
export function splitChapters(shell: string): { head: string; chapters: { lead: string; body: string }[] } {
  const lines = shell.split("\n");
  const FENCE = /^\s*(```|~~~)/;
  const ANCHOR = /^<a id="[^"]+"><\/a>\s*$/;
  const heads: { i: number; level: number }[] = [];
  for (let i = 0, f = false; i < lines.length; i++) {
    if (FENCE.test(lines[i]!)) { f = !f; continue; }
    const m = !f && /^(#{1,6})\s/.exec(lines[i]!);
    if (m) heads.push({ i, level: m[1]!.length });
  }
  const title = heads[0];
  const level = heads.slice(1).reduce((a, h) => Math.min(a, h.level), 7);
  const starts = heads.slice(1).filter((h) => h.level === level).map((h) => h.i);
  if (!title || starts.length < 2) return { head: shell, chapters: [] };
  // The anchors (and blank lines) just above a chapter heading belong to it.
  const begin = starts.map((i) => {
    let k = i;
    while (k - 1 > title.i && (ANCHOR.test(lines[k - 1]!) || lines[k - 1]!.trim() === "")) k--;
    while (k < i && lines[k]!.trim() === "") k++;
    return k;
  });
  const chapters = begin.map((b, n) => {
    const end = n + 1 < begin.length ? begin[n + 1]! : lines.length;
    return { lead: lines.slice(b, starts[n]! + 1).join("\n"), body: lines.slice(starts[n]! + 1, end).join("\n") };
  });
  return { head: lines.slice(0, begin[0]).join("\n"), chapters };
}

/** Every `id="…"` in a block's HTML, so a link to a term inside an unloaded block finds its chunk. */
const idsIn = (html: string) => [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]!);

/**
 * The loader a lazy page runs. Index: label and inner id -> chunk number.
 * `blocks` is the chunks' directory relative to the page: the page is under
 * the locale and its data is not (`document-site-route.ts`).
 */
export interface LazyIndex {
  chunks: number;
  of: Record<string, number>;
  ids: Record<string, number>;
  /** Chapter mode: how many chapters, and the chapter of every id and block label. */
  chap?: { n: number; of: Record<string, number> };
  /**
   * Each block's own page, at its IRI ({@link blockIriIndex}): where a block
   * that cannot be loaded here sends the reader, instead of "Loading…" for good
   * (owner, 2026-12-01: "Shuold have a back up way to see source ifload failes").
   */
  iri?: { at: string; x: Record<string, string> };
}

export function lazyLoader(index: LazyIndex, blocks: string, chapters?: string): string {
  const json = JSON.stringify(index).replace(/</g, "\\u003c");
  const dir = JSON.stringify(`${blocks}/`).replace(/</g, "\\u003c");
  const chapDir = JSON.stringify(`${chapters ?? ""}/`).replace(/</g, "\\u003c");
  return `
<script type="application/json" id="fa-blocks">${json}</script>
<script>
(() => {
  const ix = JSON.parse(document.getElementById("fa-blocks").textContent);
  const pending = new Map();
  let failed = false;
  // The page and its data are published together but cached apart (GitHub
  // Pages keeps each for 10 minutes), and chunks are numbered by position, so
  // one block added shifts every later block into another chunk. A page from
  // one build reading data from the next left blocks empty for good, and a
  // chapter's new block asked for chunk "undefined" (2026-11-29: 1,411 of
  // 3,967 qou blocks changed chunk in one deploy). The data is revalidated on
  // every fetch, so only the page can be stale: when it is, it is fetched
  // again, once for this index.
  const stale = () => {
    if (failed) return;
    const key = "fa-stale:" + location.pathname + ":" + document.getElementById("fa-blocks").textContent.length;
    try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, "1"); } catch { return; }
    failed = true;
    // A new address, not a reload: it passes every cache on the way, and the
    // fresh page lands on the link (a reload would put back this page's
    // scroll offset, which the other build's layout does not share).
    const q = new URLSearchParams(location.search);
    q.set("fa-fresh", String(Date.now()));
    location.replace(location.pathname + "?" + q + location.hash);
  };
  if (/[?&]fa-fresh=/.test(location.search)) {
    const q = new URLSearchParams(location.search);
    q.delete("fa-fresh");
    try { history.replaceState(history.state, "", location.pathname + (String(q) ? "?" + q : "") + location.hash); } catch {}
  }
  // A block that cannot be loaded here (its chunk failed twice, or this page
  // and its data are from different builds and the one fresh fetch is spent)
  // says so and links to its own page, at its IRI, and to its place in the
  // whole document, rather than showing "Loading…" for good (owner,
  // 2026-12-01). A later fill still replaces the note: it marks no block filled.
  const lost = new Set();
  const lostHref = (l) => !ix.iri ? null : (ix.iri.x[l] ?? ix.iri.at + l.replace(/:/g, "-"));
  const showLost = () => {
    for (const l of lost) {
      const ph = document.querySelector('.fa-blk[data-blk="' + CSS.escape(l) + '"]');
      if (!ph || ph.dataset.filled || ph.dataset.lost) continue;
      const p = document.createElement("p");
      p.className = "fa-blk-lost";
      p.append("This block did not load. ");
      const own = lostHref(l);
      const link = (href, text) => { const a = document.createElement("a"); a.href = href; a.textContent = text; return a; };
      if (own) p.append(link(own, "Open it on its own page"), " or ");
      p.append(link("index.hydrated.html#" + l, own ? "in the whole document" : "Read it in the whole document on one page"), ".");
      ph.replaceChildren(p);
      ph.dataset.lost = "1";
    }
  };
  const lose = (labels) => { if (failed) return; for (const l of labels) lost.add(l); window.faKeepPlace ? window.faKeepPlace(showLost) : showLost(); };
  // A fetch that fails is tried once more before the block says so (above);
  // a dropped connection is not a reason to load 20 MB. Opened from disk,
  // where no fetch can work, the whole document opens instead.
  const json = (url) => fetch(url, { cache: "no-cache" }).then((r) => (r.ok ? r.json() : Promise.reject(r.status)));
  const get = (url) => json(url).catch((e) => (location.protocol === "file:" ? Promise.reject(e) : new Promise((ok) => setTimeout(ok, 1500)).then(() => json(url))));
  const fill = (data) => window.faKeepPlace(() => {
    for (const [label, html] of Object.entries(data)) {
      const ph = document.querySelector('.fa-blk[data-blk="' + CSS.escape(label) + '"]');
      if (!ph || ph.dataset.filled) continue;
      ph.innerHTML = html;
      ph.dataset.filled = "1";
      delete ph.dataset.lost;
      if (window.faMathObserve) window.faMathObserve(ph);
    }
  });
  // Fetch fails when the page is opened from disk: the whole document is one
  // page away, so go there rather than show empty blocks.
  const load = (n) => {
    if (n === undefined) { stale(); return Promise.resolve(); }
    if (!pending.has(n)) pending.set(n, get(${dir} + String(n).padStart(3, "0") + ".json")
      .then((d) => {
        const miss = Object.keys(ix.of).filter((l) => ix.of[l] === n && !(l in d));
        if (miss.length) { stale(); lose(miss); }
        return d;
      })
      .catch(() => {
        if (location.protocol !== "file:") { lose(Object.keys(ix.of).filter((l) => ix.of[l] === n)); return; }
        if (!failed) { failed = true; location.replace("index.hydrated.html" + location.search + location.hash); }
      }));
    // Fill on EVERY call, not once per fetch. One chunk can span two
    // chapters, and a chapter's placeholders are inserted only when it is
    // loaded: a chunk fetched for the first chapter must still fill the
    // second one's blocks when they appear later. fill skips filled blocks.
    return pending.get(n).then((d) => { if (d) fill(d); });
  };
  // Blocks above the target fill in after it is reached (and figures and
  // math render), pushing it down the page. So jump (not the theme's smooth
  // scroll, which a growing page outruns) and hold the target where it
  // landed, each frame, until the reader scrolls, clicks or types, or the
  // page has kept still for a few seconds.
  let unpin = () => {};
  let pinned = null;
  // Where keep (below) last scrolled to: its own correction, which the hold
  // must not read as somebody else's scroll.
  let keptY = null;
  const pin = (el) => {
    unpin();
    pinned = el;
    // The hold below is the only anchoring while the target is pinned: the
    // browser's own picks some other node above it, which a block filling in
    // then moves, and its correction carried the target off the screen.
    const anchor = document.documentElement.style.overflowAnchor;
    document.documentElement.style.overflowAnchor = "none";
    el.scrollIntoView({ behavior: "instant" });
    const top = el.getBoundingClientRect().top;
    let still = performance.now(), frame, lastY = scrollY;
    const hold = (now) => {
      if (keptY !== null) { lastY = keptY; keptY = null; }
      const d = el.getBoundingClientRect().top - top, dy = scrollY - lastY;
      // A scroll that carried the target the other way is someone's own (a
      // scrollbar drag fires none of the events below, and page-layout lands
      // a link under the stuck bar): let it stand. Text growing above moves
      // the target down, and the browser's anchoring then scrolls down too.
      // Not this loader's own correction (keep, below), which leaves the
      // target where it was: only a scroll that moved the target counts.
      if (Math.abs(dy) > 2 && Math.abs(d) > 1 && dy * d < 0) return unpin();
      if (Math.abs(d) > 1) { scrollBy({ top: d, behavior: "instant" }); still = now; }
      lastY = scrollY;
      if (now - still > 4000) unpin(); else frame = requestAnimationFrame(hold);
    };
    const stop = ["wheel", "touchstart", "pointerdown", "keydown"];
    const off = () => { pinned = null; document.documentElement.style.overflowAnchor = anchor; cancelAnimationFrame(frame); for (const t of stop) removeEventListener(t, off, true); };
    unpin = off;
    for (const t of stop) addEventListener(t, off, { capture: true, passive: true });
    frame = requestAnimationFrame(hold);
  };
  // Whatever a later script adds above the pinned target (a comment count, a
  // bar), it is put back in the same frame, so it is never seen to move. The
  // hold above corrects a frame later; this is for additions we can wrap.
  const keep = (f) => {
    const t = pinned;
    const y = t ? t.getBoundingClientRect().top : 0;
    f();
    if (!t || y >= innerHeight) return;
    const d = t.getBoundingClientRect().top - y;
    if (Math.abs(d) > 0.5) { scrollBy({ top: d, behavior: "instant" }); keptY = scrollY; }
  };
  window.faKeepPlace = keep;
  const blks = [...document.querySelectorAll(".fa-blk")];
  const loadAll = (list) => Promise.all([...new Set(list.map((b) => ix.of[b.dataset.blk]))].map(load));
  // OPENED AT A LINK (#chap:, #prose:, a term), the page opens there and stays
  // still (owner, 2026-10-31: "when this loads, it scrolls"). The text before
  // the link loads in the background too, but stays folded under its chapter
  // heading, so nothing above the reader grows: one tap opens a chapter, and
  // the browser's find opens a block (\`hidden="until-found"\`). Below the
  // link an empty block keeps its room, so the link can reach the top of the
  // window before its text arrives. \`LAZY_OPEN\` drew all this at no height
  // from the first paint.
  const folded = new Set();
  const unfold = (list) => keep(() => { for (const ph of list) { ph.removeAttribute("hidden"); delete ph.dataset.fold; folded.delete(ph); } });
  let foldAt = null;
  // In chapter mode nothing above a link is loaded, so nothing needs folding.
  if (!ix.chap && document.documentElement.hasAttribute("data-fa-open")) {
    let id;
    try { id = decodeURIComponent(location.hash.slice(1)); } catch { id = location.hash.slice(1); }
    foldAt = document.getElementById(id) || (ix.ids[id] !== undefined ? blks.find((b) => ix.of[b.dataset.blk] === ix.ids[id]) : null) || null;
  }
  if (!foldAt) document.documentElement.removeAttribute("data-fa-open");
  else {
    const before = (a, b) => !!(b.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_PRECEDING);
    const heads = [...(blks[0].closest(".fa-doc, main") || document).querySelectorAll("h2")];
    const groups = new Map();
    for (const ph of blks) {
      if (!before(ph, foldAt)) { ph.dataset.below = ""; continue; }
      ph.dataset.fold = "";
      ph.setAttribute("hidden", "until-found");
      folded.add(ph);
      const h = heads.filter((x) => before(x, ph)).pop() || null;
      if (!groups.has(h)) groups.set(h, []);
      groups.get(h).push(ph);
    }
    for (const [h, list] of groups) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "fa-unfold";
      b.textContent = "Show this chapter's text";
      b.addEventListener("click", () => { b.disabled = true; b.textContent = "Opening…"; loadAll(list).then(() => { unfold(list); b.remove(); }); });
      if (h) h.after(b); else list[0].before(b);
    }
    addEventListener("beforematch", (e) => { if (e.target.dataset && "fold" in e.target.dataset) unfold([e.target]); });
    // Land now, before the first paint: the styles are in (a script waits for
    // them), and nothing above the link will grow from here on.
    if (foldAt.id) pin(foldAt);
  }
  // CHAPTER MODE: a chapter's structure (sections, block placeholders, their
  // [edit]/[feedback] rows) is data too, loaded when the reader comes near it,
  // opens it, or follows a link into it. Its blocks then load as above.
  const chapters = new Map();
  const loadChap = (c) => {
    if (!chapters.has(c)) {
      const ph = document.querySelector('.fa-chap[data-chap="' + c + '"]');
      const btn = ph && ph.querySelector(".fa-chap-open");
      if (btn) { btn.disabled = true; btn.textContent = "Loading…"; }
      chapters.set(c, !ph ? Promise.resolve() : get(${chapDir} + String(c).padStart(3, "0") + ".json")
        .then((d) => {
          keep(() => { ph.innerHTML = d.html; ph.dataset.filled = "1"; });
          const unknown = [...ph.querySelectorAll(".fa-blk")].map((b) => b.dataset.blk).filter((l) => ix.of[l] === undefined);
          if (unknown.length) { stale(); lose(unknown); }
          showLost();
          for (const b of ph.querySelectorAll(".fa-blk")) io.observe(b);
          if (window.faMathObserve) window.faMathObserve(ph);
          ph.dispatchEvent(new CustomEvent("fa:chapter", { bubbles: true, detail: { chapter: c } }));
        })
        .catch(() => { if (!failed) { failed = true; location.replace("index.hydrated.html" + location.search + location.hash); } }));
    }
    return chapters.get(c);
  };
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest(".fa-chap-open");
    if (b) loadChap(Number(b.closest(".fa-chap").dataset.chap));
  });
  // A link to a block, or to a term inside one, loads its chunk and lands on it.
  // A link back into the folded text opens all of it first.
  const go = () => {
    let id;
    try { id = decodeURIComponent(location.hash.slice(1)); } catch { id = location.hash.slice(1); }
    if (!id) return Promise.resolve();
    let c = ix.chap ? ix.chap.of[id] : undefined;
    // A chapter's own heading (\`#chap:…\`) sits outside its placeholder, so
    // it names no chapter in the index: load the chapter that follows it.
    if (ix.chap && c === undefined) {
      const at = document.getElementById(id);
      const nx = at && [...document.querySelectorAll(".fa-chap")].find((x) => at.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING);
      if (nx) c = Number(nx.dataset.chap);
    }
    if (c !== undefined && !failed && !document.querySelector('.fa-chap[data-chap="' + c + '"][data-filled]')) {
      // Land on the target now if it is already on the page (a chapter's
      // heading is), so the window does not sit at the top while the
      // chapter loads, and the rail's own place-keeping (navbar.ts
      // wireNavAnchor) records the target rather than the top of the page.
      const at = document.getElementById(id);
      if (at) pin(at);
      return loadChap(c).then(go);
    }
    let n = ix.of[id] ?? ix.ids[id];
    const el = document.getElementById(id);
    const open = folded.size && (!el || [...folded].some((ph) => ph === el || ph.contains(el) || (el.compareDocumentPosition(ph) & Node.DOCUMENT_POSITION_FOLLOWING))) ? [...folded] : [];
    const land = () => {
      if (open.length) { for (const ph of open) { ph.removeAttribute("hidden"); delete ph.dataset.fold; folded.delete(ph); } for (const b of document.querySelectorAll(".fa-unfold")) b.remove(); }
      const t = document.getElementById(id);
      if (t) pin(t);
    };
    return Promise.all([n === undefined ? null : load(n), loadAll(open)]).then(land);
  };
  addEventListener("hashchange", go);
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) {
      io.unobserve(e.target);
      const n = ix.of[e.target.dataset.blk];
      if (n === undefined) { stale(); lose([e.target.dataset.blk]); } else load(n);
    }
  }, { rootMargin: "2000px 0px" });
  for (const ph of blks) if (!folded.has(ph)) io.observe(ph);
  const went = go();
  if (ix.chap) {
    // The first unloaded chapter near the window loads; when it has, the rest
    // are measured again, so a long chapter pushes the next out of reach and
    // only what the reader comes to is fetched.
    const chs = [...document.querySelectorAll(".fa-chap")];
    let busy = false;
    const near = (el) => { const r = el.getBoundingClientRect(); return r.top < innerHeight + 800 && r.bottom > -800; };
    const pump = () => {
      if (busy) return;
      // What the reader is looking at, and below it, comes first; the
      // nearest chapter above comes last, so loading it (and the page
      // growing above the reader) never delays the one they opened.
      const cand = chs.filter((x) => !chapters.has(Number(x.dataset.chap)) && near(x));
      const el = cand.find((x) => x.getBoundingClientRect().bottom > 0) || cand[cand.length - 1];
      if (!el) return;
      busy = true;
      loadChap(Number(el.dataset.chap)).then(() => { busy = false; requestAnimationFrame(pump); });
    };
    let tick = false;
    addEventListener("scroll", () => { if (!tick) { tick = true; requestAnimationFrame(() => { tick = false; pump(); }); } }, { passive: true });
    Promise.resolve(went).then(() => requestAnimationFrame(pump));
  }
  // Then the rest, one chunk at a time while the browser is idle, so the whole
  // text is there for reading on and for the browser's own find.
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 200));
  let next = 0;
  const more = () => { while (next < ix.chunks && pending.has(next)) next++; if (next < ix.chunks) load(next).then(() => idle(more)); };
  if (!ix.chap) addEventListener("load", () => idle(more));
})();
</script>`;
}


// ── Math, glossary directives and citations (bean dsm1, owner 2026-10-05) ──
//
// A PAPER folio's blocks carry TeX: `$…$`, `$$…$$`, `:defterm[…]{#slug}` /
// `:refterm[…]{#slug}` and `\cite{key}`. Rendered as plain Markdown they reach
// a reader as raw source — and worse than raw, because Markdown reads `_` and
// `*` inside an equation as emphasis and corrupts it. So, when math is on:
//
// - `remark-math` claims the math BEFORE emphasis is parsed, and emits it as
//   `code.math-inline` / `pre > code.math-display`. KaTeX renders those in the
//   browser — the same KaTeX 0.16.11, from the same CDN, with the same
//   `\name -> tex` macro table, that the viewer already uses, built from the
//   paper manifest's `macros`.
// - Math is OPT-IN. A document folio writes "$5 million" in prose, and
//   `remark-math` would turn the text between two dollar signs into an
//   equation. It is on by default only for a `contentType: "paper"` layer;
//   `--math` / `--no-math` override.
//
// Directives and citations are handled whatever the content type, because
// they are unambiguous: a `:defterm` becomes a `dfn` with its slug as the id, a
// `:refterm` links to that id, and a directive of any OTHER name is put back
// as the text it was written as (prose like "note:x" must not vanish).
// `\cite{a,b}` becomes a muted `[a, b]` carrying the keys. Given
// `--bibliography-url` (the published bibliography page, e.g. the platform's
// `<base>/folio-assistant-core/bibliography/`), each key links to its entry
// there; without it the keys are not links, because a page has no way to know
// where the bibliography is published.

export interface MathOptions {
  /** `\name` -> TeX, as KaTeX's `macros` option takes it. */
  macros: Record<string, string>;
}

const KATEX = "https://cdn.jsdelivr.net/npm/katex@0.16.11/dist";

/**
 * A paper's blocks set as a paper sets them (amsthm), not as the requirement
 * cards docs-ui.css draws for every `.fa-block`: no tint or rule, the
 * statement of a theorem-like block in italic, a proof's label "Proof" in
 * italic, a heading written inside a block (`## Statement`) run small rather
 * than as a section heading, a display equation centred and scrolled within
 * the column instead of pushing past it, and a fence's diagram centred and
 * scaled to the column. Only on a math page, i.e. a paper.
 */
const THEOREMS = ["theorem", "proposition", "lemma", "corollary", "conjecture", "claim", "axiom", "hypothesis"];
const PAPER_KINDS = [...THEOREMS, "definition", "proof", "remark", "example", "notation", "construction"];
const PAPER_STYLE = `<style>
  /* A typeset book, not a web page (owner, 2026-11-28: "much more like a math
     book with chrome than a website"): the text face is the math face
     (KaTeX_Main is Computer Modern) at the same size, justified and
     hyphenated; the title centred in roman, chapters in centred small capitals,
     sections in bold; tables ruled as booktabs; citations and links in the
     text's own ink. The column keeps the screen's width (owner, same day: "not
     narrow width content"). body is the page's own body here and the document
     wrapper on a themed page (scope-css.ts), so the face never reaches the
     theme's chrome. Before the block rules below, which win inside a block. */
  body { font-family: KaTeX_Main, "Latin Modern Roman", "CMU Serif", "STIX Two Text", Cambria, "Times New Roman", serif; font-size: 1.125rem; line-height: 1.5; font-kerning: normal; font-variant-ligatures: common-ligatures; }
  .katex { font-size: 1em; }
  main { max-width: none; padding-inline: clamp(1rem, 4vw, 4.5rem); }
  p, li { text-align: justify; hyphens: auto; }
  h1, h2, h3, h4, h5, h6 { font-family: inherit; color: inherit; letter-spacing: 0; text-transform: none; line-height: 1.25; }
  h1 { text-align: center; font-size: 1.85em; font-weight: 400; margin: 1.5em 0 .5em; }
  h2 { font-size: 1.4em; font-weight: 400; font-variant: small-caps; text-align: center; margin: 3em 0 1.25em; }
  h3 { font-size: 1.1em; font-weight: 700; margin: 2em 0 .75em; }
  /* A Part opens like a book's part page: a rule, the number spaced out above, the title larger than a chapter's. */
  h2.fa-part { font-size: 1.9em; font-variant: normal; margin: 4.5rem 0 2.5rem; padding-top: 2.5rem; border-top: 1px solid rgba(128, 128, 128, .45); }
  h2.fa-part .fa-part-num { display: block; font-size: .5em; letter-spacing: .25em; text-transform: uppercase; margin-bottom: .4em; opacity: .75; }
  .fa-part-lead { margin: -1.5rem 0 2.5rem; font-size: 1.05em; }
  .fa-part-page { white-space: nowrap; font-size: .9em; }
  .fa-part-up { font-size: .9em; }
  .fa-part-kind, .fa-part-in { font-size: .85em; opacity: .7; }
  .fa-part-results > li, .fa-part-chapters > li { margin: .35em 0; }
  .fa-num { margin-inline-end: .4em; font-variant-numeric: lining-nums; }
  /* !important only to beat the theme's own (just-the-docs sets h4-h6 at 11-12px !important). */
  h4, h5, h6 { font-size: 1em !important; font-weight: 700; margin: 1.5em 0 .5em; }
  .fa-front { text-align: center; margin: 0 0 2rem; }
  .fa-authors { font-size: .9em; font-variant: small-caps; letter-spacing: .02em; margin: .25em 0; text-align: center; }
  .fa-author-mail { text-decoration: none; display: inline-block; vertical-align: -.1em; margin-inline-start: .15em; }
  .fa-date { font-size: .85em; margin: .25em 0; text-align: center; }
  .fa-abstract { margin: 1.75rem clamp(0rem, 6%, 4rem) 0; font-size: .92em; text-align: start; }
  .fa-abstract .fa-abstract-title { font-size: 1em; font-weight: 700; font-variant: small-caps; text-align: center; margin: 0 0 .4em; }
  /* The title, badges, downloads, authors and date left, the contents card
     right; the abstract under both at full width; one column when narrow. */
  .fa-front-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(14rem, 20rem); gap: 1.5rem; align-items: start; margin: 0 0 1.5rem; }
  .fa-front-grid .fa-front { margin-bottom: 0; }
  .fa-front-grid .fa-front-main > h1:first-child { margin-top: .5em; }
  .fa-front-grid .fa-contents { margin: 1rem 0 0; }
  .fa-front-grid + .fa-abstract { margin-inline: 0; }
  @media (max-width: 52rem) { .fa-front-grid { grid-template-columns: minmax(0, 1fr); } .fa-front-grid .fa-contents { margin-top: 0; } }
  a.fa-block-kind, .fa-block-kind { color: inherit; text-decoration: none; font-family: inherit; }
  a.fa-block-title { color: inherit; font-weight: 700; text-decoration: none; }
  a.fa-block-title:hover, a.fa-block-title:focus-visible { text-decoration: underline; color: var(--link, #2c84fa); }
  .cite, .cite a { color: inherit; opacity: 1; }
  :is(p, li) a:not(.fa-block-kind, .fa-block-title, .ba-edit, .ba-suggest, .ba-feedback) { color: inherit; text-decoration: underline dotted; text-decoration-thickness: 1px; text-underline-offset: .15em; }
  :is(p, li) a:not(.fa-block-kind):hover { color: var(--link, #2c84fa); }
  .fa-block-proof > :last-child::after { content: "\\220E"; float: right; margin-inline-start: 1em; }
  .fa-downloads, .fa-one-page, .fa-translation-badges, .fa-chap-open, .fa-lang-switch { font-family: system-ui, -apple-system, "Segoe UI", sans-serif; font-size: .8rem; text-align: center; }
  .fa-translation-badges { display: flex; justify-content: center; flex-wrap: wrap; gap: .25rem; }
  table { background: none; color: inherit; border: 0; border-top: 1.5px solid currentColor; border-bottom: 1.5px solid currentColor; border-radius: 0; box-shadow: none; font-size: .95em; }
  th, td { background: none; color: inherit; border: 0; padding: .3rem .75rem; }
  thead th { background: none; color: inherit; font-weight: 700; border: 0; border-bottom: .75px solid currentColor; }
  tbody tr:nth-child(even) > td { background: none; }
  table a { color: inherit; }
  ${PAPER_KINDS.map((k) => `.fa-block-${k}`).join(", ")} { background: none; border: 0; border-radius: 0; padding: 0; margin: 1em 0; min-width: 0; overflow-wrap: anywhere; }
  ${THEOREMS.map((k) => `.fa-block-${k} p, .fa-block-${k} li`).join(", ")} { font-style: italic; }
  ${THEOREMS.map((k) => `.fa-block-${k} :is(strong, .fa-block-kind, a, code, .katex)`).join(", ")} { font-style: normal; }
  ${PAPER_KINDS.map((k) => `.fa-block-${k} .fa-block-kind`).join(", ")} { font-size: 1.06em; font-weight: 700; letter-spacing: 0; text-transform: none; opacity: 1; }
  .fa-block-proof .fa-block-kind { font-weight: 400; font-style: italic; }
  /* Content-block titles render bold alongside the kind label (owner, 2026-12-16:
     "title of a content block should be bolded: 'Defintion I.1.4 Aether Parameter:'"),
     and both the kind label and the title are set a little larger than the block's
     text, below the section headings (owner, 2026-12-15: "titles should be a bit
     bigger than their content"). */
  ${PAPER_KINDS.map((k) => `.fa-block-${k} p:has(> .fa-block-kind) > .fa-block-kind ~ strong:first-of-type`).join(", ")} { font-weight: 700; font-size: 1.06em; }
  /* A heading inside a block is a run-in subheading of that block, not a section:
     it must not inherit h2's centred small caps, which made a remark's subheading
     read as a new chapter (owner, 2026-11-29: "random centering of text"). */
  .fa-block :is(h1, h2, h3, h4, h5, h6) { font-size: 1em; font-weight: 600; font-style: normal; font-variant: normal; text-align: start; text-transform: none; letter-spacing: 0; margin: .8em 0 .2em; line-height: inherit; }
  .fa-block .katex-display { overflow-x: auto; overflow-y: hidden; max-width: 100%; text-align: center; }
  .fa-block pre { overflow-x: auto; max-width: 100%; }
  .fa-tex { margin: .75em 0; text-align: center; overflow-x: auto; max-width: 100%; }
  .fa-tex-svg { zoom: 1.4; max-width: calc(100% / 1.4); height: auto; } /* dvisvgm draws at 10pt; the page sets ~16px type */
  .fa-tex .tex-ph { text-align: start; }
</style>`;

export function mathHead(math: MathOptions): string {
  const macros = JSON.stringify(math.macros).replace(/</g, "\\u003c");
  return `
<link rel="stylesheet" href="${KATEX}/katex.min.css">
<script defer src="${KATEX}/katex.min.js"></script>
${PAPER_STYLE}
<script>
addEventListener("DOMContentLoaded", () => {
  // Rendered as each equation nears the viewport, not all at once: a paper
  // page can hold ~80,000 equations, and rendering them up front measured 78 s
  // before the page was usable (qou, 2026-10-05).
  const macros = ${macros};
  const render = (el) => {
    const display = el.classList.contains("math-display");
    const out = document.createElement(display ? "div" : "span");
    try { katex.render(el.textContent, out, { throwOnError: false, displayMode: display, macros }); }
    catch { return; }
    const host = display && el.parentElement && el.parentElement.tagName === "PRE" ? el.parentElement : el;
    host.replaceWith(out);
  };
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { io.unobserve(e.target); render(e.target); }
  }, { rootMargin: "1500px 0px" });
  // Blocks a lazy page loads later call this on what they add (bean v433).
  window.faMathObserve = (root) => { for (const el of root.querySelectorAll("code.math-inline, code.math-display")) io.observe(el); };
  window.faMathObserve(document);
});
</script>`;
}

/** The viewer's macro table (`buildKatexMacros` in cat-harness-tools/viewer/index.html), from a paper manifest. */
export function katexMacros(paperMacros: Record<string, { tex: string }> | undefined): Record<string, string> {
  const m: Record<string, string> = { "\\bigbowtie": "\\bowtie", "\\smallmatrix": "\\begin{smallmatrix}", "\\qed": "\\square" };
  for (const [name, def] of Object.entries(paperMacros ?? {})) m["\\" + name] = def.tex;
  return m;
}

/** `\cite{a,b}` -> a muted `[a, b]`, outside fenced code. */
export function citationsToHtml(markdown: string, opts: { bibliographyUrl?: string; labels?: ReadonlyMap<string, string>; report?: (message: string) => void } = {}): string {
  // Per fenced/unfenced run rather than per line: a `\cite{a,\n b}` wrapped by
  // the author's line breaks is one citation (qou notation-collisions, found
  // by the rendered-content QA as visible raw TeX).
  const runs: { lines: string[]; fenced: boolean }[] = [];
  let run = { lines: [] as string[], fenced: false };
  for (const line of markdown.split("\n")) {
    const fence = /^\s*(```|~~~)/.test(line);
    if (fence && !run.fenced) {
      runs.push(run);
      run = { lines: [line], fenced: true };
    } else if (fence) {
      run.lines.push(line);
      runs.push(run);
      run = { lines: [], fenced: false };
    } else run.lines.push(line);
  }
  runs.push(run);
  return runs
    .filter((r) => r.lines.length > 0)
    .map((r) => (r.fenced ? r.lines.join("\n") : cite(r.lines.join("\n"))))
    .join("\n");

  function cite(text: string): string {
    // `\cite[p.~3]{k}`: the optional note is shown after the keys, `~` as a space.
    return text.replace(/\\cite[pt]?(?:\[([^\]]*)\])?\{([^}]+)\}/g, (_m, note: string | undefined, keys: string) => {
      const list = keys.split(",").map((k) => k.trim()).filter(Boolean);
      // With a bibliography to point at, each key links to its entry's own
      // page there (bean 63q4): `<url>/<key>/`, a slash address, no `#`.
      const base = opts.bibliographyUrl?.replace(/\/*$/, "/");
      // A reader sees "Śniady 2005", not the key `sniady2006asymptotics`
      // (owner, 2026-11-29: raw keys on the page read as broken citations).
      // A key the bibliography does not hold stays visible, marked, and is
      // reported, so a broken citation is never silently prettified.
      const known = (k: string) => !opts.labels || opts.labels.has(k);
      for (const k of list) if (!known(k)) opts.report?.(`citation key \`${k}\` is not in any declared bibliography`);
      const text = (k: string) => esc(opts.labels?.get(k) ?? k);
      const shown = list
        .map((k) => (base && known(k) ? `<a href="${esc(base)}${esc(referenceSegment(k))}/">${text(k)}</a>` : text(k)))
        .join(opts.labels ? "; " : ", ");
      const after = note?.trim() ? `, ${esc(note.trim().replace(/~/g, " "))}` : "";
      const unresolved = list.some((k) => !known(k)) ? " cite-unresolved" : "";
      return `<span class="cite${unresolved}" data-keys="${esc(list.join(" "))}">[${shown}${after}]</span>`;
    });
  }
}

/** The slice of an mdast node this plugin reads; the directive fields come from `remark-directive`. */
interface MdNode {
  type: string;
  name?: string;
  value?: string;
  attributes?: Record<string, string | null | undefined>;
  children?: MdNode[];
  position?: { start: { offset?: number }; end: { offset?: number } };
  data?: { hName?: string; hProperties?: Record<string, unknown> };
}

/**
 * Each declared reference's author-year label, `Śniady 2005`, `Jones and
 * Wenzl 1987`, `Freyd et al. 1985`, keyed by its citation key: the
 * bibliographies the checkout's instances declare ({@link collect}).
 */
export function citationLabels(repoRoot: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const e of collect(repoRoot).entries) {
    const r = e.ref;
    if (out.has(r.id)) continue;
    const names = (r.author ?? r.editor ?? []).map((n) => n.family ?? n.literal ?? n.given ?? "").filter(Boolean);
    const who = names.length === 0 ? "" : names.length === 1 ? names[0]! : names.length === 2 ? `${names[0]} and ${names[1]}` : `${names[0]} et al.`;
    const year = yearOf(r) ?? "";
    const title = typeof r.title === "string" ? r.title.split(/\s+/).slice(0, 4).join(" ") + (r.title.split(/\s+/).length > 4 ? "…" : "") : "";
    out.set(r.id, [who || title || r.id, year].filter(Boolean).join(" "));
  }
  return out;
}

/** `:defterm` / `:refterm` -> a definition and its link; any other directive back to its source text. */
function glossaryDirectives(source: string) {
  return () => (tree: MdNode) => {
    visit(tree as Parameters<typeof visit>[0], (raw, index, rawParent) => {
      const node = raw as unknown as MdNode;
      const parent = rawParent as unknown as MdNode | undefined;
      if (!["textDirective", "leafDirective", "containerDirective"].includes(node.type)) return;
      const label = (node.children ?? []).map((c) => c.value ?? "").join("");
      const slug = (node.attributes?.id ?? label).toString().trim().toLowerCase().replace(/\s+/g, "-");
      if (node.type === "textDirective" && node.name === "defterm") {
        node.data = { hName: "dfn", hProperties: { className: ["defterm"], id: `term-${slug}` } };
      } else if (node.type === "textDirective" && node.name === "refterm") {
        node.data = { hName: "a", hProperties: { className: ["refterm"], href: `#term-${slug}` } };
      } else if (parent?.children && typeof index === "number" && node.position) {
        const text = source.slice(node.position.start.offset, node.position.end.offset);
        parent.children.splice(index, 1, { type: "text", value: text });
      }
    });
  };
}

/**
 * A line that is ONLY `$$…$$` is display math as its author meant it, but
 * `remark-math` reads `$$x$$` on one line as inline. Split it onto three lines,
 * outside fenced code, so it renders as a display.
 */
export function displayMathLines(markdown: string): string {
  let fenced = false;
  return markdown
    .split("\n")
    .map((line) => {
      if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
      const m = fenced ? null : /^(\s*)\$\$(.+)\$\$\s*$/.exec(line);
      return m && !m[2].includes("$$") ? `${m[1]}$$\n${m[1]}${m[2]}\n${m[1]}$$` : line;
    })
    .join("\n");
}


/**
 * Four ways valid TeX in a Markdown block is misread before KaTeX sees it,
 * each found by the rendered-content QA on qou (folio-site-qa.ts), and each
 * fixed here by rewriting to an equivalent KaTeX accepts. Outside fenced code.
 *
 * - `\text{$n$-body}` inside math: the inner `$` ends the outer equation.
 *   Rewritten to `\text{\(n\)-body}`, which KaTeX reads the same way.
 * - `|` inside math in a GFM table row: the table splits the cell on it.
 *   Rewritten to `\vert `.
 * - `$a$$b$` — two inline equations with nothing between them reads as `$$`.
 *   A space is put between them.
 * - `\ref{x}` / `\eqref{x}` in prose: a link to the label's anchor.
 * - `psmallmatrix` (mathtools), which KaTeX lacks: `\left(` `smallmatrix` `\right)`.
 */
export function texInMarkdown(markdown: string): string {
  let fenced = false;
  return markdown
    .split("\n")
    .map((line) => {
      if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
      if (fenced) return line;
      let out = line.replace(/\\text\{([^{}]*)\}/g, (m, body: string) => {
        if (!body.includes("$")) return m;
        let open = true;
        return `\\text{${body.replace(/\$/g, () => ((open = !open) ? "\\)" : "\\("))}}`;
      });
      if (/^\s*\|/.test(out)) out = out.replace(/\$([^$\n]+)\$/g, (_m, tex: string) => `$${tex.replace(/(?<!\\)\|/g, "\\vert ")}$`);
      if (!/^\s*\$\$/.test(out)) out = out.replace(/([^$\s\\])\$\$([^$\s])/g, "$1$ $$$2");
      // mathtools' `psmallmatrix` is not a KaTeX environment; `smallmatrix` in parentheses is the same matrix.
      out = out.replace(/\\begin\{psmallmatrix\}/g, "\\left(\\begin{smallmatrix}").replace(/\\end\{psmallmatrix\}/g, "\\end{smallmatrix}\\right)");
      out = out.replace(/\\(?:eq)?ref\{([^}]+)\}/g, (_m, label: string) => `<a href="#${esc(label)}">${esc(label)}</a>`);
      return out;
    })
    .join("\n");
}

/** One document's Markdown to HTML. */
export async function renderDocumentHtml(
  markdown: string,
  opts: {
    math: boolean;
    bibliographyUrl?: string;
    /** Each citation key's author-year label ({@link citationLabels}); absent, keys are shown as written. */
    citationLabels?: ReadonlyMap<string, string>;
    termLinks?: readonly TermLink[];
    /** The document's own glossary entries: each Term cell of a glossary table links its row on the glossary-folder page. */
    glossaryEntries?: readonly GlossaryEntry[];
    /** Where a glossary-table term with no entry is reported. */
    report?: (message: string) => void;
    /** Pre-rendered ```tex fence SVGs by hash (document-tex-fences.ts); `texUsed` collects those shown. */
    texSvgs?: Map<string, string>;
    texUsed?: Set<string>;
  },
): Promise<string> {
  const fenced = documentTexFences(markdown, { math: opts.math, svgs: opts.texSvgs ?? new Map(), used: opts.texUsed });
  const source = citationsToHtml(opts.math ? texInMarkdown(displayMathLines(fenced)) : fenced, { bibliographyUrl: opts.bibliographyUrl, labels: opts.citationLabels, report: opts.report });
  const base = opts.math ? remark().use(remarkMath) : remark();
  const proc = base.use(remarkGfm).use(remarkDirective).use(glossaryDirectives(source)).use(linkGlossaryTables(opts.glossaryEntries ?? [], opts.report)).use(linkTerms(opts.termLinks ?? [])).use(remarkHtml, { sanitize: false });
  return String(await proc.process(source));
}

/**
 * THE DOCUMENTS LIST, UNCLUTTERED (owner, 2026-11-29: "list document, newline
 * and small text, not so bright blue links for alternative formats"): each
 * title on its own line, and its other formats (structured assets, Word, PDF,
 * each language, the KG) on the line below, small and in the text's colour.
 * A later step that adds a format (`withDocumentKgLinks`) adds it inside
 * `.fa-doc-formats`.
 */
export const DOC_LIST_STYLE =
  `<style>.fa-doc-list>li{margin:0 0 .7em}.fa-doc-list>li>a:first-child{font-weight:600}` +
  `.fa-doc-formats{display:block;font-size:.82em;opacity:.78;line-height:1.4}` +
  `.fa-doc-formats a{color:inherit;text-decoration:underline;text-decoration-color:color-mix(in srgb,currentColor 35%,transparent);text-underline-offset:2px}` +
  `.fa-doc-formats a:hover{text-decoration-color:currentColor}` +
  `.fa-doc-parts{margin:.3em 0 0 1em;font-size:.95em}.fa-doc-parts>summary{cursor:pointer;opacity:.85}.fa-doc-parts .fa-doc-list>li{margin:.3em 0}</style>`;

/** A document's other formats, as the small second line of its row; nothing when it has none. */
export function docFormats(links: readonly string[]): string {
  return links.length ? `<span class="fa-doc-formats">${links.join(" · ")}</span>` : "";
}

/**
 * The landing's two levels (owner, 2026-12-05: "one page per library group,
 * listed under its volume"). A document whose manifest declares
 * `meta.partOf: "<slug>"` is listed inside that document's row, not at the
 * top; its own page is unchanged. A `partOf` that names no document, or that
 * names a document which is itself a part, is an error, and the document is
 * listed at the top so it is not lost. Parts are ordered by title.
 */
export function nestDocuments<D extends { slug: string; title: string; partOf?: string }>(docs: readonly D[]): { top: D[]; parts: Map<string, D[]>; errors: string[] } {
  const bySlug = new Map(docs.map((d) => [d.slug, d]));
  const parts = new Map<string, D[]>();
  const top: D[] = [];
  const errors: string[] = [];
  for (const d of docs) {
    const parent = d.partOf === undefined ? undefined : bySlug.get(d.partOf);
    if (d.partOf === undefined) top.push(d);
    else if (!parent || parent.slug === d.slug) {
      errors.push(`${d.slug}: meta.partOf names "${d.partOf}", which is not another document of this folio`);
      top.push(d);
    } else if (parent.partOf !== undefined) {
      errors.push(`${d.slug}: meta.partOf names "${d.partOf}", which is itself a part of "${parent.partOf}"; parts nest one level`);
      top.push(d);
    } else parts.set(parent.slug, [...(parts.get(parent.slug) ?? []), d]);
  }
  for (const list of parts.values()) list.sort((a, b) => a.title.localeCompare(b.title));
  return { top, parts, errors };
}

/** A document's parts, folded under its row: "Parts (n)", or the parent's `meta.partsLabel`. */
export function partsHtml<D extends { partsLabel?: string }>(d: D, parts: readonly D[], row: (p: D) => string): string {
  if (!parts.length) return "";
  return `<details class="fa-doc-parts"><summary>${esc(d.partsLabel ?? "Parts")} (${parts.length})</summary>\n<ul class="fa-doc-list">\n${parts.map(row).join("\n")}\n</ul></details>`;
}

/** Every document in the folio: `folio/<slug>/<slug>.ts`, as the adapter resolves them. */
export function documentManifests(repoRoot: string): { slug: string; path: string }[] {
  return folioDocuments(folioDir(repoRoot));
}

export const OUTLINE_SCHEMA = "folio-outline/v1" as const;

export interface OutlineSection {
  /** The ChangeSet's section key: `<chapter dir>::<label ?? title>`. */
  key: string;
  title: string;
  label?: string;
  /** Block labels in manifest order. */
  blocks: string[];
}
export interface OutlineDocument {
  slug: string;
  title: string;
  /** The document's page, relative to the site root: `en/<slug>/index.html` (`document-site-route.ts`). */
  page: string;
  chapters: Array<{ title: string; label?: string; sections: OutlineSection[] }>;
  /**
   * Present when the page is lazy (bean v433): `page` is then a shell, the
   * text is in `<slug>/blocks/NNN.json` and the whole document in `hydrated`. `of`
   * maps each block to its chunk, so a change can name the file it alters
   * (rendered impact, bean `bnjs`).
   */
  lazy?: { hydrated: string; chunks: number; of: Record<string, number> };
}
export interface Outline {
  $schema: typeof OUTLINE_SCHEMA;
  documents: OutlineDocument[];
}

const isRef = (s: Section | SectionRef): s is SectionRef => !("blocks" in s);

/**
 * A manifest title as the outline shows it: inline `$…$` math as plain text
 * ({@link texToText}), since the review page's outline cannot typeset it
 * (owner, 2026-12-05: the mathlib4 outline showed "The function $x \log x +
 * 1 - x$"). The section KEY keeps the raw title, as the ChangeSet does.
 */
export function outlineTitle(t: string): string {
  return t.replace(/\$([^$]+)\$/g, (_m, tex: string) => texToText(tex));
}

/** One document's outline. Loads the manifests the Markdown build already loads. */
export async function documentOutline(manifestPath: string, folioRoot: string, slug: string): Promise<OutlineDocument> {
  const docDir = dirname(manifestPath);
  const paper = (await import(manifestPath)).default as Paper;
  const doc: OutlineDocument = { slug, title: outlineTitle(paper.title ?? slug), page: documentPage(slug), chapters: [] };
  for (const chRef of paper.chapters) {
    const chDir = join(docDir, chRef.dir);
    const chPath = join(chDir, `${chRef.dir}.ts`);
    if (!existsSync(chPath)) continue;
    const chapter = (await import(chPath)).default as Chapter;
    const rel = relative(folioRoot, chDir) || ".";
    const sections: OutlineSection[] = [];
    const walk = async (secs: Array<Section | SectionRef>) => {
      for (const sec of secs) {
        if (isRef(sec)) continue;
        const labels: string[] = [];
        for (const root of sec.blocks) {
          const ts = join(chDir, `${root}.ts`);
          if (!existsSync(ts)) continue;
          const b = (await import(ts)).default as { label?: string };
          if (b.label) labels.push(b.label);
        }
        sections.push({ key: `${rel}::${sec.label ?? sec.title}`, title: outlineTitle(sec.title), ...(sec.label ? { label: sec.label } : {}), blocks: labels });
        if (sec.subsections) await walk(sec.subsections);
      }
    };
    await walk(chapter.sections);
    doc.chapters.push({ title: outlineTitle(chapter.title), ...(chapter.label ? { label: chapter.label } : {}), sections });
  }
  return doc;
}

/**
 * Every labelled block of one document, with its source file and section, in
 * manifest order: what [edit] and [feedback] are built from (`block-actions`).
 * The source is the block's `.md` when it has one (the prose a person edits),
 * else its `.ts` manifest.
 */
export async function documentBlocks(
  manifestPath: string,
  repoRoot: string,
  slug: string,
  lean: LeanLinkContext | false = {},
): Promise<Array<BlockContext & { lean?: BlockLeanFacts }>> {
  const docDir = dirname(manifestPath);
  const paper = (await import(manifestPath)).default as Paper;
  const out: Array<BlockContext & { lean?: BlockLeanFacts }> = [];
  // The ∀ icon's facts (block-lean.ts): where sources link, read once.
  const leanCtx: LeanLinkContext | undefined = lean === false ? undefined : { ...leanSourceContext(repoRoot), ...lean };
  for (const chRef of paper.chapters) {
    const chDir = join(docDir, chRef.dir);
    const chPath = join(chDir, `${chRef.dir}.ts`);
    if (!existsSync(chPath)) continue;
    const chapter = (await import(chPath)).default as Chapter;
    const walk = async (secs: Array<Section | SectionRef>) => {
      for (const sec of secs) {
        if (isRef(sec)) continue;
        for (const root of sec.blocks) {
          const ts = join(chDir, `${root}.ts`);
          if (!existsSync(ts)) continue;
          const b = (await import(ts)).default as { label?: string };
          if (!b.label) continue;
          const md = join(chDir, `${root}.md`);
          const l = leanCtx ? blockLean(b as never, ts, docDir, repoRoot, leanCtx) : undefined;
          out.push({ label: b.label, source: relative(repoRoot, existsSync(md) ? md : ts), section: sec.title, page: documentPage(slug), ...(l ? { lean: l } : {}) });
        }
        if (sec.subsections) await walk(sec.subsections);
      }
    };
    await walk(chapter.sections);
  }
  return out;
}

/**
 * Where [edit] and [feedback] point, from the build's environment: the
 * repository is `GITHUB_REPOSITORY` in CI, else the checkout's `origin`; the
 * issue form is the folio's `.github/ISSUE_TEMPLATE/block-feedback.yml` when
 * it has one. Explicit options win.
 */
/** The page config, with the ✍ editor's issue form (cat-harness-tools `suggestTemplate`; named here too, so a tools pin that predates it still typechecks). */
export type BlockActionsWithSuggest = BlockActionsConfig & { suggestTemplate?: string };

export function defaultBlockActions(repoRoot: string, over: Partial<BlockActionsWithSuggest> = {}): BlockActionsWithSuggest {
  const origin = detectRepoUrl(repoRoot);
  const repo = over.repo ?? process.env.GITHUB_REPOSITORY ?? (origin && GITHUB_ORIGIN.test(origin) ? ownerRepo(origin) : undefined);
  const template = over.template ?? DEFAULT_TEMPLATE;
  const fields = readIssueForm(repoRoot, template);
  // One panel button per feedback kind whose form the folio has installed
  // (`issue-forms.ts --install`): each opens its own form, prefilled.
  // A folio adds buttons for forms of its own in `.github/feedback-panel.json`
  // (FOLIO_PANEL_FILE): there the form is the contract.
  const feedbackKinds = over.feedbackKinds ?? [
    ...panelKinds().flatMap((k) => {
      const form = `${k.name}.yml`;
      const declared = readIssueForm(repoRoot, form);
      return declared ? [{ order: k.panel!.order, kind: { name: k.name, template: form, fields: declared, title: k.panel!.word, heading: k.panel!.heading, explain: k.panel!.explain, form: panelForm(k) } }] : [];
    }),
    ...folioPanelEntries(repoRoot).flatMap((e) => {
      const declared = readIssueForm(repoRoot, e.form);
      const drawn = declared ? panelFormFromYaml(readFileSync(join(repoRoot, ".github", "ISSUE_TEMPLATE", e.form), "utf8")) : undefined;
      return declared ? [{ order: e.order, kind: { name: e.form.replace(/\.ya?ml$/, ""), template: e.form, fields: declared, title: e.word, heading: e.heading, explain: e.explain, ...(e.prefill ? { prefill: e.prefill } : {}), ...(drawn ? { form: drawn } : {}) } }] : [];
    }),
  ].sort((a, b) => a.order - b.order).map((x) => x.kind);
  // The ✍ editor files through the suggestion form when it is installed: a
  // repository with blank issues off turns its plain issue away.
  const suggestTemplate = over.suggestTemplate ?? (readIssueForm(repoRoot, `${blockSuggestionKind.name}.yml`) ? `${blockSuggestionKind.name}.yml` : undefined);
  return {
    ...(repo ? { repo } : {}),
    branch: over.branch ?? "main",
    ...(fields ? { template, templateFields: fields } : {}),
    ...(feedbackKinds.length ? { feedbackKinds } : {}),
    ...(suggestTemplate ? { suggestTemplate } : {}),
    ...(over.labels ? { labels: over.labels } : {}),
    ...(over.siteUrl ? { siteUrl: over.siteUrl } : {}),
    ...(over.content ? { content: over.content } : {}),
    ...(over.values ? { values: over.values } : {}),
    ...(over.graph ? { graph: over.graph } : {}),
    ...(over.suggest ? { suggest: over.suggest } : {}),
  };
}

/**
 * The document's downloads, as one line: the current Word (.docx) and PDF, by
 * the export's STABLE names (`latestNames`), so the link is always the newest
 * export and never names a commit; and the Export page, which lists every file
 * with its commit, size and checksum. `from` is the directory of the page the
 * line goes on, so the links are relative and the site works under any base.
 *
 * The files are written by `document-export.ts release`, a later site step,
 * into {@link documentExportDir}; the page only links them. A folio turns the
 * line on (`--downloads`) when its site build runs that step.
 */
/**
 * An eye beside a PDF's download link that opens the same PDF to READ in the
 * browser's own viewer, in a new tab, rather than saving it (owner,
 * 2026-12-15: "[eye] next to PDF links ... that opens the PDF to view not
 * download"). The same file without `download`: the browser shows a PDF it is
 * served as `application/pdf`. The eye is an SVG in `currentColor`, so it
 * takes the line's colour in light and dark mode; its accessible name says
 * what it does, since the glyph alone does not.
 */
export function pdfViewLink(href: string): string {
  return (
    `<a class="fa-pdf-view" href="${esc(href)}" target="_blank" rel="noopener" type="application/pdf" title="View the PDF in your browser" aria-label="View the PDF in your browser (opens in a new tab)">` +
    `<svg viewBox="0 0 24 24" width="1.1em" height="1.1em" aria-hidden="true" focusable="false" style="vertical-align:-.2em"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M1.5 12S5.5 4.5 12 4.5 22.5 12 22.5 12 18.5 19.5 12 19.5 1.5 12 1.5 12z"/><circle cx="12" cy="12" r="3.25" fill="none" stroke="currentColor" stroke-width="2"/></svg></a>`
  );
}

export function downloadLinks(slug: string, from: string, source?: string): string {
  const dir = fromPageDir(from, documentExportDir(slug));
  const latest = latestNames(slug);
  const at = (f: string) => esc(`${dir}/${f}`);
  return (
    `<p class="fa-downloads">Download the current version: ` +
    `<a href="${at(latest.pdf)}" download type="application/pdf">PDF</a> ${pdfViewLink(`${dir}/${latest.pdf}`)} · ` +
    `<a href="${at(latest.reviewDocx)}" download type="application/vnd.openxmlformats-officedocument.wordprocessingml.document">Word (.docx)</a> · ` +
    `<a href="${esc(dir)}/">all formats</a>` +
    (source ? ` · <a href="${esc(source)}">Source</a>` : "") +
    `</p>\n`
  );
}

/**
 * Where a document's source is kept on the forge: its own folder (the
 * directory of its manifest) on the branch the [edit] links open, so the
 * Download line's "Source" opens that document's folder rather than the
 * repository root (owner, 2026-12-13: "deep link to paper in the folio",
 * "make for all papers"). The repository is the [edit] links' own: the
 * explicit option, else `GITHUB_REPOSITORY` in CI, else a github.com
 * `origin`. Undefined when none is known.
 */
export function documentSourceUrl(repoRoot: string, docDir: string, over: Partial<Pick<BlockActionsConfig, "repo" | "branch">> = {}): string | undefined {
  const origin = over.repo ? undefined : detectRepoUrl(repoRoot);
  const repo = over.repo ?? process.env.GITHUB_REPOSITORY ?? (origin && GITHUB_ORIGIN.test(origin) ? ownerRepo(origin) : undefined);
  if (!repo) return undefined;
  const rel = relative(repoRoot, docDir).split(/[\\/]/).filter(Boolean);
  if (rel[0] === "..") return undefined;
  const path = rel.length ? `/${rel.map(encodeURIComponent).join("/")}` : "";
  return `https://github.com/${repo}/tree/${encodeURI(over.branch ?? "main")}${path}`;
}

/**
 * The manifest's abstract is also the LaTeX abstract, so its prose carries
 * TeX's ligatures and ties: `---` and `--` are the em and en dash, `~` a
 * non-breaking space. Read as Markdown they showed literally ("Part~I",
 * "Frobenius--Hopf"). Mathematics (`$…$`) is left as written.
 */
export function texProse(text: string): string {
  return text
    .split(/(\$\$[\s\S]*?\$\$|\$[^$]*\$)/)
    .map((part, i) => (i % 2 ? part : part.replace(/---/g, "\u2014").replace(/--/g, "\u2013").replace(/(?<!\\)~/g, "\u00a0")))
    .join("");
}

/**
 * A paper's front matter as a book sets it under the title: the authors in a
 * small font (small capitals), the date, and the abstract (owner, 2026-11-28:
 * *"need abstract"*, *"authors (small font)"*). The abstract is the
 * manifest's Markdown, rendered by `render` so its mathematics is set like
 * the text's, and a chapter it names links to that chapter
 * ({@link linkChapterMentions}). Empty when the manifest declares none of them.
 */
/** A built document's version: its commit date (YYYY-MM-DD), short sha, and where that commit is read. */
export interface DocumentVersion { date: string; commit?: string; /** The commit's page on GitHub. */ commitUrl?: string }

/**
 * The version of the checkout at `cwd`: the committer date and short sha of
 * `HEAD`. Outside a checkout, the build date with no sha, so a page is never
 * stamped older than what it shows.
 */
export function documentVersion(cwd: string): DocumentVersion {
  try {
    const out = execFileSync("git", ["-C", cwd, "log", "-1", "--format=%cs %h %H", "HEAD"], { encoding: "utf-8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    const [date, commit, full] = out.split(" ");
    if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
      // The sha links to its commit (owner, 2026-11-29: "SHA should be githublilnk"),
      // on the repository [edit] links to: GITHUB_REPOSITORY in CI, else origin.
      const origin = detectRepoUrl(cwd);
      const repo = process.env.GITHUB_REPOSITORY ?? (origin && GITHUB_ORIGIN.test(origin) ? ownerRepo(origin) : undefined);
      const commitUrl = repo && full ? `https://github.com/${repo}/commit/${full}` : undefined;
      return { date, ...(commit ? { commit } : {}), ...(commitUrl ? { commitUrl } : {}) };
    }
  } catch {
    // not a checkout: the build date
  }
  return { date: new Date().toISOString().slice(0, 10) };
}

/** An envelope, drawn in the text colour, for an author's mailto link. */
const MAIL_ICON = '<svg class="fa-icon" viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="M3 5h18v14H3zM3 5l9 8 9-8"/></svg>';

export async function frontMatter(
  paper: Pick<Paper, "authors" | "date" | "abstract"> & Partial<Pick<Paper, "emails">>,
  render: (md: string) => Promise<string>,
  chapters: { id: string; title: string }[] = [],
  /** On a translated page: the heading in its language, and the source language when the abstract is not translated. */
  opts: { heading?: string; untranslatedFrom?: string; version?: DocumentVersion } = {},
): Promise<string> {
  const authors = (paper.authors ?? []).filter((a) => a.trim());
  const parts: string[] = [];
  // Each author's email, when the manifest gives one (`emails`, parallel to
  // `authors`), as a mail icon linking to it (owner, 2026-12-10: "email should
  // be on ... too as a mailto icon").
  const named = (paper.authors ?? []).map((a, i) => ({ a, e: (paper.emails?.[i] ?? "").trim() })).filter(({ a }) => a.trim());
  const author = ({ a, e }: { a: string; e: string }) =>
    e ? `${esc(a)} <a class="fa-author-mail" href="mailto:${esc(e)}" title="${esc(e)}" aria-label="Email ${esc(a)}">${MAIL_ICON}</a>` : esc(a);
  if (authors.length) parts.push(`<p class="fa-authors">${named.map(author).join(", ")}</p>`);
  // The version's date, not the manifest's: the manifest `date` is when the
  // work began, typed once, and printing it made every version read as that
  // day (owner, 2026-11-29: "why date messed up", "keeps happening - address
  // route cause"). Without a version, the manifest date as before.
  const version = opts.version;
  if (version) parts.push(`<p class="fa-date">${esc(version.date)}${version.commit ? ` <span class="fa-date-commit">(commit ${version.commitUrl ? `<a href="${esc(version.commitUrl)}"><code>${esc(version.commit)}</code></a>` : `<code>${esc(version.commit)}</code>`})</span>` : ""}</p>`);
  else if (paper.date?.trim()) parts.push(`<p class="fa-date">${esc(paper.date.trim())}</p>`);
  if (paper.abstract?.trim()) {
    const heading = opts.heading ?? "Abstract";
    let body = linkChapterMentions(await render(texProse(paper.abstract.trim())), chapters);
    // Not translated: the source text, marked, in its own language (as an untranslated block is).
    if (opts.untranslatedFrom) body = `<div class="fa-untranslated" lang="${esc(opts.untranslatedFrom)}" dir="${directionOf(opts.untranslatedFrom)}">\n<p class="fa-untranslated-mark">(untranslated)</p>\n${body}\n</div>`;
    parts.push(`<section class="fa-abstract" aria-label="${esc(heading)}"><p class="fa-abstract-title">${esc(heading)}</p>\n${body}</section>`);
  }
  return parts.length ? `<div class="fa-front">\n${parts.join("\n")}\n</div>\n` : "";
}

/**
 * The paper's abstract in `locale`, from the catalogue named after the paper's
 * manifest (`translations/<locale>/<paper>.po`, msgctxt "abstract"); undefined
 * when the catalogue does not translate it.
 */
export function translatedAbstract(manifestPath: string, abstract: string | undefined, locale: string): string | undefined {
  if (!abstract?.trim()) return undefined;
  const docDir = dirname(manifestPath);
  const folioRoot = [resolve(docDir, "..", ".."), resolve(docDir, "..")].find((p) => existsSync(join(p, "translations"))) ?? docDir;
  const stem = basename(manifestPath).replace(/\.ts$/, "");
  const map = mergePoSources(resolvePoSources({ folioRoot, locale, chapterSlug: stem, blockStem: stem }, poResolveContext(folioRoot)), parsePo);
  const t = translateManifestText(abstract, map, "abstract");
  return t === abstract ? undefined : t;
}

/**
 * The paper's front matter with its contents card beside it. The card sits in
 * a column to the right of the title, the status badges, the download line,
 * the authors and the date, and the abstract runs under both at full width
 * (owner, 2026-12-04: *"TOC card above abstract and abstract full width"*,
 * *"TOC card in col to right of paper title/status/author"*; it replaces
 * 2026-11-29's card beside the abstract). One column on a narrow screen.
 *
 * `lead` (the download line, the language switcher) goes under the title,
 * where the badges the site chrome inserts after the `h1` also land; `tail`
 * goes after the abstract. Without a paper's front matter or without contents,
 * nothing is wrapped: `lead + front + contents + tail` after the title, as before.
 */
export function titleWithContents(html: string, front: string, contents: string, lead = "", tail = ""): string {
  const h1 = /<h1[\s>][\s\S]*?<\/h1>/.exec(html);
  if (!h1 || !front.includes("fa-front") || !contents) return afterTitle(html, lead + front + contents + tail);
  const abs = /<section class="fa-abstract"[\s\S]*?<\/section>\n?/.exec(front);
  const head = abs ? front.replace(abs[0], "") : front;
  const people = /<div class="fa-front">\s*<\/div>\n?/.test(head) ? "" : head;
  const grid = `<div class="fa-front-grid">\n<div class="fa-front-main">\n${h1[0]}\n${lead}${people}</div>\n<div class="fa-front-side">\n${contents}</div>\n</div>\n${abs ? abs[0] : ""}${tail}`;
  return html.slice(0, h1.index) + grid + html.slice(h1.index + h1[0].length);
}

/** Each chapter heading (`h2`) with the anchor the assembly writes before it, in order: `{ id, title }`, the title as text. */
export function chapterAnchors(html: string): { id: string; title: string }[] {
  // Text for matching only, never written back: the characters outside
  // tags, with only the quote entities read back (a title's "<" stays
  // "&lt;"). A scan, not a tag-stripping regex, so nothing half-stripped
  // can be left to read as markup.
  const text = (h: string) => {
    let t = "";
    let inTag = false;
    for (const ch of h) {
      if (ch === "<") inTag = true;
      else if (ch === ">" && inTag) inTag = false;
      else if (!inTag) t += ch;
    }
    return t.replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
  };
  // A Part's heading ({@link withParts}) is not a chapter.
  return [...html.matchAll(/<p><a id="([^"]+)"><\/a><\/p>\s*<h2(\s[^>]*)?>([\s\S]*?)<\/h2>/g)]
    .filter((m) => !/\bfa-part\b/.test(m[2] ?? ""))
    .map((m) => ({ id: m[1]!, title: text(m[3]!) }))
    .filter((c) => c.title);
}

/**
 * The first mention of each chapter's title in `html`'s text, linked to the
 * chapter (owner, 2026-11-28: *"things like 'Author's Note' and other internal
 * references should be linked"*). For the abstract, which the manifest holds
 * as plain prose because LaTeX sets it too. A mention inside a tag, a link or
 * code is left alone; the longest titles are tried first, so a title that
 * contains another wins.
 */
export function linkChapterMentions(html: string, chapters: { id: string; title: string }[]): string {
  const escHtml = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const reEsc = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  let out = html;
  for (const c of [...chapters].sort((a, b) => b.title.length - a.title.length)) {
    if (c.title.length < 4) continue;
    const forms = [c.title, escHtml(c.title), escHtml(c.title).replace(/'/g, "&#x27;")];
    const re = new RegExp(`(<(?:a|code)\\b[\\s\\S]*?</(?:a|code)>|<[^>]*>)|\\b(${[...new Set(forms)].map(reEsc).join("|")})(?![\\w-])`, "g");
    let done = false;
    out = out.replace(re, (m, skip: string | undefined, hit: string | undefined) => {
      if (skip || done || !hit) return m;
      done = true;
      return `<a class="fa-xref" href="#${esc(c.id)}">${hit}</a>`;
    });
  }
  return out;
}

/** `line` just after the page's first `</h1>`, the document's title; at the top when it has none. */
export function afterTitle(html: string, line: string): string {
  const i = html.indexOf("</h1>");
  return i < 0 ? line + html : html.slice(0, i + 5) + "\n" + line + html.slice(i + 5);
}

/** The current Word and PDF of a document, relative to the site root. */
export function downloadTargets(slug: string): { docx: string; pdf: string } {
  const latest = latestNames(slug);
  return { docx: `${documentExportDir(slug)}/${latest.reviewDocx}`, pdf: `${documentExportDir(slug)}/${latest.pdf}` };
}

export interface SiteBuildResult {
  /** `title`: the manifest's title, with its `meta.status` (e.g. "Working Draft") when it declares one. */
  /** `assets`: the structured-assets page, relative to the site root, when the document has any structured block. */
  /** `downloads`: the current Word and PDF, relative to the site root, when built with `downloads` ({@link downloadLinks}). */
  /** `partOf`: the slug of the document this one is a part of (`meta.partOf`), when it declares one; `partsLabel`: what a parent calls its parts (`meta.partsLabel`). */
  documents: { slug: string; title: string; blocks: number; page: string; partOf?: string; partsLabel?: string; assets?: string; downloads?: { docx: string; pdf: string }; translations?: { locale: string; page: string; translated: number; total: number }[] }[];
  errors: string[];
  /** QA lines that do not fail the build, such as a glossary-table term with no glossary entry. */
  warnings: string[];
}

export async function buildDocumentSite(
  repoRoot: string,
  outDir: string,
  opts: {
    math?: boolean;
    actions?: Partial<BlockActionsConfig> | false;
    lazy?: "auto" | "always" | "never";
    /**
     * A lazy page loads one chapter at a time (`--lazy-chapters`). Off by
     * default: a public-comment release adds its notes to the page by block
     * anchor, and in this mode the anchors are in the chapters' data.
     */
    lazyChapters?: boolean;
    /** Write the landing as a Jekyll page in this layout ({@link landingPage}). */
    landingLayout?: string;
    /**
     * Write each document's page as a Jekyll page in this layout
     * ({@link themedDocumentPage}). The one-page `index.hydrated.html` of a
     * lazy document stays standalone.
     */
    documentLayout?: string;
    /** The published bibliography sub-graph page whose entries each `\cite` key links (`<url>/<key>/`). Absent: citations are not links. */
    bibliographyUrl?: string;
    /** The back-matter indices every document's Contents card and rail list after its figures and tables ({@link DocumentIndexLink}). */
    indices?: readonly DocumentIndexLink[];
    /** Link each Capitalized glossary term in prose to its glossary entry (`glossary-term-links.ts`). */
    linkTerms?: boolean;
    /** Put the Word and PDF download links ({@link downloadLinks}) under each document's title, on its structured-assets page and on the landing. */
    downloads?: boolean;
    /**
     * The ∀ icon on every block a Lean declaration formalises ({@link leanLinks}). `false`: no ∀.
     * `index`: doc-gen4's declaration index to read (a path or a URL) instead of the
     * built site's or the published site's.
     */
    lean?: false | { index?: string };
  } = {},
): Promise<SiteBuildResult> {
  // Math defaults on only for a paper layer; see the note on renderDocumentHtml.
  const math = opts.math ?? readHarnessConfig(repoRoot)?.contentType === "paper";
  const docs = documentManifests(repoRoot);
  // The locales the folio declares a translation into (document-locales.ts).
  const { source, targets, publishUntranslated } = declaredLocales(readHarnessConfig(repoRoot)?.translation);
  // The source's pages stay where they were, under the page locale.
  const routeOf = (l: string) => (l === source ? PAGE_LOCALE : l);
  const result: SiteBuildResult = { documents: [], errors: [], warnings: [] };
  const lazyOf = new Map<string, NonNullable<OutlineDocument["lazy"]>>();
  if (docs.length === 0) {
    result.errors.push(`no document manifest under ${folioDir(repoRoot)} (expected folio/<slug>/<slug>.ts)`);
    return result;
  }
  if (opts.landingLayout) layoutName(opts.landingLayout, "landing");
  const themed = opts.documentLayout === undefined ? undefined : layoutName(opts.documentLayout, "document");
  mkdirSync(outDir, { recursive: true });
  const contributions = await loadContributions<FolioContribution, ContributionRegistry>(repoRoot, new ContributionRegistry());
  // The ✍ suggest editor's checks and Crepe settings for this content type
  // (editor-checker nodes, bean 4dx7), bundled once for every document.
  const contentType = readHarnessConfig(repoRoot)?.contentType;
  const suggestProfiles = contentType ? await bundleEditorProfiles(repoRoot, contentType, join(outDir, ...SUGGEST_DIR.split("/")), "") : [];
  let library: LibraryLink[] | undefined;
  let citeLabels: Map<string, string> | undefined;
  let privateStoreRepo: string | undefined;
  /** Every node this site serves at its IRI ({@link writeNodeIris}). */
  const iriNodes: PublishedNode[] = [];
  // A block of one document may link into another of the same folio,
  // `<slug>:<label>` (issue #841): the link goes to that document's page.
  const crossDocs = await crossDocumentIndex(docs);
  for (const d of docs) {
    const built = await buildDocumentMarkdown(d.path);
    // Every figure, diagram and table shows a number and links its anchor,
    // in the whole page, the lazy chunks and the figures list (figure-numbers.ts).
    built.markdown = figureTitlesBelow(numberFigures(built.markdown));
    for (const i of built.issues) if (i.level === "error") result.errors.push(`${d.slug}: ${i.message}`);
    const manifest = (await import(d.path)).default as Paper;
    // A document with a status ("Working Draft") carries it in its title
    // everywhere: the heading, the page title and the landing list.
    const status = typeof manifest.meta?.status === "string" ? manifest.meta.status : undefined;
    const title = withStatus(manifest.title ?? d.slug, status);
    if (status && manifest.title) built.markdown = built.markdown.replace(`# ${manifest.title}\n`, `# ${title}\n`);
    const termLinks = opts.linkTerms ? await glossaryTermLinks(repoRoot, documentPageDir(d.slug)) : undefined;
    // The Term cells of the document's glossary table link the glossary-folder
    // page's rows (glossary-term-links.ts); always on. A term with no entry is
    // reported once, though the lazy page renders the table twice.
    const tableEntries = await glossaryEntries(repoRoot, documentPageDir(d.slug));
    const reported = new Set<string>();
    const report = (m: string) => {
      if (reported.has(m)) return;
      reported.add(m);
      result.warnings.push(`${d.slug}: ${m}`);
    };
    // A figure that is a view of the layer's ArchiMate model is drawn from
    // the model, linked to the view's page (live-figures.ts); the PNG stays the fallback.
    const live = liveFigures(repoRoot, documentPageDir(d.slug));
    // The structured-assets page (structured-assets.ts): every requirement,
    // persona, scenario and data element in one table per kind; each card's
    // kind label links to its table (owner, card Q-SAV-1 = A, 2026-11-02).
    const assets = await structuredAssets(d.path);
    const assetKinds = new Set(assets.map((a) => a.kind));
    // Data element cards fold their table and link their glossary entry (Q-DE-1 A).
    const entryLinks = assetKinds.has("data-element") ? (termLinks ?? (await glossaryTermLinks(repoRoot, documentPageDir(d.slug)))) : [];
    // External glossaries the layer cites, noted above the document's own
    // glossary (owner, 2026-11-02; external-glossaries.ts).
    const extGlossaries = externalGlossaries(repoRoot);
    const firstEntry = extGlossaries.length ? await firstGlossaryLabel(d.path) : undefined;
    // A ```tex fence's pre-rendered SVG (render-tex-blocks.ts), copied beside the page below.
    const texSvgs = texSvgIndex(dirname(d.path));
    const texUsed = new Set<string>();
    // The document's KG nodes, read before its pages so every block's title
    // links its own page, at its IRI, and a lazy page's loader can fall back to it.
    const graph = await documentGraph(dirname(d.path), d.slug, contributions);
    const iriBase = siteIriBase(repoRoot);
    const blockIris = new Map<string, string>();
    for (const n of iriBase === undefined ? [] : graph.nodes) {
      const at = nodeIri(n.current);
      const path = at === undefined ? undefined : nodeSitePath(at, iriBase!);
      if (path !== undefined) blockIris.set(n.label, path);
    }
    const titlePages = new Map([...blockIris].map(([label, p]) => [label, `${posix.relative(documentPageDir(d.slug), p)}/`] as const));
    const render = async (md: string) => {
      const rendered = await renderDocumentHtml(siteCrossDocumentRefs(md, d.slug, crossDocs), { math, bibliographyUrl: opts.bibliographyUrl, citationLabels: (citeLabels ??= citationLabels(repoRoot)), termLinks, glossaryEntries: tableEntries, report, texSvgs, texUsed });
      const h = withExternalGlossaries(
        linkedSvgFigures(withLiveFigures(siteCrossDocumentLinks(rendered, d.slug, crossDocs), live), dirname(d.path)),
        firstEntry,
        extGlossaries,
      );
      return linkBlockTitles(assetKinds.size ? lightenDataElements(linkKindLabels(h, assetKinds), entryLinks) : h, titlePages);
    };
    const pageDirOf = documentPageDir(d.slug);
    // The line's "Source" opens this document's own folder on the forge.
    const sourceOf = opts.downloads ? documentSourceUrl(repoRoot, dirname(d.path), opts.actions || {}) : undefined;
    const downloads = opts.downloads ? downloadLinks(d.slug, pageDirOf, sourceOf) : "";
    // Numbered citations and the reference list, linked both ways (citation-links.ts).
    library ??= opts.bibliographyUrl ? await libraryLinks(repoRoot, opts.bibliographyUrl) : [];
    const blocks = await documentBlocks(d.path, repoRoot, d.slug, opts.lean === false ? false : await leanLinks(repoRoot, outDir, d.slug, opts, dirname(d.path)));
    // One version per declared locale with at least one translated block
    // (or every declared locale, when the folio sets publishUntranslated),
    // from the merged catalogues; the rest of its text is the source, marked.
    const versions: { locale: string; markdown: string; translated: number; total: number; title: string }[] = [];
    const labels = new Set(blocks.map((b) => b.label));
    for (const loc of targets) {
      const lb = await buildDocumentMarkdown(d.path, { locale: loc });
      for (const i of lb.issues) if (i.level === "error") result.errors.push(`${d.slug} (${loc}): ${i.message}`);
      const m = markUntranslated(figureTitlesBelow(numberFigures(lb.markdown)), built.markdown, labels, source);
      if (!publishesLocale(m.translated, publishUntranslated)) continue;
      const h1 = /^# (.+)$/m.exec(m.markdown)?.[1]?.trim();
      versions.push({ locale: loc, markdown: m.markdown, translated: m.translated, total: m.total, title: withStatus(h1 ?? title, undefined) });
    }
    // A paper's chapters, sections and numbered blocks carry their
    // hierarchical numbers (II.1, II.1.3, "Proposition II.1.4"; section-numbers.ts),
    // after the translations are compared with the source, so the comparison sees neither.
    if (math) {
      const numbers = await documentNumbering(d.path);
      built.markdown = numberHeadings(built.markdown, numbers);
      for (const v of versions) v.markdown = numberHeadings(v.markdown, numbers);
    }
    const locales = versions.length ? [source, ...versions.map((v) => v.locale)] : [];
    const localeHead = locales.length ? hreflangLinks(source, locales, d.slug, routeOf) + `<style>${LOCALE_STYLE}</style>\n` : "";
    const sourceMeta: PageMeta = { lang: source, dir: directionOf(source), head: localeHead };
    const switcher = languageSwitcher(source, locales, d.slug, routeOf);
    // The Parts the PDF prints, as headings on the page (withParts).
    // Named apart from the lazy branch's own `parts` (its blocks), which shadowed it there.
    // Each Part links its own page, written below (partPageBody); a translation's Parts do not.
    const partStarts = (await documentParts(d.path)).map((p) => ({ ...p, href: `${partPageDir(p)}/index.html` }));
    const whole = withParts(await render(built.markdown), partStarts);
    // From the whole document, so a lazy page's shell lists the figures its blocks hold.
    const contents = contentsList(whole, opts.indices);
    // A paper's authors and abstract under its title (frontMatter); a document folio's page is unchanged.
    const version = documentVersion(repoRoot);
    const front = math ? await frontMatter(manifest, render, chapterAnchors(whole), { version }) : "";
    // The download line straight under the title, as main has it (pdfLinkFirst).
    const sourceHead = (h: string) => titleWithContents(h, front, contents, downloads, switcher);
    const html = sourceHead(linkCitations([{ html: whole }], { library })[0]!);
    // The page under the locale, its data where it was (document-site-route.ts).
    const dir = join(outDir, ...documentPageDir(d.slug).split("/"));
    const data = join(outDir, ...documentDataDir(d.slug).split("/"));
    mkdirSync(dir, { recursive: true });
    const mathOpts = math ? { macros: katexMacros(manifest.macros) } : undefined;
    // Each Part's own page: its scope, its chapters and its key results (partPageBody).
    if (partStarts.length) {
      const partData = await partContents(d.path);
      for (const p of partStarts) {
        const pdir = join(dir, partPageDir(p));
        mkdirSync(pdir, { recursive: true });
        const ptitle = p.annex ? p.title : `Vol ${partNumber(p)} \u00b7 ${p.title}`;
        writeFileSync(join(pdir, "index.html"), page(`${ptitle} \u2014 ${manifest.title ?? d.slug}`, partPageBody({ title }, p, partStarts, partData, (l) => titlePages.get(l)), mathOpts, "", sourceMeta));
      }
    }
    // `values`: where the ✍ suggest editor reads each variable's current value,
    // `graph` the labels and keys its checks warn against, `suggest` its profiles;
    // all relative to this page.
    const pageDir = documentPageDir(d.slug);
    const suggest = suggestProfiles.length
      ? { katexMacros: mathOpts?.macros ?? {}, profiles: suggestProfiles.map((p) => ({ ...p, module: fromPageDir(pageDir, `${SUGGEST_DIR}/${p.module}`) })) }
      : undefined;
    const cfg = opts.actions === false ? undefined : defaultBlockActions(repoRoot, {
      content: d.slug,
      values: fromPageDir(pageDir, VALUES_FILE),
      graph: fromPageDir(pageDir, `${documentDataDir(d.slug)}/graph.jsonld`),
      ...(suggest ? { suggest } : {}),
      ...(opts.actions ?? {}),
    });
    // [edit] and [feedback] on every block (REQ-17, bean uphx). Off only when asked.
    // The compact form brings the runtime with it. The full form (a small,
    // one-page document) gets it too: the runtime is what adds ✍ suggest beside
    // every ✎ edit, and a document is not less editable for being short.
    // Reference review (skill bib-review): wherever the block panel's runtime
    // is, the 📚 badge, review controls and PDF provenance capture follow it.
    // The recorded reviews are published beside the page's data and loaded
    // when the page settles; a document with none publishes none.
    const reviewSummary = (() => {
      const p = join(dirname(d.path), BIB_REVIEW_FILE);
      return existsSync(p) ? summarizeLog(BibReviewLogSchema.parse(JSON.parse(readFileSync(p, "utf8")))) : undefined;
    })();
    if (reviewSummary && cfg?.repo) {
      mkdirSync(data, { recursive: true });
      writeFileSync(join(data, BIB_REVIEW_FILE), JSON.stringify(reviewSummary));
    }
    // The folio's private document store, named (never linked into) so a reviewer
    // with access knows where a copy that is not open is held.
    const bibScript = cfg?.repo
      ? bibReviewScript({
          repo: cfg.repo,
          content: d.slug,
          ...(reviewSummary ? { data: fromPageDir(pageDir, `${documentDataDir(d.slug)}/${BIB_REVIEW_FILE}`) } : {}),
          ...(opts.bibliographyUrl ? { bibliography: opts.bibliographyUrl } : {}),
          ...((privateStoreRepo ??= privateStoreOf(repoRoot)?.repo ?? "") ? { privateStore: privateStoreRepo } : {}),
        })
      : "";
    const withBib = (h: string) => (bibScript && h.includes('id="fa-edit-cfg"') && !h.includes('id="fa-bib-review"') ? h.replace("</body>", `${bibScript}</body>`) : h);
    const withActions = (h: string, compact = false) => {
      if (!cfg) return h;
      const r = injectBlockActions(h, blocks, cfg, { compact });
      return withBib(compact || r.inserted === 0 ? r.html : r.html.replace("</body>", `${compactActionsScript(cfg, documentPage(d.slug))}</body>`));
    };
    // A lazy page (bean v433): `index.hydrated.html` is the whole document;
    // `index.html` is a shell whose blocks (and, with --lazy-chapters, whose
    // chapters) load as data from `data`. The source page and, since
    // 2026-11-29, every translation are built this way: a translation was the
    // whole document on one page, 16 MB for qou's French, which took 14 s to
    // open and which the browser then failed to paint (owner: "slow load",
    // "TOC was visible, then scrolled away, then back and now gone").
    // `rebase` moves the source page's relative links to a translation's
    // directory; `actions` adds [edit]/[feedback], which only the source has.
    const lazyPage = async (o: {
      markdown: string; whole: string; hydrated: string; head: (html: string) => string; dir: string; dataSite: string; pageDir: string;
      title: string; meta: PageMeta; actions: boolean; locale?: string; rebase?: (h: string) => string;
      parts?: readonly PartStart[]; partLabel?: (roman: string) => string; locales?: PageLocales;
      /** Each block's own page (site-relative), for the loader's fallback. */
      iri?: ReadonlyMap<string, string>;
      /** Filled with each block's rendered HTML, relative to `pageDir`: the text its own page shows. */
      blockHtml?: Map<string, string>;
    }): Promise<LazyIndex> => {
      const rebase = o.rebase ?? ((h: string) => h);
      const oData = join(outDir, ...o.dataSite.split("/"));
      const act = (h: string, compact = false) => (o.actions ? withActions(h, compact) : h);
      // The whole document on one page, for file://, no-JS readers and tools.
      // Searched in full, its hits opening the shell beside it, which loads the chapter they name.
      writeFileSync(join(o.dir, "index.hydrated.html"), searchableDocument(act(page(o.title, pageContents(o.hydrated) + o.hydrated, mathOpts, "", o.meta))));
      const split = splitBlocks(o.markdown, new Set(blocks.map((b) => b.label)));
      const index: LazyIndex = { chunks: 0, of: {}, ids: {} };
      const here = new Set(split.blocks.map((b) => b.label));
      const iri = o.iri === undefined ? undefined : blockIriIndex(new Map([...o.iri].filter(([l]) => here.has(l))), o.pageDir);
      if (iri) index.iri = iri;
      const idBlock: Record<string, string> = {};
      mkdirSync(join(oData, "blocks"), { recursive: true });
      // Rendered first, so a citation in one chunk and the reference list in
      // another are numbered and linked together.
      const parts: { label: string; html: string }[] = [];
      for (const b of split.blocks) parts.push({ label: b.label, html: await render(b.markdown) });
      const refs = findReferenceList(o.whole)?.anchors.filter((a) => parts.some((p) => p.label === a)).pop();
      const linked = (refs ? linkCitations(parts, { refBlock: refs, library }) : parts.map((p) => p.html)).map(rebase);
      for (let i = 0; i < split.blocks.length; i += LAZY_CHUNK) {
        const n = index.chunks++;
        const chunk: Record<string, string> = {};
        for (const [j, b] of split.blocks.slice(i, i + LAZY_CHUNK).entries()) {
          const h = linked[i + j]!;
          chunk[b.label] = h;
          o.blockHtml?.set(b.label, h);
          index.of[b.label] = n;
          for (const id of idsIn(h)) { index.ids[id] ??= n; idBlock[id] ??= b.label; }
        }
        writeFileSync(join(oData, "blocks", `${String(n).padStart(3, "0")}.json`), JSON.stringify(chunk));
      }
      // One chapter at a time (owner, 2026-11-27): the shell keeps the title and
      // the chapter headings; each chapter's sections, block placeholders and
      // [edit]/[feedback] rows are `<data>/chapters/NNN.json`, loaded when the
      // reader reaches the chapter, opens it, or follows a link into it.
      const chaps = opts.lazyChapters ? splitChapters(split.shell) : { head: split.shell, chapters: [] };
      let shellMd = split.shell;
      if (chaps.chapters.length) {
        const chap = { n: chaps.chapters.length, of: {} as Record<string, number> };
        mkdirSync(join(oData, "chapters"), { recursive: true });
        shellMd = [chaps.head, ...chaps.chapters.map((c, n) =>
          `${c.lead}\n\n<div class="fa-chap" data-chap="${n}"><button type="button" class="fa-chap-open">Show this chapter</button></div>\n`)].join("\n");
        for (const [n, c] of chaps.chapters.entries()) {
          let h = rebase(await render(c.body));
          if (themed) h = headingIds(h);
          if (o.actions && cfg) h = injectBlockActions(h, blocks, cfg, { compact: true }).html;
          writeFileSync(join(oData, "chapters", `${String(n).padStart(3, "0")}.json`), JSON.stringify({ html: h }));
          for (const id of idsIn(h)) chap.of[id] ??= n;
          for (const m of h.matchAll(/data-blk="([^"]+)"/g)) chap.of[m[1]!] ??= n;
        }
        for (const [id, label] of Object.entries(idBlock)) if (chap.of[label] !== undefined) chap.of[id] ??= chap.of[label];
        index.chap = chap;
      }
      const shellHtml = o.head(rebase(withParts(await render(shellMd), o.parts ?? partStarts, undefined, o.partLabel)));
      const note = LAZY_OPEN + `<p class="fa-one-page">${index.chap ? "Each chapter loads when you reach it." : "The text loads as you read."} <a href="index.hydrated.html">The whole document on one page.</a></p>\n<noscript><p><a href="index.hydrated.html">Read the whole document on one page.</a></p></noscript>\n`;
      const dataDir = fromPageDir(o.pageDir, o.dataSite);
      const loader = lazyLoader(index, `${dataDir}/blocks`, `${dataDir}/chapters`);
      // The shell holds no block, so the actions runtime and styles that the
      // chapters' rows need are added here rather than by injection.
      const actionsRuntime = (h: string) =>
        withBib(!o.actions || !index.chap || !cfg || h.includes('id="fa-edit-cfg"') ? h
          : h.replace("</head>", `<style>${BLOCK_ACTIONS_CSS}</style></head>`).replace("</body>", `${compactActionsScript(cfg, documentPage(d.slug))}</body>`));
      if (themed) writeFileSync(join(o.dir, "index.html"), themedDocumentPage(themed, o.title, actionsRuntime(act(page(o.title, note + headingIds(shellHtml), mathOpts, loader, o.meta), true)), o.locale, o.locales));
      else writeFileSync(join(o.dir, "index.html"), actionsRuntime(act(page(o.title, pageContents(shellHtml) + note + shellHtml, mathOpts, loader, o.meta), true)));
      return index;
    };
    const lazy = opts.lazy === "always" || ((opts.lazy ?? "auto") === "auto" && blocks.length >= LAZY_THRESHOLD);
    // The text of each block, for its page at its IRI (the source page's).
    const blockHtml = new Map<string, string>();
    // Themed, the theme's sidebar is the page's index, built from heading ids;
    // the rail's declared contents (pageContents) would be a second one.
    if (!lazy) {
      if (themed) writeFileSync(join(dir, "index.html"), themedDocumentPage(themed, title, withActions(page(title, headingIds(html), mathOpts, "", sourceMeta)), undefined, { available: locales }, true));
      else writeFileSync(join(dir, "index.html"), searchableDocument(withActions(page(title, pageContents(html) + html, mathOpts, "", sourceMeta))));
    } else {
      const index = await lazyPage({ markdown: built.markdown, whole, hydrated: html, head: sourceHead, dir, dataSite: documentDataDir(d.slug), pageDir: documentPageDir(d.slug), title, meta: sourceMeta, actions: true, locales: { available: locales }, iri: blockIris, blockHtml });
      lazyOf.set(d.slug, { hydrated: hydratedPage(d.slug), chunks: index.chunks, of: index.of });
    }
    if (assets.length) {
      const assetsDir = join(dir, ASSETS_DIR);
      mkdirSync(assetsDir, { recursive: true });
      const body = afterTitle(structuredAssetsBody(title, assets), opts.downloads ? downloadLinks(d.slug, `${pageDirOf}/${ASSETS_DIR}`, sourceOf) : "");
      const assetsTitle = `${title}: structured assets`;
      writeFileSync(join(assetsDir, "index.html"), themed ? themedDocumentPage(themed, assetsTitle, page(assetsTitle, body)) : page(assetsTitle, body));
    }
    // A document's images live in `folio/<slug>/media/` and its blocks link
    // them as `media/<file>`, relative to the document's page, so they go
    // beside the page. Copied, so a figure in the preview is the figure in the folio.
    for (const e of graph.errors.slice(0, GRAPH_ERRORS_LISTED)) result.errors.push(`${d.slug}: ${e}`);
    if (graph.errors.length > GRAPH_ERRORS_LISTED) result.errors.push(`${d.slug}: … and ${graph.errors.length - GRAPH_ERRORS_LISTED} more KG node errors`);
    // Every copy of a node is the node as the generator writes it now, so each
    // names the IRI it is served at (node-iri-files.ts): the committed text
    // differs from it only while it awaits the rebase off the old shared
    // `@base`, and any other difference failed the build above.
    for (const n of graph.nodes) {
      mkdirSync(dirname(join(data, "kg", n.rel)), { recursive: true });
      writeFileSync(join(data, "kg", n.rel), n.current);
    }
    // Each node at its IRI too (below), read on this page at its block's anchor.
    // A lazy document's block also shows its text there, with a link to its
    // source, so it can be read when the document page does not load.
    // The math renderer only, not the paper's typesetting (PAPER_STYLE, ~6 KB):
    // the head is repeated on every block's page, ~4,000 on a large paper.
    const head = mathOpts ? mathHead(mathOpts).replace(PAPER_STYLE, "") : undefined;
    for (const n of graph.nodes) {
      const text = blockHtml.get(n.label);
      const src = sourceUrlOf(repoRoot, n.source, n.current, cfg);
      iriNodes.push({
        text: n.current, source: n.source, page: `${documentPageDir(d.slug)}/#${n.label}`,
        ...(text === undefined ? {} : { html: text, htmlDir: documentPageDir(d.slug), ...(head ? { head } : {}) }),
        ...(src === undefined ? {} : { sourceUrl: src }),
      });
    }
    mkdirSync(data, { recursive: true });
    writeFileSync(join(data, "graph.jsonld"), graphDocument(graph.nodes.map((n) => n.current)));
    const media = join(dirname(d.path), "media");
    if (existsSync(media)) cpSync(media, join(dir, "media"), { recursive: true });
    for (const svg of texUsed) {
      mkdirSync(dirname(join(dir, svg)), { recursive: true });
      cpSync(join(dirname(d.path), svg), join(dir, svg));
    }
    // Each translated version: the whole document on one page, in its own
    // language and direction, at `<locale>/<slug>/` (document-locales.ts).
    // Its body is rendered as the source page's is, so every relative link in
    // it (glossary, live figures, other documents, the library, the structured
    // assets, media) is rebased from the source page's directory to its own:
    // a link that resolves from `en/<slug>/` lands nowhere from `<locale>/<slug>/`.
    // No [edit]/[feedback]: they open the SOURCE block, and a reader of the
    // French page would be editing English; translation feedback has its own route.
    const translations: NonNullable<SiteBuildResult["documents"][number]["translations"]> = [];
    for (const v of versions) {
      const vdir = join(outDir, v.locale, d.slug);
      mkdirSync(vdir, { recursive: true });
      // The Parts in the locale: "Partie I", its title from the chapter's catalogue (msgctxt "title").
      const vparts = translatedParts(d.path, partStarts, v.locale);
      const vwhole = withParts(await render(v.markdown), vparts, undefined, (r) => partLabel(v.locale, r));
      // The same Download line as the source page, linking the source-language
      // Word and PDF: a reader of a translation can still reach every rendering.
      const lead = languageSwitcher(v.locale, locales, d.slug, routeOf) + translationNote(source, v.translated, v.total) + (opts.downloads ? downloadLinks(d.slug, `${v.locale}/${d.slug}`, sourceOf) : "");
      const vdirSite = `${v.locale}/${d.slug}`;
      const vbody = rebaseHtmlUrls(linkCitations([{ html: vwhole }], { library })[0]!, pageDirOf, vdirSite);
      // The authors and abstract as on the source page, the abstract in the locale
      // when its catalogue translates it and the source, marked, when it does not.
      const vabs = math ? translatedAbstract(d.path, manifest.abstract, v.locale) : undefined;
      const vfront = math ? await frontMatter({ ...manifest, abstract: vabs ?? manifest.abstract }, render, chapterAnchors(vwhole), { heading: abstractLabel(v.locale), version, ...(vabs ? {} : { untranslatedFrom: source }) }) : "";
      // The indices' page links rebased like the body's: they resolve from the source page's directory.
      const vhead = (h: string) => titleWithContents(h, vfront, rebaseHtmlUrls(contentsList(vwhole, opts.indices), pageDirOf, vdirSite), lead);
      const vlocales: PageLocales = { available: locales, status: "unverified", source: title };
      const vhtml = vhead(vbody);
      const meta: PageMeta = { lang: v.locale, dir: directionOf(v.locale), head: localeHead };
      // Lazy as the source page is, its data under `<data>/i18n/<locale>/`.
      if (lazy) await lazyPage({ markdown: v.markdown, whole: vwhole, hydrated: vhtml, head: vhead, dir: vdir, dataSite: `${documentDataDir(d.slug)}/i18n/${v.locale}`, pageDir: vdirSite, title: v.title, meta, actions: false, locale: v.locale, rebase: (h) => rebaseHtmlUrls(h, pageDirOf, vdirSite), parts: vparts, partLabel: (r) => partLabel(v.locale, r), locales: vlocales, iri: blockIris });
      else writeFileSync(
        join(vdir, "index.html"),
        themed ? themedDocumentPage(themed, v.title, page(v.title, headingIds(vhtml), mathOpts, "", meta), v.locale, vlocales, true) : searchableDocument(page(v.title, pageContents(vhtml) + vhtml, mathOpts, "", meta)),
      );
      translations.push({ locale: v.locale, page: `${vdirSite}/index.html`, translated: v.translated, total: v.total });
    }
    result.documents.push({
      slug: d.slug,
      title,
      blocks: built.blockCount,
      page: documentPage(d.slug),
      ...(typeof manifest.meta?.partOf === "string" ? { partOf: manifest.meta.partOf } : {}),
      ...(typeof manifest.meta?.partsLabel === "string" ? { partsLabel: manifest.meta.partsLabel } : {}),
      ...(assets.length ? { assets: `${documentPageDir(d.slug)}/${ASSETS_DIR}/index.html` } : {}),
      ...(opts.downloads ? { downloads: downloadTargets(d.slug) } : {}),
      ...(translations.length ? { translations } : {}),
    });
  }
  const nesting = nestDocuments(result.documents);
  result.errors.push(...nesting.errors);
  // A reader looks for the document by its title, not its folder name (owner, 2026-11-01).
  const row = (d: SiteBuildResult["documents"][number]): string =>
    `<li><a href="${esc(d.page)}">${esc(d.title)}</a>${docFormats([
      ...(d.assets ? [`<a href="${esc(d.assets)}">structured assets</a>`] : []),
      ...(d.downloads ? [`<a href="${esc(d.downloads.docx)}" download>Word</a>`, `<a href="${esc(d.downloads.pdf)}" download>PDF</a> ${pdfViewLink(d.downloads.pdf)}`] : []),
      // Each translation, named in its own language (document-locales.ts).
      ...(d.translations ?? []).map((t) => `<a href="${esc(t.page)}" hreflang="${esc(t.locale)}" lang="${esc(t.locale)}">${esc(nativeName(t.locale))}</a>`),
    ])}${partsHtml(d, nesting.parts.get(d.slug) ?? [], row)}</li>`;
  const list = nesting.top.map(row).join("\n");
  const outline: Outline = { $schema: OUTLINE_SCHEMA, documents: [] };
  for (const d of docs) {
    const o = await documentOutline(d.path, folioDir(repoRoot), d.slug);
    const lz = lazyOf.get(d.slug);
    outline.documents.push(lz ? { ...o, lazy: lz } : o);
  }
  writeFileSync(join(outDir, "outline.json"), JSON.stringify(outline) + "\n");
  result.errors.push(...writeNodeIris(repoRoot, outDir, [...iriNodes, ...libraryNodes(repoRoot)]));
  // The values the text refers to, as KG nodes, beside the outline: what the
  // ✍ suggest editor shows a variable's current value from (gen-values-jsonld).
  writeValuesJsonLd(repoRoot, outDir);
  const review = join(outDir, ...REVIEW_PAGE_DIR.split("/"));
  mkdirSync(review, { recursive: true });
  writeFileSync(join(review, "index.html"), reviewPageHtml());
  // The documents are listed above, by title; a second "The document" link to the same page only confuses.
  const pages = new Set(result.documents.map((d) => dirname(d.page) + "/"));
  const also = landingLinks(readDeclaration(repoRoot), (p) => existsSync(join(repoRoot, p))).filter((l) => !pages.has(l.href.replace(/\/?$/, "/")));
  const preamble = await landingPreamble(repoRoot);
  // One model, two renderers (standard-pages.ts, issue #940): this landing,
  // and README.md, which `standard-pages.ts --write` generates from the same
  // INDEX.md, documents and links.
  const repoCfg = defaultBlockActions(repoRoot, opts.actions === false ? {} : (opts.actions ?? {}));
  const model = landingModel(repoRoot, { documents: nesting.top.map((d) => ({ title: d.title, page: d.page, ...((nesting.parts.get(d.slug) ?? []).length ? { parts: nesting.parts.get(d.slug)!.map((c) => ({ title: c.title, page: c.page })) } : {}) })), also, ...(repoCfg.repo ? { repo: repoCfg.repo } : {}) });
  const landing = landingHtml(model, { preambleHtml: preamble, docList: list, reviewHref: `${REVIEW_PAGE_DIR}/index.html`, docListStyle: DOC_LIST_STYLE, cfg: repoCfg });
  if (opts.landingLayout) writeFileSync(join(outDir, "index.md"), landingPage(opts.landingLayout, "Documents", landing));
  else writeFileSync(join(outDir, "index.html"), page("Documents", landing));
  // Each standard repository file present (CONTRIBUTING, LICENSE, …) as a page
  // of its own, with the usual edit / source / feedback links to the file.
  for (const f of model.standard) {
    const dir = join(outDir, ...f.href.split("/").filter(Boolean));
    mkdirSync(dir, { recursive: true });
    const body = await standardPageBody(repoRoot, f, model.standard, repoCfg);
    if (opts.landingLayout) writeFileSync(join(dir, "index.md"), standardJekyllPage(opts.landingLayout, f.title, body, wrapRaw));
    else writeFileSync(join(dir, "index.html"), page(f.title, body));
  }
  return result;
}

/**
 * The landing's PREAMBLE: the repository root's `INDEX.md`, rendered, when one
 * exists. It is the folio owner's own text, placed above the document list, so
 * the owner decides what the front page says and links — the work plan's or
 * QA's branch, a reading guide, anything — without a platform change (owner,
 * qou, 2026-11-30: "in root on repo, if there is an INDEX.md then put that as
 * preamble under user control"). No INDEX.md, no preamble: the landing is
 * unchanged. Rendered with the same remark + GFM stack as the documents, raw
 * HTML allowed, since the file is the owner's.
 */
export async function landingPreamble(repoRoot: string): Promise<string> {
  const file = join(repoRoot, "INDEX.md");
  if (!existsSync(file)) return "";
  const html = String(await remark().use(remarkGfm).use(remarkHtml, { sanitize: false }).process(readFileSync(file, "utf-8")));
  return html.trim() ? `<div class="fa-landing-preamble">\n${html.trim()}\n</div>\n` : "";
}

/**
 * The landing as a JEKYLL page, for a folio site whose source Jekyll builds
 * (`build-instance-site.ts`): front matter naming `layout`, so the page wears
 * the site's full chrome — top bar, search, sidebar with its Folders — rather
 * than standing alone with the injected rail (owner, 2026-10-14: "what
 * happened to rest of chrome? isnt there a default layout?").
 *
 * Use it or a `--home` page, not both: each is the site's `index.md`. The
 * body is held `raw`: it is generated HTML, and a `{{` in a document title is
 * text, not Liquid.
 */
export function landingPage(layout: string, title: string, body: string): string {
  layoutName(layout, "landing");
  return [`---`, `layout: ${layout}`, `title: ${JSON.stringify(title)}`, `nav_order: 1`, `---`, ``, ...wrapRaw(body), ``].join("\n");
}

/**
 * The other pages this folio's site publishes, for its landing page: every
 * visualisation the layer DECLARES (`coverage.visualiser`) whose page
 * resolves — on disk, or built at publish by a declared `writer` whose scripts
 * exist (`visualisationResolves`, the one rule tiles and coverage also use).
 *
 * Until this, a folio's landing listed its documents and nothing else, so a
 * graph the build also renders — smart-ra's ArchiMate models at `/archimate/`
 * (2026-10-09, owner: "how is archimate visualizer integrated into smart-ra
 * landing page") — was reachable only by typing its address. The navbar's
 * tiles do not help a folio: on a foreign site they come from the PLATFORM's
 * `harness.json`, where a folio's layer is not listed.
 *
 * A `ref` is repository-relative, and a folio's site is built from its root,
 * so the ref IS the site path; `index.html` becomes its directory, the form
 * every other link here uses. A staging-only page is left off, since this
 * landing is also main's; so is any ref that is absolute or climbs out.
 */
export function landingLinks(decl: CatHarnessDeclaration | undefined, exists: (repoRelative: string) => boolean): { title: string; href: string }[] {
  const out: { title: string; href: string }[] = [];
  for (const d of decl?.directories ?? []) {
    for (const v of visualisationsOf(d.coverage, d.id)) {
      if (v.publish !== undefined || v.ref.startsWith("/") || v.ref.split("/").includes("..")) continue;
      if (!visualisationResolves(v, exists)) continue;
      out.push({ title: v.title, href: v.ref.replace(/(^|\/)index\.(html|md)$/, "$1").replace(/\.md$/, ".html") || "./" });
    }
  }
  return out;
}

/**
 * What this builder READS (bean `ehh6`): the folio directory, repo-relative.
 * Its config and declaration sit at the repository root, which the document
 * predictor already counts as read. `args` are the ones the build command passes.
 */
export function siteReads(repoRoot: string, args: string[] = []): string[] {
  const i = args.indexOf("--repo");
  const repo = i >= 0 && args[i + 1] ? resolve(repoRoot, args[i + 1]!) : repoRoot;
  return [relative(repoRoot, folioDir(repo)).split("\\").join("/")];
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const opt = (n: string) => {
    const i = args.indexOf(`--${n}`);
    return i >= 0 ? args[i + 1] : undefined;
  };
  if (args.includes("--help")) {
    console.log(
      "usage: bun run folio-assistant-core/scripts/build-document-site.ts [--repo <folio repo root>] [--out _site] [--math | --no-math]\n" +
        "         [--github <owner/repo>] [--edit-branch main] [--issue-template block-feedback.yml] [--site-url <url>] [--no-block-actions]\n" +
        "         [--lazy auto|always|never]   (auto: a document of " + LAZY_THRESHOLD + "+ blocks loads its text as data)\n" +
        "         [--lazy-chapters]   (a lazy page loads one chapter at a time)\n" +
        "         [--landing-layout <name>]   (write the landing as a Jekyll page in that layout, e.g. default)\n" +
        "         [--document-layout <name>]  (write each document's page as a Jekyll page in that layout, e.g. default)\n" +
        "         [--bibliography-url <url>]  (link each \\cite key to its entry on this published bibliography page)\n" +
        "         [--index <label>=<href>]    (repeatable: a back-matter index, e.g. Glossary=#sec:glossary or Bibliography=../bib/, listed after the figures and tables in the Contents card and the rail)\n" +
        "         [--link-terms]              (link each Capitalized glossary term in prose to its glossary entry)\n" +
        "         [--downloads]               (link the current Word and PDF, written by document-export.ts release into <out>/en/<slug>/export, under each title)\n" +
        "         [--lean-docs-index <path|url> | --no-lean]  (the ∀ icon's rendered-docs links: doc-gen4's declaration-data.bmp, a KG directory, or a staged site tree holding <route>/data/index.json per declared lean route; default the built, else published, site's)",
    );
    process.exit(0);
  }
  const repo = resolve(opt("repo") ?? process.cwd());
  const out = resolve(repo, opt("out") ?? "_site");
  const math = args.includes("--math") ? true : args.includes("--no-math") ? false : undefined;
  const actions = args.includes("--no-block-actions")
    ? false
    : {
        ...(opt("github") ? { repo: opt("github") } : {}),
        ...(opt("edit-branch") ? { branch: opt("edit-branch") } : {}),
        ...(opt("issue-template") ? { template: opt("issue-template") } : {}),
        ...(opt("site-url") ? { siteUrl: opt("site-url") } : {}),
      };
  const lazyOpt = opt("lazy");
  if (lazyOpt && !["auto", "always", "never"].includes(lazyOpt)) {
    console.error(`✗ --lazy must be auto, always or never, not ${lazyOpt}`);
    process.exit(2);
  }
  const landingLayout = opt("landing-layout");
  const documentLayout = opt("document-layout");
  const bibliographyUrl = opt("bibliography-url");
  const indices: DocumentIndexLink[] = [];
  for (const [i, a] of args.entries()) {
    if (a !== "--index") continue;
    const x = parseDocumentIndex(args[i + 1] ?? "");
    if (!x) {
      console.error(`✗ --index takes <label>=<href>, an anchor or a relative or http(s) address, not ${JSON.stringify(args[i + 1] ?? "")}`);
      process.exit(2);
    }
    indices.push(x);
  }
  const r = await buildDocumentSite(repo, out, {
    math,
    actions,
    ...(lazyOpt ? { lazy: lazyOpt as "auto" | "always" | "never" } : {}),
    ...(args.includes("--lazy-chapters") ? { lazyChapters: true } : {}),
    ...(landingLayout ? { landingLayout } : {}),
    ...(documentLayout ? { documentLayout } : {}),
    ...(bibliographyUrl ? { bibliographyUrl } : {}),
    ...(indices.length ? { indices } : {}),
    ...(args.includes("--link-terms") ? { linkTerms: true } : {}),
    ...(args.includes("--downloads") ? { downloads: true } : {}),
    ...(args.includes("--no-lean") ? { lean: false as const } : opt("lean-docs-index") ? { lean: { index: opt("lean-docs-index")! } } : {}),
  });
  for (const d of r.documents) console.error(`  ${d.page}  ${d.blocks} block(s)`);
  for (const w of r.warnings) console.error(`⚠ ${w}`);
  if (r.errors.length > 0) {
    for (const e of r.errors) console.error(`✗ ${e}`);
    process.exit(1);
  }
  console.error(`✓ ${r.documents.length} document(s) → ${relative(repo, out) || "."}`);
}

/**
 * The Lean links every block of one document shares (block-lean.ts): the
 * checkout's origin and commit for the source link, and, when the folio
 * declares a `lean` directory, each declaration's page in the rendered docs
 * under that directory's route, relative to the document's page. With one
 * `lean` directory per package (sub-KGs), the one belonging to the document's
 * own paper (`paperDir`, {@link leanDocs}). The index is read once per build:
 * a page for a declaration the index does not list is not linked.
 *
 * `lean.index` is doc-gen4's index or a KG's directory, or a STAGED SITE TREE
 * holding `<route>/data/index.json` for each route: a build that writes the
 * Lean render after the document pages (it is derived from a branch-kept
 * store) stages it there first, so the links are made from the same render.
 */
export async function leanLinks(
  repoRoot: string,
  outDir: string,
  slug: string,
  opts: { actions?: Partial<BlockActionsConfig> | false; lean?: false | { index?: string } },
  paperDir?: string,
): Promise<LeanLinkContext> {
  const ctx: LeanLinkContext = leanSourceContext(repoRoot);
  const declared = leanDocs(repoRoot, paperDir);
  if (!declared) return ctx;
  const repo = (opts.actions && opts.actions.repo) || process.env.GITHUB_REPOSITORY || (ctx.repoUrl ? ownerRepo(ctx.repoUrl) : undefined);
  const siteUrl = (opts.actions && opts.actions.siteUrl) || pagesUrlOf(repo);
  const given = opts.lean && opts.lean.index ? opts.lean.index : undefined;
  const stagedAt = (route: string) => (given !== undefined && !/^https?:\/\//.test(given) && existsSync(join(given, ...route.split("/"), "data", "index.json")) ? join(given, ...route.split("/")) : undefined);
  /** A declared render's index; `given` stands for the paper's own render only, unless it is a staged tree holding every route. */
  const indexOf = async ({ route, mount }: { route: string; mount?: string }, own: boolean) => {
    const source = stagedAt(route) ?? (own ? given : undefined);
    const key = `${route}|${source ?? ""}|${siteUrl ?? ""}`;
    if (!docsIndexCache.has(key)) docsIndexCache.set(key, readDocsIndex({ route, ...(mount ? { mount } : {}), ...(source ? { source } : {}), site: outDir, ...(siteUrl ? { siteUrl } : {}) }));
    return docsIndexCache.get(key)!;
  };
  const index = await indexOf(declared, true);
  // A block may formalise a declaration of ANOTHER of the folio's Lake
  // packages (a Fred2005 block citing UGB.GrobnerShirshov.NormalFormBasis):
  // its own paper's render does not list it, so it links into the first other
  // declared render that does. Not when the caller pinned a single index
  // (`given`, not a staged tree), which speaks for the own render alone.
  const pinned = given !== undefined && stagedAt(declared.route) === undefined;
  const others = pinned ? [] : leanDocsAll(repoRoot).filter((e) => e.route !== declared.route);
  const otherIndexes = await Promise.all(others.map(async (e) => ({ route: e.route, index: await indexOf(e, false) })));
  if (index === undefined && !otherIndexes.some((o) => o.index !== undefined)) return ctx;
  const pageDir = documentPageDir(slug);
  const docs = (name: string): string | undefined => {
    const wanted = new Set([name]);
    const at = docsFromIndex(index, declared.route, wanted).get(name) ?? otherIndexes.map((o) => docsFromIndex(o.index, o.route, wanted).get(name)).find((x) => x !== undefined);
    return at === undefined ? undefined : linkFromPage(pageDir, at);
  };
  // The rendered declaration's KG node, for the ∀ panel to load (lean-kg-pages).
  const node = (name: string) => {
    const at = nodeFromIndex(index, declared.route, name) ?? otherIndexes.map((o) => nodeFromIndex(o.index, o.route, name)).find((x) => x !== undefined);
    if (at === undefined) return undefined;
    return { node: linkFromPage(pageDir, at.node), ...(at.module ? { module: linkFromPage(pageDir, at.module) } : {}), render: linkFromPage(pageDir, at.render), ...(at.css ? { css: linkFromPage(pageDir, at.css) } : {}) };
  };
  return { ...ctx, docs, node };
}

/** A document's title with its status, "Title - Working Draft", or the title alone. */
export function withStatus(title: string, status?: string): string {
  return status ? `${title} - ${status}` : title;
}
