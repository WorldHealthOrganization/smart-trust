/**
 * The PDF view panel over several copies of one PDF, tried in order as
 * mirrors (owner, 2026-11-28: "reader should treat like mirrors w/ failovers
 * (give info to use on loading and available sources if failed)").
 */
import { describe, expect, test } from "bun:test";

import { embedMirrors } from "../../pdf-viewer.ts";
import { OPEN_PDF_MIRROR_PREFIXES, openPdfMirrors } from "../../lib/library-source.ts";
import { notHeldHtml } from "../../gen-library-viz.ts";

describe("open-access PDF mirrors", () => {
  test("an arXiv id gives the arXiv PDF, then arXiv's export mirror; no id gives none", () => {
    expect(openPdfMirrors({ arxiv: "hep-th/9408113v2" }).map((m) => m.src)).toEqual([
      "https://arxiv.org/pdf/hep-th/9408113v2",
      "https://export.arxiv.org/pdf/hep-th/9408113v2",
    ]);
    expect(openPdfMirrors({ arxiv: "2202.03067v4" })).toHaveLength(2);
    expect(openPdfMirrors({ arxiv: "not an id" })).toEqual([]);
    expect(openPdfMirrors({})).toEqual([]);
    // The site build allows these prefixes in the viewer; a mirror outside them would be refused.
    for (const m of openPdfMirrors({ arxiv: "2202.03067v4" })) expect(OPEN_PDF_MIRROR_PREFIXES.some((p) => m.src.startsWith(p))).toBe(true);
  });

  test("the embed lists every copy, probes them in order on open, and says which is loading and why one failed", () => {
    const html = embedMirrors({ mirrors: openPdfMirrors({ arxiv: "2202.03067v4" }), title: "x.pdf", route: { viewer: "../v/viewer.html" } });
    expect(html).toContain('src="about:blank"');
    expect(html).toContain("data-mirrors=");
    expect(html).toContain("Loading from ");
    expect(html).toContain("None of the ");
    expect(html).toContain('d.addEventListener("toggle"');
    expect(html).toContain('href="https://arxiv.org/pdf/2202.03067v4"');
    expect(html).toContain('href="https://export.arxiv.org/pdf/2202.03067v4"');
  });

  test("one copy is the plain embed; none is nothing", () => {
    expect(embedMirrors({ mirrors: [{ src: "a.pdf", label: "held" }], title: "a", route: { viewer: "v" } })).toContain('data-src="a.pdf"');
    expect(embedMirrors({ mirrors: [], title: "a", route: { viewer: "v" } })).toBe("");
  });

  test("an entry not held, with open-access copies, gets a CLOSED view panel; without them, the links out", () => {
    const open = notHeldHtml({ file: "x.pdf", elsewhere: [], mirrors: openPdfMirrors({ arxiv: "2202.03067v4" }), viewer: "../v/viewer.html" });
    expect(open).toMatch(/<details>\s*<summary>View <strong>x\.pdf<\/strong>/);
    expect(open).not.toContain("<details open");
    const out = notHeldHtml({ file: "x.pdf", elsewhere: [{ label: "doi:10.1/x", href: "https://doi.org/10.1/x" }] });
    expect(out).toContain("is not held on this site");
    expect(out).not.toContain("<details>");
  });
});
