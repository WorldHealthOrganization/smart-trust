/**
 * build-document-site (bean fyu2) over a folio `init-folio` actually
 * scaffolds, with the platform linked the way a folio links it. Not a
 * hand-made fixture: the point is that the command a new folio's staging
 * workflow runs works on what that folio starts as.
 */
import { afterEach, describe, expect, test } from "bun:test";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { partLabel } from "./document-locales.ts";
import { LAZY_OPEN, afterTitle, partNumber, partPageBody, partPageDir, type PartStart, chapterAnchors, headingIds, pageContents, romanNumeral, withParts, frontMatter, documentVersion, titleWithContents, themedDocumentPage, page, mathHead, linkChapterMentions, texProse, buildDocumentSite, contentsList, downloadLinks, pdfViewLink, documentSourceUrl, citationsToHtml, documentManifests, katexMacros, renderDocumentHtml, splitBlocks, splitChapters, blockIriIndex, lazyLoader, sourceUrlOf, outlineTitle, type Outline } from "./build-document-site.js";
import { readPositions } from "../schemas/changeset.js";
import { initFolio } from "@litlfred/cat-harness-tools/scripts/init-folio.js";
import { checkSiteIris } from "@litlfred/cat-harness-tools/scripts/check-site-iris.ts";
import { FOLIO_BASE } from "@litlfred/cat-harness-tools/schemas/kg/jsonld.js";

const REPO_ROOT = resolve(import.meta.dir, "../..");

let roots: string[] = [];
afterEach(() => {
  for (const r of roots) rmSync(r, { recursive: true, force: true });
  roots = [];
});

function scaffold(): string {
  const d = mkdtempSync(join(tmpdir(), "docsite-"));
  roots.push(d);
  initFolio({ targetDir: d, slug: "handbook", title: "Handbook", authors: ["A"], contentType: "document", skipVcs: true, link: "submodule" } as Parameters<typeof initFolio>[0]);
  symlinkSync(REPO_ROOT, join(d, "folio-assistant"));
  return d;
}

describe("build-document-site", () => {
  test("scaffoldedFolioBuilds", async () => {
    const d = scaffold();
    const out = join(d, "_site");
    const r = await buildDocumentSite(d, out);
    expect(r.errors).toEqual([]);
    expect(r.documents.map((x) => x.slug)).toEqual(["handbook"]);
    expect(existsSync(join(out, "index.html"))).toBe(true);
    const html = readFileSync(join(out, "en", "handbook", "index.html"), "utf-8");
    // The anchors the review page and the ChangeSet link to, by label.
    expect(html).toContain('<a id="prose:overview"></a>');
    expect(html).toContain('<a id="chap:introduction"></a>');
    const landing = readFileSync(join(out, "index.html"), "utf-8");
    expect(landing).toContain('href="en/handbook/index.html"');
    // A full build links the feature builds; only a preview links its review page.
    expect(landing).not.toContain('href="en/review/index.html"');
    expect(landing).toContain('href="branches/"');
    // Listed by its title, not its folder name or a block count.
    expect(r.documents.map((x) => x.title)).toEqual(["Handbook"]);
    expect(landing).toContain('<a href="en/handbook/index.html">Handbook</a>');
    expect(landing).not.toContain("blocks)");
  });

  test("statusInTitle", async () => {
    const d = scaffold();
    const manifest = join(d, "folio", "handbook", "handbook.ts");
    writeFileSync(manifest, readFileSync(manifest, "utf-8").replace('title: "Handbook",', 'title: "Handbook",\n  meta: { status: "Working Draft" },'));
    const out = join(d, "_site");
    const r = await buildDocumentSite(d, out);
    expect(r.errors).toEqual([]);
    expect(r.documents.map((x) => x.title)).toEqual(["Handbook - Working Draft"]);
    const html = readFileSync(join(out, "en", "handbook", "index.html"), "utf-8");
    expect(html).toMatch(/<h1[^>]*>\s*Handbook - Working Draft\s*<\/h1>/);
    expect(html).toContain("<title>Handbook - Working Draft");
  });

  test("downloadLinks", async () => {
    const d = scaffold();
    const out = join(d, "_site");
    const r = await buildDocumentSite(d, out, { downloads: true });
    expect(r.errors).toEqual([]);
    const html = readFileSync(join(out, "en", "handbook", "index.html"), "utf-8");
    // Under the title, relative to the page, by the export's stable names.
    expect(html).toMatch(/<\/h1>\s*<p class="fa-downloads">/);
    expect(html).toContain('href="export/handbook-public-comment-latest.docx" download');
    expect(html).toContain('href="export/handbook-public-comment-latest.pdf" download');
    expect(html).toContain('href="export/">all formats</a>');
    expect(r.documents[0]!.downloads).toEqual({
      docx: "en/handbook/export/handbook-public-comment-latest.docx",
      pdf: "en/handbook/export/handbook-public-comment-latest.pdf",
    });
    const landing = readFileSync(join(out, "index.html"), "utf-8");
    expect(landing).toContain('href="en/handbook/export/handbook-public-comment-latest.docx" download');
    expect(landing).toContain('href="en/handbook/export/handbook-public-comment-latest.pdf" download');
  });

  test("noDownloadLinksByDefault", async () => {
    const d = scaffold();
    const out = join(d, "_site");
    const r = await buildDocumentSite(d, out);
    expect(r.errors).toEqual([]);
    // The element, not the class name: the page's stylesheet carries a
    // `.fa-downloads` rule whether or not the line is emitted.
    expect(readFileSync(join(out, "en", "handbook", "index.html"), "utf-8")).not.toMatch(/class="fa-downloads"/);
    expect(readFileSync(join(out, "index.html"), "utf-8")).not.toContain("public-comment-latest");
    expect(r.documents[0]!.downloads).toBeUndefined();
  });

  // Owner, 2026-12-13: "add Source with link to GitHub repo", "deep link to
  // paper in the folio", "make for all papers": each document's line ends
  // with a Source link to its own folder, not the repository root.
  test("downloadLinksSource", async () => {
    expect(downloadLinks("handbook", "en/handbook")).not.toContain(">Source<");
    expect(downloadLinks("handbook", "en/handbook", "https://github.com/o/r/tree/main/folio/handbook")).toContain(
      'href="export/">all formats</a> · <a href="https://github.com/o/r/tree/main/folio/handbook">Source</a></p>',
    );
    expect(documentSourceUrl("/repo", "/repo/folio/my paper", { repo: "o/r" })).toBe("https://github.com/o/r/tree/main/folio/my%20paper");
    expect(documentSourceUrl("/repo", "/repo", { repo: "o/r", branch: "dev" })).toBe("https://github.com/o/r/tree/dev");
    expect(documentSourceUrl("/repo", "/elsewhere/x", { repo: "o/r" })).toBeUndefined();
    const d = scaffold();
    const out = join(d, "_site");
    const r = await buildDocumentSite(d, out, { downloads: true, actions: { repo: "o/r" } });
    expect(r.errors).toEqual([]);
    const html = readFileSync(join(out, "en", "handbook", "index.html"), "utf-8");
    expect(html).toMatch(/all formats<\/a> · <a href="https:\/\/github\.com\/o\/r\/tree\/main\/[^"]+">Source<\/a>/);
  });

  // Owner, 2026-12-15: "[eye] next to PDF links ... on landing page that
  // opens the PDF to view not download". The eye is the same PDF without
  // `download`, in a new tab, named for a screen reader, on both lines.
  test("pdfViewEye", async () => {
    const eye = pdfViewLink("export/a b.pdf");
    expect(eye).toContain('href="export/a b.pdf"');
    expect(eye).not.toContain(" download");
    expect(eye).toContain('target="_blank" rel="noopener"');
    expect(eye).toMatch(/aria-label="View the PDF in your browser[^"]*"/);
    expect(eye).toContain('stroke="currentColor"');
    expect(downloadLinks("handbook", "en/handbook")).toContain(
      `download type="application/pdf">PDF</a> ${pdfViewLink("export/handbook-public-comment-latest.pdf")} · `,
    );
    const d = scaffold();
    const out = join(d, "_site");
    const r = await buildDocumentSite(d, out, { downloads: true });
    expect(r.errors).toEqual([]);
    const landing = readFileSync(join(out, "index.html"), "utf-8");
    expect(landing).toContain(`download>PDF</a> ${pdfViewLink("en/handbook/export/handbook-public-comment-latest.pdf")}`);
  });

  test("downloadLinksFromAnyPage", () => {
    expect(downloadLinks("handbook", "en/handbook/assets")).toContain('href="../export/handbook-public-comment-latest.pdf"');
    expect(afterTitle("<h1>T</h1><p>x</p>", "<p>L</p>")).toBe("<h1>T</h1>\n<p>L</p><p>x</p>");
    expect(afterTitle("<p>x</p>", "<p>L</p>")).toBe("<p>L</p><p>x</p>");
  });

  // Owner, 2026-11-29: "i expted link to PDF at top to download". The PDF is
  // the first link of the line, and the line goes straight under the title,
  // ahead of the authors and abstract (the build passes `downloads + front`).
  test("pdfLinkFirst", () => {
    const line = downloadLinks("handbook", "en/handbook");
    expect(line.indexOf(".pdf")).toBeGreaterThan(0);
    expect(line.indexOf(".pdf")).toBeLessThan(line.indexOf(".docx"));
  });

  test("kgNodesPublished", async () => {
    const d = scaffold();
    const out = join(d, "_site");
    const r = await buildDocumentSite(d, out);
    expect(r.errors).toEqual([]);
    const node = JSON.parse(readFileSync(join(out, "handbook", "kg", "introduction", "overview.jsonld"), "utf-8")) as { label: string };
    expect(node.label).toBe("prose:overview");
    const graph = JSON.parse(readFileSync(join(out, "handbook", "graph.jsonld"), "utf-8")) as { "@graph": Array<{ label: string }> };
    expect(graph["@graph"].map((n) => n.label)).toEqual(["prose:overview"]);
  });

  // Every IRI a published copy of a node mints is served by the site, judged
  // by the check the site publish runs (IRI fix 1A, f): the `kg/` copy, the
  // document's `graph.jsonld` and the node at its IRI. On smart-ra the first
  // two minted 933 IRIs each that nothing served (2026-11-19).
  test("everyMintedNodeIriIsServed", async () => {
    const d = scaffold();
    // A scaffold outside this checkout is no layer the write boundary rebases,
    // so its nodes keep the base they were generated with; the site is
    // declared at that base, so every IRI they mint is this site's to serve.
    const decl = join(d, "handbook.json");
    writeFileSync(decl, JSON.stringify({ ...JSON.parse(readFileSync(decl, "utf-8")), iriBase: FOLIO_BASE, version: "0.1.0" }, null, 2));
    const out = join(d, "_site");
    const r = await buildDocumentSite(d, out);
    expect(r.errors).toEqual([]);
    const iri = `${FOLIO_BASE}papers/handbook/blocks/prose-overview`;
    const graph = JSON.parse(readFileSync(join(out, "handbook", "graph.jsonld"), "utf-8")) as { "@graph": Array<{ "@id": string }> };
    expect(graph["@graph"].map((n) => n["@id"])).toEqual([iri]);
    expect(readFileSync(join(out, "papers", "handbook", "blocks", "prose-overview", "index.html"), "utf-8")).toContain(`<code>${iri}</code>`);
    const report = checkSiteIris(out, FOLIO_BASE, 0);
    expect(report.findings.filter((f) => f.kind !== "unserved-context")).toEqual([]);
    // The kg/ copy, graph.jsonld and the node at its IRI: three documents, each minting it.
    expect(report.documents).toBeGreaterThanOrEqual(3);
  });

  test("editRuntimeAndValues", async () => {
    const d = scaffold();
    const out = join(d, "_site");
    const r = await buildDocumentSite(d, out, { actions: { repo: "o/r" } });
    expect(r.errors).toEqual([]);
    const html = readFileSync(join(out, "en", "handbook", "index.html"), "utf-8");
    expect(html).toContain('id="fa-edit-cfg"');
    expect(html).toContain('"values":"../../values.jsonld"');
    expect(html).toContain("fa-suggest");
    const values = JSON.parse(readFileSync(join(out, "values.jsonld"), "utf-8")) as { "@graph": unknown[] };
    expect(values["@graph"]).toEqual([]);
  });

  test("editorCheckerBundled", async () => {
    const d = scaffold();
    // A layer beside the folio declaring a ✍ suggest profile for documents (bean 4dx7).
    const prof = join(d, "prof");
    mkdirSync(join(prof, "editor-checkers"), { recursive: true });
    writeFileSync(join(prof, "prof.json"), JSON.stringify({ name: "prof", directories: [{ id: "prof-editor-checkers", path: "editor-checkers/", graphTypologies: ["editor-checkers"] }] }));
    writeFileSync(join(prof, "check.ts"), "export function checkIt(before: string, after: string) { return []; }\n");
    writeFileSync(join(prof, "editor-checkers", "doc.json"), JSON.stringify({ $schema: "folio-editor-checker/v1", id: "doc-check", contentType: "document", check: "check.ts#checkIt" }));
    const out = join(d, "_site");
    const r = await buildDocumentSite(d, out, { actions: { repo: "o/r" } });
    expect(r.errors).toEqual([]);
    expect(existsSync(join(out, "assets", "suggest", "doc-check.js"))).toBe(true);
    const html = readFileSync(join(out, "en", "handbook", "index.html"), "utf-8");
    expect(html).toContain('"graph":"../../handbook/graph.jsonld"');
    expect(html).toContain('"profiles":[{"id":"doc-check","module":"../../assets/suggest/doc-check.js"}]');
  });

  test("missingOrStaleKgNodeFails", async () => {
    const d = scaffold();
    const nodePath = join(d, "folio", "handbook", "introduction", "overview.jsonld");
    const committed = readFileSync(nodePath, "utf-8");
    rmSync(nodePath);
    const missing = await buildDocumentSite(d, join(d, "_site"));
    expect(missing.errors).toEqual(["handbook: introduction/overview.jsonld: no KG node (run gen-block-jsonld.ts)"]);

    writeFileSync(nodePath, committed.replace('"Overview"', '"An older title"'));
    const stale = await buildDocumentSite(d, join(d, "_site2"));
    expect(stale.errors).toEqual(["handbook: introduction/overview.jsonld: KG node is stale (run gen-block-jsonld.ts)"]);
  });

  test("pagesUnderLocale", async () => {
    const d = scaffold();
    const out = join(d, "_site");
    const r = await buildDocumentSite(d, out, { lazy: "always" });
    expect(r.documents.map((x) => x.page)).toEqual(["en/handbook/index.html"]);
    for (const page of ["en/handbook/index.html", "en/handbook/index.hydrated.html", "en/review/index.html", "index.html"]) expect(existsSync(join(out, page))).toBe(true);
    // The old addresses hold no page: nothing at them forwards, and nothing is left behind.
    for (const gone of ["handbook/index.html", "handbook/index.hydrated.html", "review/index.html"]) expect(existsSync(join(out, gone))).toBe(false);
    // Data stays where it was.
    expect(existsSync(join(out, "handbook", "blocks", "000.json"))).toBe(true);
    expect(existsSync(join(out, "outline.json"))).toBe(true);
    const outline = JSON.parse(readFileSync(join(out, "outline.json"), "utf-8")) as Outline;
    expect(outline.documents[0]!.page).toBe("en/handbook/index.html");
    // The shell fetches its chunks from where they are, relative to itself.
    const shell = readFileSync(join(out, "en", "handbook", "index.html"), "utf-8");
    expect(shell).toContain('get("../../handbook/blocks/" + String(n)');
    // A page from another build than its data asks for its own copy again,
    // once, rather than leaving blocks empty (2026-11-29); the data is
    // revalidated on every fetch, and a failed fetch is tried twice.
    expect(shell).toContain('fetch(url, { cache: "no-cache" })');
    expect(shell).toContain('if (n === undefined) { stale(); return Promise.resolve(); }');
    expect(shell).toContain('q.set("fa-fresh", String(Date.now()))');
    // While a link's target is pinned, the browser's own anchoring stands down.
    expect(shell).toContain('document.documentElement.style.overflowAnchor = "none"');
  });

  test("markdownTableRenders", async () => {
    const d = scaffold();
    appendFileSync(join(d, "folio", "handbook", "introduction", "overview.md"), "\n\n| Role | who |\n|---|---|\n| Bootstrapping Agent | you |\n");
    const out = join(d, "_site");
    await buildDocumentSite(d, out);
    const html = readFileSync(join(out, "en", "handbook", "index.html"), "utf-8");
    expect(html).toContain("<table>");
    expect(html).toContain("<td>Bootstrapping Agent</td>");
    expect(html).not.toContain("| Bootstrapping Agent |");
  });

  test("outlineInManifestOrder", async () => {
    const d = scaffold();
    const out = join(d, "_site");
    await buildDocumentSite(d, out);
    const outline = JSON.parse(readFileSync(join(out, "outline.json"), "utf-8")) as Outline;
    expect(outline.$schema).toBe("folio-outline/v1");
    const sections = outline.documents.flatMap((doc) => doc.chapters.flatMap((c) => c.sections));
    expect(sections.map((s) => s.blocks)).toEqual([["prose:overview"]]);
    // The join the review page relies on: every section the ChangeSet can name is in the outline.
    const csKeys = new Set([...readPositions(join(d, "folio")).values()].map((p) => p.section));
    expect(new Set(sections.map((s) => s.key))).toEqual(csKeys);
  });

  test("noDocumentIsError", async () => {
    const d = mkdtempSync(join(tmpdir(), "docsite-empty-"));
    roots.push(d);
    expect(documentManifests(d)).toEqual([]);
    const r = await buildDocumentSite(d, join(d, "_site"));
    expect(r.errors[0]).toContain("no document manifest");
    expect(existsSync(join(d, "_site", "index.html"))).toBe(false);
  });
});

describe("the harness rail lands in the page, not in its stylesheet (owner, 2026-10-05)", () => {
  test("bodyAndMainAfterStyle", async () => {
    // The rail injector finds a page's first body and main tags BY TEXT. A
    // CSS comment that named them put the whole navigation inside <style>,
    // and the published page lost both its rail and its gutters.
    const d = scaffold();
    const out = join(d, "_site");
    await buildDocumentSite(d, out);
    for (const f of [join(out, "index.html"), join(out, "en", "handbook", "index.html"), join(out, "en", "review", "index.html")]) {
      const html = readFileSync(f, "utf-8");
      const styleEnd = html.indexOf("</style>");
      expect({ f, body: html.indexOf("<body") > styleEnd, main: html.indexOf("<main") > styleEnd }).toEqual({ f, body: true, main: true });
    }
  });
});

describe("paper content: math, glossary directives and citations (owner, 2026-10-05)", () => {
  test("mathClaimedBeforeEmphasis", async () => {
    const html = await renderDocumentHtml("Let $a_i * b_j$ hold, and\n\n$$\\sum_i x_i$$\n", { math: true });
    expect(html).toContain('class="language-math math-inline">a_i * b_j</code>');
    expect(html).toContain("math-display");
    expect(html).not.toContain("<em>");
  });

  test("mathOffDollarsStayProse", async () => {
    const html = await renderDocumentHtml("It cost $5 million and $3 more.", { math: false });
    expect(html).not.toContain("math-inline");
    expect(html).toContain("$5 million and $3 more.");
  });

  test("deftermAndRefterm", async () => {
    const html = await renderDocumentHtml("A :defterm[braid]{#braid-group} is here; see :refterm[braids]{#braid-group}.", { math: false });
    expect(html).toContain('<dfn class="defterm" id="term-braid-group">braid</dfn>');
    expect(html).toContain('<a class="refterm" href="#term-braid-group">braids</a>');
  });

  test("otherDirectiveKeptAsText", async () => {
    const html = await renderDocumentHtml("Ratio note:alpha stays.", { math: false });
    expect(html).toContain("note:alpha stays.");
  });

  test("citeOutsideFences", () => {
    const md = "As in \\cite{a, b}.\n```tex\n\\cite{c}\n```\n";
    const out = citationsToHtml(md);
    expect(out).toContain('<span class="cite" data-keys="a b">[a, b]</span>');
    expect(out).toContain("\\cite{c}");
  });

  test("citedKeysShowAuthorYear", () => {
    // owner, 2026-11-29: "[sniady2006asymptotics]" on the page reads as a broken citation.
    const labels = new Map([["sniady2006asymptotics", "Śniady 2005"], ["jw", "Jones and Wenzl 1987"]]);
    const reports: string[] = [];
    const out = citationsToHtml("By \\cite[Prop.~3.4]{sniady2006asymptotics} and \\cite{jw, nokey}.", { labels, report: (m) => reports.push(m) });
    expect(out).toContain('<span class="cite" data-keys="sniady2006asymptotics">[Śniady 2005, Prop. 3.4]</span>');
    expect(out).toContain('<span class="cite cite-unresolved" data-keys="jw nokey">[Jones and Wenzl 1987; nokey]</span>');
    expect(reports).toEqual(["citation key `nokey` is not in any declared bibliography"]);
  });

  test("citedKeysLinkBibliography", () => {
    const url = "https://litlfred.github.io/folio-assistant/folio-assistant-core/bibliography/references/";
    const out = citationsToHtml("As in \\cite[p.~3]{garoufalidis2004, a:b}.", { bibliographyUrl: url });
    expect(out).toContain('data-keys="garoufalidis2004 a:b"');
    expect(out).toContain(`<a href="${url}garoufalidis2004/">garoufalidis2004</a>`);
    // The entry's own page, a slash address (referenceSegment): `a:b` → `a-b/`, no `#`.
    expect(out).toContain(`<a href="${url}a-b/">a:b</a>`);
    expect(out).not.toContain("#ref-");
    expect(out).toContain("</a>, p. 3]</span>");
  });

  test("citationsUnlinkedWithoutBibliography", () => {
    expect(citationsToHtml("\\cite{x}")).toBe('<span class="cite" data-keys="x">[x]</span>');
  });

  test("renderPassesBibliography", async () => {
    const html = await renderDocumentHtml("See \\cite{x}.", { math: false, bibliographyUrl: "/bib/" });
    expect(html).toContain('<a href="/bib/x/">x</a>');
  });

  test("abstractLinksChapters", async () => {
    const whole = '<p><a id="chap:authors-note"></a></p>\n<h2 id="h-chap:authors-note">Authors&#x27; Note</h2>\n<p><a id="chap:intro"></a></p>\n<h2>Intro</h2>';
    const chapters = chapterAnchors(whole);
    expect(chapters).toEqual([{ id: "chap:authors-note", title: "Authors' Note" }, { id: "chap:intro", title: "Intro" }]);
    const html = linkChapterMentions("<p>See the Authors&#x27; Note, the Authors' Note again, and <code>Intro</code>; Intro.</p>", chapters);
    expect(html).toBe('<p>See the <a class="fa-xref" href="#chap:authors-note">Authors&#x27; Note</a>, the Authors\' Note again, and <code>Intro</code>; <a class="fa-xref" href="#chap:intro">Intro</a>.</p>');
    const f = await frontMatter({ authors: [], abstract: "See the Authors' Note." }, (md) => renderDocumentHtml(md, { math: true }), chapters);
    expect(f).toContain('href="#chap:authors-note"');
  });

  test("partsAreTheTopLevel", () => {
    const body = [
      '<h1>Book</h1>',
      '<p><a id="chap:intro"></a></p>\n<h2>Introduction</h2>',
      '<p><a id="chap:qu"></a></p>\n<h2>Quantum Universes</h2>',
      '<p><a id="sec:qu-1"></a></p>\n<h3>Axioms</h3>',
      '<p><a id="chap:models"></a></p>\n<h2>Models</h2>',
      '<p><a id="chap:braids"></a></p>\n<h2>Braids</h2>',
    ].join("\n");
    const html = withParts(body, [{ chapter: "chap:qu", n: 1, title: "Foundations" }, { chapter: "chap:braids", n: 2, title: "Structural <Mechanics>" }]);
    // Each Part heading sits just before its first chapter's anchor.
    expect(html).toContain('<p><a id="part-1"></a></p>\n<h2 class="fa-part"><span class="fa-part-num">Vol I</span> <span class="fa-part-title">Foundations</span></h2>\n<p><a id="chap:qu">');
    expect(html).toContain('<span class="fa-part-num">Vol II</span> <span class="fa-part-title">Structural &lt;Mechanics&gt;</span></h2>\n<p><a id="chap:braids">');
    // The in-page contents: the introduction, then each Part with its chapters and their sections.
    const list = contentsList(html);
    expect(list).toContain('<li><a href="#chap:intro">Introduction</a></li><li><details class="fa-contents-sub"><summary><a href="#part-1">Vol I Foundations</a></summary><ol><li><details class="fa-contents-sub"><summary><a href="#chap:qu">Quantum Universes</a></summary><ol><li><a href="#sec:qu-1">Axioms</a></li></ol></details></li><li><a href="#chap:models">Models</a></li></ol></details></li>');
    // The rail: two levels, a Part's rows its chapters.
    const decl = JSON.parse(/>(\[[\s\S]*\])<\/script>/.exec(pageContents(html))![1]!);
    expect(decl.map((r: { label: string }) => r.label)).toEqual(["Introduction", "Vol I Foundations", "Vol II Structural <Mechanics>"]);
    expect(decl[1].items).toEqual([{ label: "Quantum Universes", href: "#chap:qu" }, { label: "Models", href: "#chap:models" }]);
    // A Part is not a chapter for the abstract's links, and gets its own heading id.
    expect(chapterAnchors(html).map((c) => c.id)).toEqual(["chap:intro", "chap:qu", "chap:models", "chap:braids"]);
    expect(headingIds(html)).toContain('<h2 id="h-part-1" class="fa-part">');
    // A Part whose chapter is not on the page is skipped, not misplaced.
    expect(withParts(body, [{ chapter: "chap:none", n: 3, title: "X" }])).toBe(body);
    expect([1, 2, 3, 4, 9, 14].map(romanNumeral)).toEqual(["I", "II", "III", "IV", "IX", "XIV"]);
    // A translation names the Part in its own language (owner, 2026-11-29).
    expect(withParts(body, [{ chapter: "chap:qu", n: 1, title: "Fondements" }], undefined, (r) => partLabel("fr", r))).toContain('<span class="fa-part-num">Vol. I</span> <span class="fa-part-title">Fondements</span>');
    expect(partLabel("ru", "2")).toBe("Том 2");
    expect(partLabel("de", "2")).toBe("Vol 2");
  });

  test("partPagesAndAnnexParts", () => {
    const body = [
      '<p><a id="chap:intro"></a></p>\n<h2>Introduction</h2>',
      '<p><a id="chap:qu"></a></p>\n<h2>Quantum Universes</h2>',
      '<p><a id="chap:atlas"></a></p>\n<h2>Atlas</h2>',
    ].join("\n");
    const parts: PartStart[] = [
      { chapter: "chap:intro", n: 0, title: "Front matter", dirs: ["intro"], href: "vol-0/index.html" },
      { chapter: "chap:qu", n: 1, title: "Foundations", dirs: ["qu"], summary: "The axioms, with $q$ generic --- no values.", href: "vol-i/index.html" },
      { chapter: "chap:atlas", n: 2, title: "Appendices", dirs: ["appendix-atlas"], annex: true, href: "part-2/index.html" },
    ];
    const html = withParts(body, parts);
    // Vol 0 and roman numbers, as the PDF numbers its Parts.
    expect(html).toContain('<span class="fa-part-num">Vol 0</span> <span class="fa-part-title">Front matter</span>');
    // The scope under the heading, its math left for KaTeX, then the Part's own page.
    expect(html).toContain('<p class="fa-part-lead">The axioms, with <code class="math-inline">q</code> generic — no values. <a class="fa-part-page" href="vol-i/index.html">');
    // The appendices are not a volume: no number.
    expect(html).toContain('<h2 class="fa-part"><span class="fa-part-title">Appendices</span></h2>');
    // The rail still reads the heading alone.
    const decl = JSON.parse(/>(\[[\s\S]*\])<\/script>/.exec(pageContents(html))![1]!);
    expect(decl.map((r: { label: string }) => r.label)).toEqual(["Vol 0 Front matter", "Vol I Foundations", "Appendices"]);
    expect(parts.map(partPageDir)).toEqual(["vol-0", "vol-i", "part-2"]);
    expect(partNumber({ n: 4 })).toBe("IV");

    const contents = {
      chapters: new Map([["intro", { dir: "intro", label: "chap:intro", title: "Introduction" }], ["qu", { dir: "qu", label: "chap:qu", title: "Quantum Universes" }]]),
      keyResults: [{ label: "thm:main", title: "Main <theorem>", kind: "theorem", dir: "qu" }],
    };
    const vol1 = partPageBody({ title: "Book" }, parts[1]!, parts, contents, (l) => (l === "thm:main" ? "../../blocks/thm-main/" : undefined));
    expect(vol1).toContain('<a href="../index.html">← Book</a>');
    expect(vol1).toContain('<h1 class="fa-part">Vol I · Foundations</h1>');
    expect(vol1).toContain('<li><a href="../index.html#chap:qu">Quantum Universes</a></li>');
    // A key result links its own page, one directory further up than from the document's page.
    expect(vol1).toContain('<li><a href="../../../blocks/thm-main/">Main &lt;theorem&gt;</a> <span class="fa-part-kind">theorem</span> <span class="fa-part-in">in Quantum Universes</span></li>');
    expect(vol1).not.toContain("Where the results are");
    // Vol 0 says where the results are: every other Part, its scope and its key results.
    const vol0 = partPageBody({ title: "Book" }, parts[0]!, parts, contents);
    expect(vol0).toContain("No key result of this part is marked yet.");
    expect(vol0).toContain('<h3><a href="../vol-i/index.html">Vol I · Foundations</a></h3>');
    expect(vol0).toContain('<a href="../index.html#thm:main">Main &lt;theorem&gt;</a>');
    expect(vol0).toContain('<h3><a href="../part-2/index.html">Appendices</a></h3>');
  });

  test("abstractTexProse", () => {
    expect(texProse("Part~I, Frobenius--Hopf --- and $a~b--c$.")).toBe("Part\u00a0I, Frobenius\u2013Hopf \u2014 and $a~b--c$.");
  });

  test("frontMatterAuthorsAbstract", async () => {
    const f = await frontMatter({ authors: ["A & B", "C"], date: "2026-03-21", abstract: "Let $q$ vary." }, (md) => renderDocumentHtml(md, { math: true }));
    expect(f).toContain('<p class="fa-authors">A &amp; B, C</p>');
    expect(f).toContain('<p class="fa-date">2026-03-21</p>');
    expect(f).toContain('<p class="fa-abstract-title">Abstract</p>');
    expect(f).toContain("math-inline");
    expect(await frontMatter({ authors: [] }, async (m) => m)).toBe("");
  });

  // Owner, 2026-12-10: an author's email as a mailto icon beside the name.
  test("frontMatterAuthorEmailIcon", async () => {
    const f = await frontMatter({ authors: ["A", "B"], emails: ["a@x.org"] }, async (m) => m);
    expect(f).toContain('A <a class="fa-author-mail" href="mailto:a@x.org" title="a@x.org" aria-label="Email A"><svg');
    expect(f).toContain(", B</p>");
    expect(await frontMatter({ authors: ["A"] }, async (m) => m)).toBe('<div class="fa-front">\n<p class="fa-authors">A</p>\n</div>\n');
  });

  // Owner, 2026-11-29: the abstract shown on a translated page, in its words when translated, else marked.
  test("frontMatterOnATranslatedPage", async () => {
    const f = await frontMatter({ authors: [], abstract: "Let $q$ vary." }, (md) => renderDocumentHtml(md, { math: true }), [], { heading: "Résumé", untranslatedFrom: "en" });
    expect(f).toContain('<p class="fa-abstract-title">Résumé</p>');
    expect(f).toContain('<div class="fa-untranslated" lang="en" dir="ltr">');
  });

  // Owner, 2026-12-04: "TOC card above abstract and abstract full width", "TOC card in col to right of paper title".
  test("contentsBesideTheTitleAbstractUnder", () => {
    const front = '<div class="fa-front">\n<p class="fa-authors">A</p>\n<section class="fa-abstract">x</section>\n</div>\n';
    const nav = '<nav class="fa-contents">c</nav>\n';
    const g = titleWithContents('<p>note</p><h1 id="t">T</h1><p>body</p>', front, nav, "<p>L</p>", "<p>S</p>");
    expect(g).toMatch(/^<p>note<\/p><div class="fa-front-grid">\n<div class="fa-front-main">\n<h1 id="t">T<\/h1>\n<p>L<\/p><div class="fa-front">[\s\S]*fa-authors[\s\S]*<\/div>\n<div class="fa-front-side">\n<nav class="fa-contents">c<\/nav>\n<\/div>\n<\/div>\n<section class="fa-abstract">x<\/section>\n<p>S<\/p><p>body<\/p>$/);
    // The abstract is outside the grid, so it spans the page.
    expect(g.indexOf("fa-abstract")).toBeGreaterThan(g.indexOf("fa-front-side"));
    // No front matter, or no contents: nothing wrapped, everything after the title as before.
    expect(titleWithContents("<h1>T</h1><p>b</p>", "", "<nav>c</nav>", "<p>L</p>")).toBe("<h1>T</h1>\n<p>L</p><nav>c</nav><p>b</p>");
    expect(titleWithContents("<h1>T</h1>", front, "")).not.toContain("fa-front-grid");
  });

  // Owner, 2026-11-29: "shows no translations" — the menu reads available_locales from front matter.
  test("themedPageDeclaresItsLanguages", () => {
    const html = page("T", "<h1>T</h1>");
    const t = themedDocumentPage("default", "T", html, "fr", { available: ["en", "fr"], status: "unverified", source: "T" });
    expect(t).toContain('available_locales: ["en","fr"]');
    expect(t).toContain('translation_status: "unverified"');
    expect(themedDocumentPage("default", "T", html)).not.toContain("available_locales");
  });

  test("frontMatterShowsTheVersionDateNotTheManifestDate", async () => {
    // owner, 2026-11-29: the manifest date (when the work began) was printed as
    // every version's date. With a version, the version's commit date shows.
    const f = await frontMatter({ authors: ["A"], date: "2026-03-21" }, async (m) => m, [], { version: { date: "2026-11-29", commit: "abc1234" } });
    expect(f).toContain('<p class="fa-date">2026-11-29 <span class="fa-date-commit">(commit <code>abc1234</code>)</span></p>');
    expect(f).not.toContain("2026-03-21");
  });

  test("frontMatterLinksTheCommit", async () => {
    // owner, 2026-11-29: "SHA should be githublilnk".
    const f = await frontMatter({ authors: ["A"] }, async (m) => m, [], { version: { date: "2026-11-29", commit: "abc1234", commitUrl: "https://github.com/o/r/commit/abc1234ffff" } });
    expect(f).toContain('(commit <a href="https://github.com/o/r/commit/abc1234ffff"><code>abc1234</code></a>)');
  });

  test("documentVersionIsNeverOlderThanHead", () => {
    const v = documentVersion(import.meta.dir);
    expect(v.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(v.commit).toMatch(/^[0-9a-f]{4,}$/);
  });

  test("macroTableFromManifest", () => {
    expect(katexMacros({ qou: { tex: "\\mathbf{Q}" } })["\\qou"]).toBe("\\mathbf{Q}");
    expect(katexMacros(undefined)["\\bigbowtie"]).toBe("\\bowtie");
  });

  test("contentBlockTitlesBolded", () => {
    // Owner, 2026-12-16: content-block titles ("Theorem I.2.85 The Markov trace...",
    // "Definition I.1.4 Aether Parameter:") render bold (700) alongside the kind label.
    const head = mathHead({ macros: {} });
    expect(head).toMatch(
      /\.fa-block-theorem p:has\(> \.fa-block-kind\) > \.fa-block-kind ~ strong:first-of-type[\s\S]*?\{ font-weight: 700; font-size: 1\.06em; \}/,
    );
    expect(head).toMatch(
      /\.fa-block-definition p:has\(> \.fa-block-kind\) > \.fa-block-kind ~ strong:first-of-type[\s\S]*?\{ font-weight: 700; font-size: 1\.06em; \}/,
    );
    expect(head).toContain("a.fa-block-title { color: inherit; font-weight: 700; text-decoration: none; }");
    expect(head).not.toMatch(/strong:first-of-type\s*\{\s*font-weight:\s*400\b/);
    const themed = themedDocumentPage("default", "T", page("T", "<h1>T</h1>", { macros: {} }));
    expect(themed).toMatch(
      /\.fa-doc \.fa-block-definition p:has\(> \.fa-block-kind\) > \.fa-block-kind ~ strong:first-of-type[\s\S]*?\{ font-weight: 700; font-size: 1\.06em; \}/,
    );
  });
});

describe("lazy pages: the block text as data (bean v433)", () => {
  test("splitBlocksKeepsShell", () => {
    const md = [
      "# Chapter", "", '<a id="chap:one"></a>', "", "## Section", "",
      '<a id="prose:a"></a>', "Block A text.", "", "```", '<a id="prose:not-an-anchor"></a>', "# not a heading", "```", "",
      '<a id="prose:b"></a>', "Block B text.", "", "## Next",
    ].join("\n");
    const s = splitBlocks(md, new Set(["prose:a", "prose:b", "prose:not-an-anchor"]));
    expect(s.blocks.map((b) => b.label)).toEqual(["prose:a", "prose:b"]);
    expect(s.blocks[0]!.markdown).toContain("# not a heading");
    expect(s.blocks[0]!.markdown).toContain("Block A text.");
    expect(s.shell).toContain('<a id="chap:one"></a>');
    expect(s.shell).toContain('<div class="fa-blk" data-blk="prose:a"></div>');
    expect(s.shell).not.toContain("Block A text.");
    expect(s.shell).toContain("## Next");
  });

  test("splitBlocksKeepsInBlockHeadings", () => {
    // A heading in a block's own text is the block's, not the document's: ending
    // the block there left the rest of it in the shell (qou, 2026-11-27).
    const md = [
      "# Doc", "", '<a id="chap:one"></a>', "## Chapter", "", '<a id="sec:s"></a>', "### Section", "",
      '<a id="prop:a"></a>', "Statement.", "", "## Proof outline", "", "Step one.", "", "### Details", "", "Step two.", "",
      "### Unlabelled section", "", '<a id="prose:b"></a>', "Block B.",
    ].join("\n");
    const s = splitBlocks(md, new Set(["prop:a", "prose:b"]));
    expect(s.blocks[0]!.markdown).toContain("## Proof outline");
    expect(s.blocks[0]!.markdown).toContain("Step two.");
    expect(s.blocks[0]!.markdown).not.toContain("Unlabelled section");
    expect(s.shell).not.toContain("Step one.");
    expect(s.shell).toContain("### Unlabelled section");
    expect(s.shell).toContain("### Section");
  });

  test("splitChaptersKeepsLeads", () => {
    // One chapter at a time (owner, 2026-11-27): the shell keeps each chapter's
    // anchor and heading; its sections and placeholders are the chapter's data.
    const md = [
      "# Doc", "", "Intro.", "", '<a id="chap:a"></a>', "## A", "", '<a id="sec:a1"></a>', "### A1", "", '<div class="fa-blk" data-blk="p:1"></div>', "",
      "```", "## not a chapter", "```", "", '<a id="chap:b"></a>', "", "## B", "", "### B1",
    ].join("\n");
    const c = splitChapters(md);
    expect(c.head).toContain("Intro.");
    expect(c.chapters.length).toBe(2);
    expect(c.chapters[0]!.lead).toBe('<a id="chap:a"></a>\n## A');
    expect(c.chapters[0]!.body).toContain('data-blk="p:1"');
    expect(c.chapters[0]!.body).toContain("## not a chapter");
    expect(c.chapters[1]!.lead).toContain('<a id="chap:b"></a>');
    expect(c.chapters[1]!.body).toContain("### B1");
    expect(splitChapters("# Doc\n\n## Only\n\ntext").chapters).toEqual([]);
  });

  test("splitBlocksMovesFrameOpener", () => {
    // The frame opens before the anchor and closes after the text; an opener
    // left in the shell put every later block inside it (smart-ra, 2026-11-02).
    const md = [
      "## Glossary", "", '<a id="sec:g"></a>', "", '<div class="fa-numbered fa-numbered-table" markdown="1">', "",
      '<a id="tbl:g"></a>', "**Table.**", "", "| a | b |", "|---|---|", "| 1 | 2 |", "", "</div>", "",
      '<a id="prose:after"></a>', "After.",
    ].join("\n");
    const s = splitBlocks(md, new Set(["tbl:g", "prose:after"]));
    expect(s.shell).not.toContain("fa-numbered");
    expect(s.shell).toContain('<a id="tbl:g"></a>');
    expect(s.blocks[0]!.markdown.startsWith('<div class="fa-numbered fa-numbered-table" markdown="1">')).toBe(true);
    expect(s.blocks[0]!.markdown).toContain("</div>");
    for (const b of s.blocks) expect(b.markdown.split("<div").length).toBe(b.markdown.split("</div>").length);
  });

  test("splitBlocksMovesFrameOpenerFromPreviousBlock", () => {
    // A figure right after a prose block: the opener ended that block's chunk
    // and the figure's chunk closed a frame it never opened (dth-hrh, 2026-11-17).
    const md = [
      "## Section", "", '<a id="prose:a"></a>', "Before.", "", '<div class="fa-numbered fa-numbered-figure" markdown="1">', "",
      '<a id="fig:b"></a>', "**Figure 1.**", "", "![x](media/x.svg)", "", "</div>", "",
    ].join("\n");
    const s = splitBlocks(md, new Set(["prose:a", "fig:b"]));
    expect(s.blocks[0]!.markdown).not.toContain("fa-numbered");
    expect(s.blocks[1]!.markdown.startsWith('<div class="fa-numbered fa-numbered-figure" markdown="1">')).toBe(true);
    for (const b of s.blocks) expect(b.markdown.split("<div").length).toBe(b.markdown.split("</div>").length);
  });

  test("contentsListsNumberedFigureCaptionBelow", () => {
    const html = [
      '<p><a id="c1"></a></p><h2>One</h2>', '<p><a id="c2"></a></p><h2>Two</h2>',
      '<div class="fa-numbered fa-numbered-figure" markdown="1">',
      '<p><strong>Figure 1.</strong> <a href="#fig:a" class="block-anchor" aria-label="Link to Figure 1" title="Link to Figure 1"><svg></svg></a></p>',
      '<p><img src="media/a.svg" alt="a"></p>', "<p><em>Source: somewhere.</em></p>", "<p><em>Phases and steps</em></p>", "</div>",
    ].join("\n");
    expect(contentsList(html)).toContain('<a href="#fig:a">Figure 1. Phases and steps</a>');
  });

  test("partHeadingOnLazyShellAndHydrated", async () => {
    // The lazy branch has its own `parts` (its blocks): the Part headings must
    // reach the shell, not only the hydrated page (owner, 2026-11-28).
    const d = scaffold();
    const manifest = join(d, "folio", "handbook", "handbook.ts");
    writeFileSync(manifest, readFileSync(manifest, "utf-8").replace('chapterRef({ dir: "introduction" })', 'chapterRef({ dir: "introduction", partTitle: "Basics" })'));
    const out = join(d, "_site");
    const r = await buildDocumentSite(d, out, { lazy: "always" });
    expect(r.errors).toEqual([]);
    const heading = '<h2 class="fa-part"><span class="fa-part-num">Vol I</span> <span class="fa-part-title">Basics</span></h2>';
    expect(readFileSync(join(out, "en", "handbook", "index.html"), "utf-8")).toContain(heading);
    expect(readFileSync(join(out, "en", "handbook", "index.hydrated.html"), "utf-8")).toContain(heading);
    // The Part links its own page, which lists its chapters (bean qou-uivm).
    expect(readFileSync(join(out, "en", "handbook", "index.html"), "utf-8")).toContain('<a class="fa-part-page" href="vol-i/index.html">');
    const vol = readFileSync(join(out, "en", "handbook", "vol-i", "index.html"), "utf-8");
    expect(vol).toContain("Vol I \u00b7 Basics</h1>");
    expect(vol).toContain('<a href="../index.html#');
  });

  test("lazyAlwaysShellChunksHydrated", async () => {
    const d = scaffold();
    appendFileSync(join(d, "folio", "handbook", "introduction", "overview.md"), "\n\n| Role | who |\n|---|---|\n| Bootstrapping Agent | you |\n");
    const out = join(d, "_site");
    const r = await buildDocumentSite(d, out, { lazy: "always", actions: { repo: "o/r" } });
    expect(r.errors).toEqual([]);
    const shell = readFileSync(join(out, "en", "handbook", "index.html"), "utf-8");
    expect(shell).toContain('<a id="prose:overview"></a>');
    expect(shell).toContain('<div class="fa-blk" data-blk="prose:overview"></div>');
    expect(shell).not.toContain("<td>Bootstrapping Agent</td>");
    expect(shell).toContain('id="fa-blocks"');
    expect(shell).toContain('href="index.hydrated.html"');
    // Opened at a link, it lands there at once and stays: the text above is
    // folded, empty blocks draw at no height from the first paint, and the
    // comment notes keep the place (dth-hrh, owner 2026-10-31).
    expect(shell.indexOf(LAZY_OPEN)).toBeGreaterThan(-1);
    expect(shell.indexOf(LAZY_OPEN)).toBeLessThan(shell.indexOf('<div class="fa-blk"'));
    expect(shell).toContain('setAttribute("hidden", "until-found")');
    expect(shell).toContain("Show this chapter's text");
    expect(shell).toContain("window.faKeepPlace = keep");
    // A chunk can span two chapters: every load fills, not only the first
    // fetch, so a chapter inserted after its chunk arrived still fills. A
    // link to a chapter heading loads that chapter, lands at once, and the
    // chapters at and below the window load before the one above it (qou
    // #chap:observations, owner 2026-11-28: "got stuck loading").
    expect(shell).toContain("return pending.get(n).then((d) => { if (d) fill(d); });");
    expect(shell).not.toMatch(/\.then\(fill\)/);
    expect(shell).toContain("at.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING");
    expect(shell).toContain("if (at) pin(at);");
    expect(shell).toContain("cand.find((x) => x.getBoundingClientRect().bottom > 0) || cand[cand.length - 1]");
    // compact links on the shell, full links on the one-page version
    expect(shell).toContain('data-src="folio/handbook/introduction/overview.md"');
    const chunk = JSON.parse(readFileSync(join(out, "handbook", "blocks", "000.json"), "utf-8")) as Record<string, string>;
    expect(chunk["prose:overview"]).toContain("<td>Bootstrapping Agent</td>");
    const full = readFileSync(join(out, "en", "handbook", "index.hydrated.html"), "utf-8");
    expect(full).toContain("<td>Bootstrapping Agent</td>");
    expect(full).toContain("https://github.com/o/r/edit/main/folio/handbook/introduction/overview.md");
    // Feedback is coded with the document's slug, on both pages (owner, 2026-10-06).
    expect(full).toContain("Feedback+%5Bhandbook%5D");
    expect(shell).toContain('"content":"handbook"');
    // The outline says the page is lazy and where each block's text is (rendered impact, bean bnjs).
    const outline = JSON.parse(readFileSync(join(out, "outline.json"), "utf-8"));
    expect(outline.documents[0].lazy).toMatchObject({ hydrated: "en/handbook/index.hydrated.html", chunks: 1 });
    expect(outline.documents[0].lazy.of["prose:overview"]).toBe(0);
  });

  test("autoStaysOnePage", async () => {
    const d = scaffold();
    const out = join(d, "_site");
    await buildDocumentSite(d, out);
    expect(existsSync(join(out, "en", "handbook", "index.hydrated.html"))).toBe(false);
    expect(existsSync(join(out, "handbook", "blocks"))).toBe(false);
  });
});

describe("pageContents — the document's index for the harness rail", () => {
  test("pageContentsChaptersRows", async () => {
    const { pageContents } = await import("./build-document-site.js");
    const html =
      `<h1>T</h1>\n<p><a id="chap:a"></a></p>\n<h2>Intro &amp; scope</h2>\n<p><a id="sec:1-1"></a></p>\n<h3>1.1 About</h3>\n` +
      `<h2>No anchor</h2>\n<p><a id="chap:b"></a></p>\n<h2>Second</h2>\n`;
    const decl = pageContents(html);
    const json = JSON.parse(/<script[^>]*data-fa-visualiser-nav[^>]*>([\s\S]*?)<\/script>/.exec(decl)![1]!);
    expect(json).toEqual([
      { label: "Intro & scope", href: "#chap:a", items: [{ label: "1.1 About", href: "#sec:1-1" }] },
      { label: "Second", href: "#chap:b" },
    ]);
    expect(pageContents(`<p><a id="chap:a"></a></p>\n<h2>Only</h2>`)).toBe("");
  });
});

// Owner, 2026-12-01: "Shuold have a back up way to see source ifload failes..
// each content block has an IRI and should have its own visdualiser/page".
describe("a block that cannot load links to its own page (bean qou-ur83)", () => {
  test("blockIriIndex: one shared directory, and only the blocks elsewhere spelled out", () => {
    const at = new Map([
      ["prose:a", "v0/papers/doc/blocks/prose-a"],
      ["def:b", "v0/papers/doc/blocks/def-b"],
      ["thm:c", "v0/papers/doc/blocks/c-renamed"],
      ["other:d", "v0/papers/other/blocks/other-d"],
    ]);
    expect(blockIriIndex(at, "en/doc")).toEqual({
      at: "../../v0/papers/doc/blocks/",
      x: { "thm:c": "../../v0/papers/doc/blocks/c-renamed", "other:d": "../../v0/papers/other/blocks/other-d" },
    });
    expect(blockIriIndex(new Map(), "en/doc")).toBeUndefined();
  });
  test("sourceUrlOf: the .md the node names, on the forge, only with a repository", () => {
    const n = JSON.stringify({ "@id": "papers/doc/blocks/a", text: "a b.md" });
    expect(sourceUrlOf("/r", "/r/folio/doc/ch/a.jsonld", n, { repo: "o/r", branch: "main" })).toBe("https://github.com/o/r/blob/main/folio/doc/ch/a%20b.md");
    expect(sourceUrlOf("/r", "/r/folio/doc/ch/a.jsonld", n, {})).toBeUndefined();
    expect(sourceUrlOf("/r", "/r/folio/doc/ch/a.jsonld", JSON.stringify({ text: "../../../../x.md" }), { repo: "o/r" })).toBeUndefined();
    expect(sourceUrlOf("/r", "/r/folio/doc/ch/a.jsonld", "{}", { repo: "o/r" })).toBeUndefined();
  });
  test("the loader carries the index of own pages and no longer leaves for the whole document on a failed fetch over http", () => {
    const js = lazyLoader({ chunks: 1, of: { "prose:a": 0 }, ids: {}, iri: { at: "../../v0/papers/doc/blocks/", x: {} } }, "../../doc/blocks");
    expect(js).toContain('"iri":{"at":"../../v0/papers/doc/blocks/","x":{}}');
    expect(js).toContain("This block did not load.");
    // Only a page opened from disk, where no fetch can work, leaves for the whole document.
    expect(js).toContain('if (location.protocol !== "file:") { lose(');
  });
});

describe("outlineTitle", () => {
  test("shows a title's inline math as plain text, so the outline never shows raw TeX", () => {
    expect(outlineTitle("The function $x \\log x + 1 - x$")).toBe("The function x log x + 1 - x");
    expect(outlineTitle("$\\mathrm{SU}(2)$ and $\\chi$")).toBe("SU(2) and χ");
    expect(outlineTitle("No math here")).toBe("No math here");
  });
});
