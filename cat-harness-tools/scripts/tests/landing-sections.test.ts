/**
 * The landing page's sections follow one order on every harnessed site and read
 * the navbar's own rows (owner, 2026-11-28: "landing page and navbar should
 * align"). These tests pin the pure parts and one run on a fixture site.
 *
 * @module cat-harness-tools/scripts/tests/landing-sections.test
 */
import { describe, expect, it } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { alsoItems, byLanguage, byType, landingSections, liveThenAll, withDocumentKgLinks, writeLandingSections } from "../gen-landing-sections.js";

const base = {
  instance: "x",
  title: "X Folio",
  description: "X — what it **is**",
  visualisers: [],
  about: [],
  dependencies: [],
  dependencyFolders: [],
  harnessJsonld: () => false,
};

describe("landing sections", () => {
  it("are the navbar's sections: Folders (with the views), Processes, then the harnesses as a footer (owner, 2026-12-03)", () => {
    const { rest } = landingSections({
      ...base,
      processes: "en/cat-harness/processes/x/",
      rail: {
        links: [{ label: "Code", href: "@fa-rail-to-root@/en/cat-harness/code/x/" }],
        pages: [{ label: "QA", href: "@fa-rail-to-root@/qa/" }],
        harnesses: [{ label: "X Folio", href: "@fa-rail-to-root@/en/cat-harness/harness/x/", description: "the harness" }],
      },
    });
    const at = (id: string) => rest.indexOf(`id="${id}"`);
    expect(at("folders")).toBeGreaterThanOrEqual(0);
    expect(at("folders")).toBeLessThan(rest.indexOf('href="qa/"'));
    expect(rest.indexOf('href="qa/"')).toBeLessThan(at("processes"));
    expect(at("processes")).toBeLessThan(at("harnesses"));
    expect(rest).not.toContain('id="visualizers"');
    expect(rest).not.toContain("<h2 id=\"harnesses\"");
    expect(rest).toContain('<p class="fa-landing-harnesses" id="harnesses">Built on: <a href="en/cat-harness/harness/x/">X Folio</a></p>');
  });

  it("list a process page from the page tree under Processes, not with the views", () => {
    const { rest } = landingSections({
      ...base,
      rail: { pages: [{ label: "Processes — x", href: "@fa-rail-to-root@/en/cat-harness/processes/x/" }, { label: "QA", href: "@fa-rail-to-root@/qa/" }] },
    });
    const folders = rest.slice(0, rest.indexOf('id="processes"'));
    expect(folders).not.toContain("processes/x/");
    expect(rest.slice(rest.indexOf('id="processes"'))).toContain('<a href="en/cat-harness/processes/x/">Processes</a>');
  });

  it("show folders with a page first and the rest, with their reason, behind a toggle", () => {
    const { rest } = landingSections({
      ...base,
      rail: {
        links: [
          { label: "Code", href: "@fa-rail-to-root@/en/cat-harness/code/x/", description: "Source code, X Folio" },
          { label: "Cache", note: "no viewer yet" },
        ],
      },
    });
    const [shown, hidden] = rest.split("<details");
    expect(shown).toContain('href="en/cat-harness/code/x/"');
    expect(shown).not.toContain("Cache");
    expect(shown).toContain("— Source code<"); // the layer's own title is not repeated
    expect(hidden).toContain("Cache");
    expect(hidden).toContain("no viewer yet");
  });

  it("put the tools page with the processes and never repeat a document as a view", () => {
    const { rest } = landingSections({
      ...base,
      documentPages: new Set(["en/paper/"]),
      rail: {
        pages: [
          { label: "Paper", href: "@fa-rail-to-root@/en/paper/" },
          { label: "Tools — x", href: "@fa-rail-to-root@/en/cat-harness/tools/x/" },
          { label: "QA", href: "@fa-rail-to-root@/qa/" },
        ],
      },
    });
    const vis = rest.slice(rest.indexOf('id="folders"'), rest.indexOf('id="processes"'));
    expect(rest).toContain('<a href="en/cat-harness/tools/x/">Tools</a>');
    expect(vis).not.toContain("en/paper/");
    expect(vis).not.toContain("tools/x/");
    expect(vis).toContain('href="qa/"');
  });

  it("say so when nothing opens", () => {
    expect(liveThenAll([], [], "Show all")).toContain("None on this site yet");
  });

  it("link each document's KG only where the site holds it", () => {
    const html = '<li><a href="en/a/index.html">A</a></li>\n<li><a href="en/b/index.html">B</a></li>';
    const out = withDocumentKgLinks(html, (p) => p === "a/graph.jsonld");
    expect(out).toContain('<span class="fa-doc-formats"><a href="a/graph.jsonld">KG (JSON-LD)</a></span></li>');
    expect(out).not.toContain("b/graph.jsonld");
  });

  it("put the KG on the row's line of other formats", () => {
    const html = '<li><a href="en/a/index.html">A</a><span class="fa-doc-formats"><a href="w.docx">Word</a></span></li>';
    const out = withDocumentKgLinks(html, () => true);
    expect(out).toBe('<li><a href="en/a/index.html">A</a><span class="fa-doc-formats"><a href="w.docx">Word</a> · <a href="a/graph.jsonld">KG (JSON-LD)</a></span></li>');
  });

  it("split the old list into this site's pages and the about links", () => {
    const html = '<h2>\n  Also on this site\n</h2>\n<ul>\n<li><a href="contributing/">Contributing</a></li>\n<li><a href="qa/">QA</a></li>\n</ul>';
    const a = alsoItems(html);
    expect(a.about).toHaveLength(1);
    expect(a.visualisers).toEqual(['<li><a href="qa/">QA</a></li>']);
  });
});

describe("writeLandingSections", () => {
  const site = () => {
    const d = mkdtempSync(join(tmpdir(), "landing-"));
    mkdirSync(join(d, "a"));
    writeFileSync(join(d, "a", "graph.jsonld"), "{}");
    return d;
  };

  it("rewrites the generated document landing", () => {
    const d = site();
    writeFileSync(join(d, "index.html"), '<main><h1>\n  Documents\n</h1>\n<ul>\n<li><a href="en/a/index.html">A</a></li>\n</ul></main>');
    expect(writeLandingSections(d, d, "x")).toContain("written");
    const out = readFileSync(join(d, "index.html"), "utf-8");
    expect(out).toContain('<h2 id="documents">Documents</h2>');
    expect(out).toContain('id="folders"');
    expect(out.indexOf('id="folders"')).toBeLessThan(out.indexOf("</main>"));
    expect(out).toContain("a/graph.jsonld");
    // Idempotent: a second pass leaves it.
    expect(writeLandingSections(d, d, "x")).toBe("already has the sections");
  });

  it("puts the INDEX.md preamble above the Documents heading", () => {
    const d = site();
    writeFileSync(
      join(d, "index.html"),
      '<main><h1>Documents</h1>\n<div class="fa-landing-preamble">\n<h2>About this site</h2><div><p>Hi</p></div>\n</div>\n<p class="block-actions fa-source-chrome"><a data-fa-link="edit" href="e">Edit</a></p>\n<p><a href="f">Feature builds</a></p>\n<ul class="fa-doc-list">\n<li><a href="en/a/index.html">A</a></li>\n</ul></main>',
    );
    expect(writeLandingSections(d, d, "x")).toContain("written");
    const out = readFileSync(join(d, "index.html"), "utf-8");
    const about = out.indexOf("About this site");
    const docs = out.indexOf('<h2 id="documents">');
    expect(about).toBeGreaterThan(0);
    expect(about).toBeLessThan(docs);
    expect(out.indexOf("fa-source-chrome")).toBeLessThan(docs);
    expect(out.indexOf("Feature builds")).toBeGreaterThan(docs);
    expect(out.match(/About this site/g)).toHaveLength(1);
  });

  it("leaves a layer's own home page alone", () => {
    const d = site();
    const own = "<main><h1>Welcome</h1></main>";
    writeFileSync(join(d, "index.html"), own);
    expect(writeLandingSections(d, d, "x")).toContain("left as is");
    expect(readFileSync(join(d, "index.html"), "utf-8")).toBe(own);
  });
});

describe("a visualiser in several languages is listed once — owner, 2026-11-28", () => {
  const LOCALES = new Set(["en", "fr", "ru", "zh"]);
  it("folds the language copies into one row with (EN, FR, …) links", () => {
    const rows = byLanguage(
      [
        `<li><a href="en/accuracy/">Accuracy</a></li>`,
        `<li><a href="qa/">QA</a></li>`,
        `<li><a href="zh/tool/">Tool</a> <span class="fa-landing-desc">— a tool</span></li>`,
        `<li><a href="en/tool/">Tool</a> <span class="fa-landing-desc">— a tool</span></li>`,
        `<li><a href="ru/tool/index.html">Tool</a></li>`,
      ],
      LOCALES,
    );
    expect(rows).toEqual([
      `<li><a href="en/accuracy/">Accuracy</a></li>`,
      `<li><a href="qa/">QA</a></li>`,
      `<li><a href="en/tool/">Tool</a> <span class="fa-landing-langs">(<a href="zh/tool/" hreflang="zh">ZH</a>, <a href="en/tool/" hreflang="en">EN</a>, <a href="ru/tool/index.html" hreflang="ru">RU</a>)</span> <span class="fa-landing-desc">— a tool</span></li>`,
    ]);
  });

  it("drops the translations of a document already listed under Documents", () => {
    const rows = byLanguage(
      [`<li><a href="fr/paper/">Paper</a></li>`, `<li><a href="zh/paper/">Paper</a></li>`, `<li><a href="fr/other/">Other</a></li>`],
      LOCALES,
      new Set(["en/paper/"]),
    );
    expect(rows).toEqual([`<li><a href="fr/other/">Other</a></li>`]);
  });

  it("leaves a two-letter folder that is not a locale alone", () => {
    expect(byLanguage([`<li><a href="qa/">QA</a></li>`, `<li><a href="kg/">KG</a></li>`], LOCALES)).toHaveLength(2);
  });
});

describe("visualisers by type", () => {
  it("collapse pages of one type into one row, named by its index page, the pages one level down", () => {
    const rows = [
      '<li><a href="en/simulations/double-slit/">Double-slit</a></li>',
      '<li><a href="en/simulations/photon/">Photon</a></li>',
      '<li><a href="en/accuracy/">Accuracy</a></li>',
      '<li><a href="en/lean/">Lean (by package)</a></li>',
      '<li><a href="en/lean/qou/">Lean: QOU</a></li>',
      '<li><a href="en/lean/ugb/">Lean: UGB</a></li>',
    ];
    const out = byType(rows, new Set(["en", "fr"]));
    expect(out).toHaveLength(3);
    expect(out[0]).toStartWith("<li>Simulations <details");
    expect(out[0]).toContain("2 pages");
    expect(out[0]).toContain('href="en/simulations/photon/"');
    expect(out[1]).toBe('<li><a href="en/accuracy/">Accuracy</a></li>');
    expect(out[2]).toStartWith('<li><a href="en/lean/">Lean (by package)</a> <details');
    expect(out[2]).toContain("2 pages");
    expect(out[2]).not.toContain('<ul><li><a href="en/lean/">');
  });

  it("read a page under a layer's name by the segment after it", () => {
    const rows = ['<li><a href="en/cat-harness/methodologies/">Methodologies</a></li>', '<li><a href="en/cat-harness/external-schemas/">External schemas</a></li>'];
    expect(byType(rows, new Set(["en"]), new Set(["cat-harness"]))).toEqual(rows);
  });
});
