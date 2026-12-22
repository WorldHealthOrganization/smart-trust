/**
 * A library entry's statements beside their L2 and L3 forms — evaluates the
 * SAME browser code the entry page embeds (`REALISATION_VIEW_JS`), and checks
 * the page embeds it, has the section it fills, and calls it once the blocks
 * are drawn.
 */
import { describe, expect, test } from "bun:test";

import { REALISATION_VIEW_JS } from "../../lib/library-realisation-view.ts";
import { VIEWER_JS } from "../../gen-library-viz.ts";
import { LibraryRealisationSchema } from "../../../schemas/library/library-realisation.ts";

interface View {
  realisationsHtml(doc: unknown, root: string, blockHref: ((b: string) => string | null) | null, heading?: boolean): string;
  realisationsHref(dir: string, id: string): string;
}

const esc = (s: unknown): string =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
// input-site: inert #b429a5e6 — evaluates browser-side source from this tree's own modules, already in the read set; it reads no environment
const V = new Function("esc", `${REALISATION_VIEW_JS}\nreturn { realisationsHtml, realisationsHref };`)(esc) as View;

const DOC = {
  $schema: "library-realisation/v1",
  id: "doc1",
  statements: [
    {
      claim: "doc1#theorem:I",
      kind: "theorem",
      number: "I",
      pages: "79-89",
      section: "Quantum dilogarithm",
      block: "thm-sec-010-05",
      excerpt: { text: "The pentagon <holds>.", truncated: true, layer: "L1" },
      snapshot: { layer: "L1", href: "assets/library/realisations/snapshots/doc1/theorem-I.png", page: 3, width: 800, height: 420, context: [5, 5], marked: true },
      realisations: [
        {
          layer: "L3",
          form: "lean",
          name: "Pent.pentagon_I",
          status: "proved",
          href: "en/lean/pkg/#/m/Pent/Pent.pentagon_I",
          description: { layer: "L2", text: "The pentagon, in words." },
          usedBy: [{ label: "thm:pent", title: "The pentagon", document: "paper", how: "formalises", href: "en/paper/#thm:pent" }],
        },
        { layer: "L3", form: "lean", name: "Pent.unused", status: "stated" },
      ],
    },
  ],
};

describe("library-realisation-view", () => {
  test("the fixture is a valid library-realisation/v1 file", () => {
    expect(LibraryRealisationSchema.safeParse(DOC).success).toBe(true);
  });

  test("a statement shows the source's words, then L2, then L3, and links each from the site root", () => {
    const html = V.realisationsHtml(DOC, "/site/", (b) => `#blk-${b}`);
    expect(html).toContain('<a href="#blk-thm-sec-010-05">Theorem I</a>');
    expect(html).toContain("The pentagon &lt;holds&gt;. …");
    expect(html).toContain("An excerpt, to identify the result");
    expect(html.indexOf("L1")).toBeLessThan(html.indexOf("L2"));
    expect(html.indexOf("L2")).toBeLessThan(html.indexOf("Pent.pentagon_I"));
    expect(html).toContain('href="/site/en/lean/pkg/#/m/Pent/Pent.pentagon_I"');
    expect(html).toContain('href="/site/en/paper/#thm:pent"');
    expect(html).toContain("(formalises, paper)");
    expect(html).toContain('id="real-doc1-theorem-I"');
  });

  test("the statement as printed sits under its excerpt, from the site root, lazily", () => {
    const html = V.realisationsHtml(DOC, "/site/", null);
    expect(html).toContain('<img loading="lazy" src="/site/assets/library/realisations/snapshots/doc1/theorem-I.png"');
    expect(html).toContain("As printed, page 3 of the source PDF");
    expect(html).toContain("with the lines around it; the bars in the margins mark the statement.");
    expect(html.indexOf("</blockquote>")).toBeLessThan(html.indexOf("<figure"));
    expect(html.indexOf("<figure")).toBeLessThan(html.indexOf("Pent.pentagon_I"));
    const none = { ...DOC, statements: [{ ...DOC.statements[0], snapshot: undefined }] };
    expect(V.realisationsHtml(none, "/", null)).not.toContain("<figure");
  });

  test("a form nothing uses says so, rather than drawing an empty list", () => {
    expect(V.realisationsHtml(DOC, "/", null)).toContain("No folio block formalises or cites it yet.");
  });

  test("an entry with no statements draws nothing", () => {
    expect(V.realisationsHtml({ statements: [] }, "/", null)).toBe("");
  });

  test("the file sits beside the entries the page already reads", () => {
    expect(V.realisationsHref("/s/assets/library/", "a b")).toBe("/s/assets/library/realisations/a%20b.json");
  });

  test("the entry page embeds the view and loads it after the blocks", () => {
    expect(VIEWER_JS).toContain(REALISATION_VIEW_JS);
    expect(VIEWER_JS).toMatch(/renderBlocks\(id, d, null, entry\); loadRealisations\(id\);/);
  });
  test("the paper's card names its authors, links the source, and tallies the rungs (fair use)", () => {
    const doc = {
      ...DOC,
      source: { title: "6j <symbols>", authors: ["Y. Taylor", "C. Woodward"], issued: "2005", container: "Selecta Math.", url: "https://arxiv.org/abs/math/0305113" },
      statements: [
        { ...DOC.statements[0], rung: "proved" },
        { ...DOC.statements[0], claim: "doc1#theorem:II", number: "II", rung: "stated" },
        { ...DOC.statements[0], claim: "doc1#theorem:III", number: "III", rung: "stated" },
      ],
    };
    expect(LibraryRealisationSchema.safeParse(doc).success).toBe(true);
    const html = V.realisationsHtml(doc, "/", null);
    expect(html).toContain("<b>6j &lt;symbols&gt;</b>");
    expect(html).toContain("Y. Taylor, C. Woodward");
    expect(html).toContain('<a href="https://arxiv.org/abs/math/0305113">');
    expect(html).toContain("<b>1</b> proved");
    expect(html).toContain("<b>2</b> stated as a named hypothesis");
    expect(html).not.toContain("claim node only");
    expect(html.indexOf("real-head")).toBeLessThan(html.indexOf("Theorem I"));
    expect(html).toContain('<span class="pill ok">proved</span>');
  });

  test("with no source and no rungs, no card is drawn", () => {
    expect(V.realisationsHtml(DOC, "/", null)).not.toContain("real-head");
  });
  test("an overview lists every result with its Lean status, even with nothing realised", () => {
    const doc = {
      $schema: "library-realisation/v1",
      id: "doc2",
      statements: [],
      overview: {
        results: [
          { claim: "doc2#theorem:1.2", kind: "theorem", number: "1.2", pages: "3", block: "thm-a", status: "ingest-linked", lean: [{ name: "foo_bar", status: "unconfirmed" }] },
          { claim: "doc2#lemma:1.3", kind: "lemma", number: "1.3", status: "paper-cited" },
          { claim: "doc2#corollary:1.5", kind: "corollary", number: "1.5", status: "proved", lean: [{ name: "X.cor", status: "proved", href: "en/lean/pkg/#/m/X/X.cor" }] },
        ],
        tally: { proved: 1, "ingest-linked": 1, "paper-cited": 1 },
        notListed: { remark: 2 },
        citedBy: { files: 3, places: [{ path: "folio/paper/lean", files: 3, href: "https://example.org/tree/main/folio/paper/lean" }] },
      },
    };
    expect(LibraryRealisationSchema.safeParse(doc).success).toBe(true);
    const html = V.realisationsHtml(doc, "/site/", (b) => `#blk-${b}`);
    expect(html).toContain("This paper’s Lean <span class=\"note\">(3 results)</span>");
    expect(html).toContain("3 numbered results, plus 2 remarks not listed");
    expect(html).toContain('<a href="#blk-thm-a">Theorem 1.2</a>');
    expect(html).toContain("<code title=\"foo_bar\">foo_bar</code> <span class=\"note\">(unconfirmed)</span>");
    expect(html).toContain('<a href="/site/en/lean/pkg/#/m/X/X.cor"><code title="X.cor">cor</code></a>');
    expect(html).toContain('<tr data-s="ingest-linked">');
    expect(html).toContain('id="ovf-proved"');
    expect(html).toContain("Unconfirmed match: <b>1</b>");
    expect(html).toContain('<a href="https://example.org/tree/main/folio/paper/lean">');
    // An ingest-time match is never shown as proved.
    expect(html.match(/ov-chip ov-proved/g)?.length).toBe(1);
    // The radios are the table's siblings, so the CSS filter reaches its rows.
    expect(html.indexOf('id="ovf-all"')).toBeLessThan(html.indexOf('class="ov-table"'));
  });

  test("with an overview, the realised statements follow it, and the bibliography draws no overview", () => {
    const doc = { ...DOC, overview: { results: [{ claim: "doc1#theorem:I", kind: "theorem", number: "I", status: "proved" }], tally: { proved: 1 } } };
    const html = V.realisationsHtml(doc, "/", null);
    expect(html).toContain('<a href="#real-doc1-theorem-I">Theorem I</a>');
    expect(html.indexOf("ov-table")).toBeLessThan(html.indexOf("Cited results, as printed and formalised"));
    expect(V.realisationsHtml(doc, "/", null, false)).not.toContain("ov-table");
  });
});
