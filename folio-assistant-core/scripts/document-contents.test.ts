import { describe, expect, test } from "bun:test";

import { CONTENTS_INDICES_CLASS, contentsList, parseDocumentIndex, texToText } from "./build-document-site.ts";

const ch = (id: string, title: string) => `<p><a id="${id}"></a></p>\n<h2>${title}</h2>\n<p>Text.</p>\n`;
const sec = (id: string, title: string) => `<p><a id="${id}"></a></p>\n<h3>${title}</h3>\n<p>Text.</p>\n`;

describe("contentsList", () => {
  test("chaptersAndSectionsLinked", () => {
    const out = contentsList(`<h1>Doc</h1>\n${ch("chap:one", "One")}${sec("sec:1-1", "One &amp; a half")}${ch("chap:two", "Two")}`);
    expect(out).toContain('<ol><li><details class="fa-contents-sub"><summary><a href="#chap:one">One</a></summary><ol><li><a href="#sec:1-1">One &amp; a half</a></li></ol></details></li><li><a href="#chap:two">Two</a></li></ol>');
    // A chapter with sections folds, closed when the page loads (owner, 2026-11-29).
    expect(out).not.toContain('class="fa-contents-sub" open');
  });

  test("mathInTitlesStaysMath", () => {
    // owner, 2026-11-29: the contents showed "\\chi-character" and "\\Delta\\mathrm{tr}_M" as raw TeX.
    const t = 'Per-block <code class="math-inline">\\chi</code> forms and <code class="math-inline">\\Delta\\mathrm{tr}_M</code>';
    const out = contentsList(`${ch("chap:one", t)}${ch("chap:two", "Two")}`);
    expect(out).toContain('<a href="#chap:one">Per-block <code class="math-inline">\\chi</code> forms and <code class="math-inline">\\Delta\\mathrm{tr}_M</code></a>');
  });

  test("texToTextLeavesNoCommand", () => {
    expect(texToText("\\Delta\\mathrm{tr}_M")).toBe("Δtr_M");
    expect(texToText("\\mathfrak{V}")).toBe("V");
    expect(texToText("\\operatorname{Re}/\\operatorname{Im}")).toBe("Re/Im");
  });

  test("notAHeading", () => {
    const out = contentsList(`${ch("chap:one", "One")}${ch("chap:two", "Two")}`);
    expect(out).toContain("<strong>Contents</strong>");
    expect(out).not.toMatch(/<h[1-6]\b/);
  });

  test("ownContentsKept", () => {
    expect(contentsList(`<h2>Table of contents</h2>\n${ch("chap:one", "One")}${ch("chap:two", "Two")}`)).toBe("");
  });

  test("aContentsSectionInsideAChapterIsNotTheDocumentsOwn", () => {
    // qou: a block's own "## Contents" section suppressed the whole paper's list (2026-11-28).
    const out = contentsList(`${ch("chap:one", "One")}<h4>Contents</h4>\n<p>Text.</p>\n${ch("chap:two", "Two")}`);
    expect(out).toContain('<nav class="fa-contents"');
  });

  test("cardFoldsOpen", () => {
    // Owner, 2026-11-29: "make content panelcard collapsbel".
    const out = contentsList(`${ch("chap:one", "One")}${ch("chap:two", "Two")}`);
    expect(out).toContain('<details class="fa-contents-card" open>\n<summary class="fa-contents-title"><strong>Contents</strong></summary>');
  });

  test("inlineMathKept", () => {
    // Owner, 2026-11-29: the card showed "\mathrm{SU}(2)" as raw TeX.
    const math = '<code class="language-math math-inline">\\mathrm{SU}(2)</code>';
    const out = contentsList(`${ch("chap:one", "One")}${sec("sec:su2", `Uniqueness and the ${math} realisation`)}${ch("chap:two", "Two &amp; <em>three</em>")}`);
    expect(out).toContain(`<a href="#sec:su2">Uniqueness and the ${math} realisation</a>`);
    expect(out).toContain('<a href="#chap:two">Two &amp; three</a>');
  });

  test("headingNumberKept", () => {
    // The rail reads a row's number from the card (cat-harness-tools#2582).
    const num = '<span class="fa-num">II.1</span>';
    const out = contentsList(`${ch("chap:one", `${num} Braids`)}${sec("sec:a", '<span class="fa-num">II.1.1</span> <em>Skein</em>')}${ch("chap:two", "Two")}`);
    expect(out).toContain(`<a href="#chap:one">${num} Braids</a>`);
    expect(out).toContain('<a href="#sec:a"><span class="fa-num">II.1.1</span> Skein</a>');
  });

  test("oneChapterNone", () => {
    expect(contentsList(ch("chap:one", "One"))).toBe("");
  });
});

describe("contentsList figures and tables", () => {
  test("figuresAndTablesListed", () => {
    const fig = `<p><a id="fig:1"></a>\n<strong>Figure 1.</strong> <em>From paper to digital</em> <a href="#fig:1" class="block-anchor" aria-label="Link to Figure 1"></a></p>`;
    const tbl = `<p><a id="tbl:1"></a>\n<strong>Table 1.</strong> <em>BPMN symbols</em> <a href="#tbl:1" class="block-anchor" aria-label="Link to Table 1"></a></p>`;
    const out = contentsList(`${ch("chap:one", "One")}${fig}${ch("chap:two", "Two")}${tbl}`);
    expect(out).toContain('<strong>Figures</strong> (1)</summary>\n<ol><li><a href="#fig:1">Figure 1. From paper to digital</a></li></ol>');
    expect(out).toContain('<strong>Tables</strong> (1)</summary>\n<ol><li><a href="#tbl:1">Table 1. BPMN symbols</a></li></ol>');
  });

  test("captionMathKeptForKatex", () => {
    const fig = `<p><a id="fig:1"></a>\n<strong>Figure 1.</strong> <em>Fibre at <code class="math-inline">q \\to 0</code></em> <a href="#fig:1" class="block-anchor" aria-label="Link to Figure 1"></a></p>`;
    const out = contentsList(`${ch("chap:one", "One")}${fig}${ch("chap:two", "Two")}`);
    expect(out).toContain('<a href="#fig:1">Figure 1. Fibre at <code class="math-inline">q \\to 0</code></a>');
  });

  test("indicesListedAfterTablesOpen", () => {
    // Owner, 2026-12-15: "need indices like bibliography, glossary in the TOC and LHS navbar".
    const out = contentsList(`${ch("chap:one", "One")}${ch("chap:two", "Two")}${sec("sec:glossary", "Glossary")}`, [
      { label: "Bibliography", href: "../folio-assistant-core/bibliography/references/" },
      { label: "Glossary", href: "#sec:glossary" },
      { label: "Index of definitions", href: "#sec:not-in-this-document" },
    ]);
    expect(out).toContain(`<details class="fa-contents-more" open><summary class="fa-contents-title"><strong>Indices</strong></summary>\n<ol class="${CONTENTS_INDICES_CLASS}"><li><a href="../folio-assistant-core/bibliography/references/">Bibliography</a></li><li><a href="#sec:glossary">Glossary</a></li></ol>`);
    // After the chapters' list, inside the card.
    expect(out.indexOf("Indices")).toBeGreaterThan(out.indexOf('href="#chap:two"'));
    expect(out.indexOf("Indices")).toBeLessThan(out.indexOf("</nav>"));
    // An anchor the document does not hold is left off.
    expect(out).not.toContain("Index of definitions");
    // None named, no group.
    expect(contentsList(`${ch("chap:one", "One")}${ch("chap:two", "Two")}`)).not.toContain("Indices");
  });

  test("indexArgument", () => {
    expect(parseDocumentIndex("Index of definitions=#sec:definition-index")).toEqual({ label: "Index of definitions", href: "#sec:definition-index" });
    expect(parseDocumentIndex("Bibliography=https://example.org/a=b")).toEqual({ label: "Bibliography", href: "https://example.org/a=b" });
    expect(parseDocumentIndex("Glossary")).toBeUndefined();
    expect(parseDocumentIndex("=#x")).toBeUndefined();
    expect(parseDocumentIndex("X=javascript:alert(1)")).toBeUndefined();
  });
});

describe("contents card on a touch screen", () => {
  // owner, 2026-12-14: the triangles are "hard to click on touch schreen" (qou bean uimb).
  // At 412 px the card's rows were 19-24 px tall; every row that folds is a 44 px target.
  test("everyFoldingRowIs44px", async () => {
    const { CONTENTS_CARD_STYLE, DOC_CLASS } = await import("./build-document-site.ts");
    const { scopeCss } = await import("./scope-css.ts");
    const coarse = (css: string) => css.slice(css.indexOf("@media (pointer: coarse)"));
    expect(coarse(CONTENTS_CARD_STYLE)).toMatch(/\.fa-contents summary \{[^}]*min-height: 44px/);
    // The themed page's scoped copy keeps the rule inside its media query.
    const scoped = scopeCss(CONTENTS_CARD_STYLE, `.${DOC_CLASS}`);
    expect(coarse(scoped)).toMatch(new RegExp(`\\.${DOC_CLASS} \\.fa-contents summary \\{[^}]*min-height: 44px`));
  });
});
