/**
 * The shared page layout (`page-layout.ts`): one stylesheet and one script
 * every standalone page beside the rail links, instead of a copy per
 * generator. Owner, 2026-10-15: *"please consolidate behaviours/appearance"*.
 */
import { describe, expect, it } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  DRAFT_BANNER_JS_FILE,
  DRAFT_BANNER_JS_SOURCE,
  DRAFT_BANNER_NOSCRIPT_CSS_FILE,
  DRAFT_BANNER_NOSCRIPT_CSS_SOURCE,
  PAGE_BAR_CLASS,
  PAGE_LAYOUT_CSS_FILE,
  PAGE_LAYOUT_CSS_SOURCE,
  PAGE_LAYOUT_JS_FILE,
  PAGE_LAYOUT_JS_SOURCE,
  PAGE_LAYOUT_MARK,
  PAGE_MAIN_CLASS,
  draftBannerNoscript,
  pageLayoutTags,
  withPageLayout,
  writePageLayout,
} from "../../page-layout.ts";
import { thinPageHtml } from "../../thin-page.ts";

const css = readFileSync(PAGE_LAYOUT_CSS_SOURCE, "utf-8");
const js = readFileSync(PAGE_LAYOUT_JS_SOURCE, "utf-8");
/** The declarations of the first rule whose selector is exactly `sel` (outside any @media unless `inMedia`). */
const rule = (sel: string, src = css): string => new RegExp(`(?:^|[}\\n])${sel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\{([^}]*)\\}`).exec(src)?.[1] ?? "";

describe("page-layout.css", () => {
  it("is full width: the content column has no cap and no centring margin", () => {
    const main = rule(`.${PAGE_MAIN_CLASS}`);
    expect(main).toContain("max-width:none");
    expect(main).toContain("margin:0");
    expect(main).not.toMatch(/margin:[^;]*auto/);
    expect(css).not.toMatch(/max-width:\s*\d+(\.\d+)?rem\s*[;}]/);
  });

  it("makes the bar sticky at the top, as folio-assistant's band is, only where the screen can spare it", () => {
    const wide = /@media \(min-width:50rem\)\{([\s\S]*?)\n\}/.exec(css)?.[1] ?? "";
    expect(wide).toContain(`.${PAGE_BAR_CLASS}{position:sticky;top:var(--fa-staging-offset,0px)}`);
    expect(rule(`.${PAGE_BAR_CLASS}`)).not.toContain("position:sticky");
    // The bar is the band the Folio tab sits on, so docs-ui's bare strip is not drawn over it.
    expect(wide).toContain(".fa-glass-band:not([data-fa-band-tools]){display:none!important}");
  });

  it("lands anchors below the stuck bar, from the height the script measures", () => {
    // A margin on the content, never a padding on the root, which would scroll the page whenever a control IN the bar takes focus (docs-ui #2201).
    expect(rule(":root:has(.fa-page-bar)")).toBe("scroll-padding-top:0!important");
    expect(rule(".fa-page-main,.fa-page-main *")).toBe("scroll-margin-top:calc(var(--fa-staging-offset,0px) + var(--fa-page-bar-h,0px) + .5rem)");
    expect(js).toContain('"--fa-page-bar-h"');
    // On a just-the-docs page too (column `.main-content`), over its own shorter `.fa-doc :target{4rem}` (owner, 2026-10-31, dth-pc "Zambia").
    expect(rule(":root:has(.fa-page-bar) :is(.fa-page-main,.main-content) *")).toBe("scroll-margin-top:calc(var(--fa-staging-offset,0px) + var(--fa-page-bar-h,0px) + .5rem)");
  });

  it("styles nothing a page did not opt into but the body's margin", () => {
    // Every selector names the bar, the column, the footer, the root or the body.
    const selectors = css
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/@media[^{]*\{/g, "")
      .split("}")
      .map((r) => r.split("{")[0]!.trim())
      .filter(Boolean);
    // The one exception is the rail's own scrolling (`:root .fa-nav`), which every railed page needs and asserts below.
    for (const s of selectors) expect(s).toMatch(/^(:root(?! \.)|:root \.fa-nav\b|body\b|\.fa-page-|body:has\(\.fa-page-)/);
    expect(rule("body")).toBe("margin:0");
  });

  it("makes the rail its own scroller, so a wheel or touch over it never scrolls the page (owner, 2026-11-17)", () => {
    expect(rule(":root .fa-nav")).toBe("overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain");
    expect(rule(":root .fa-nav :is(.fa-nav-graphs,.fa-nav-pop)")).toBe("overscroll-behavior:contain");
  });

  it("knows nothing of FHIR, an IG or WHO", () => {
    for (const src of [css, js]) expect(src).not.toMatch(/\b(fhir|WHO|smart\.who|implementation guide|\.ig-|\.iga)\b/i);
  });
});

describe("page-layout.js", () => {
  it("runs once, and puts back what a page drawn after load loses: the hash, and the scroll on back or reload", () => {
    expect(js).toContain(`root.hasAttribute("${PAGE_LAYOUT_MARK}")`);
    expect(js).toContain("MutationObserver");
    expect(js).toContain("function rejumpHash()");
    expect(js).toContain('"back_forward"');
    expect(js).toContain('"reload"');
    expect(js).toContain('"pagehide"');
    // It gives way to the reader.
    expect(js).toMatch(/if \(reader \|\|/);
  });

  it("jumps instantly, never with the theme's smooth scroll, which chased a page still drawing (dth-hrh, 2026-10-31)", () => {
    expect(js).toContain('s.scrollBehavior = "auto"');
    // Every jump it makes goes through that.
    expect(js.match(/scrollIntoView\(|scrollTo\(/g)?.length).toBe(js.match(/instantly\(function \(\) \{ (t\.scrollIntoView|window\.scrollTo)\(/g)?.length);
  });

  it("re-places a full-width bar when the rail opens: body's border box, the rail, and the padding transition (owner, 2026-10-15)", () => {
    // A body whose max-width fixes its content box does not resize when the
    // open rail widens its padding, so the content box alone is not enough.
    expect(js).toContain('observe(document.body, { box: "border-box" })');
    expect(js).toMatch(/querySelector\("nav\.fa-nav"\)[\s\S]*new ResizeObserver\(queueBleed\)\.observe\(rail\)/);
    expect(js).toContain('"transitionend"');
  });
});

// happy-dom is in the platform's tree (a transitive dependency), not this
// layer's own: without it the breadcrumb's DOM test skips.
const HD = (await import("happy-dom").catch(() => undefined)) as typeof import("happy-dom") | undefined;

describe.skipIf(!HD)("page-layout.js: the breadcrumb under a document's title (owner, 2026-12-15)", () => {
  /** A document page: the bar naming the document, its contents card, and where each target sits; `top` moves them as the reader scrolls. */
  function page(withDoc = true) {
    const w = new HD!.Window({ url: "https://example.test/doc/" });
    const d = w.document;
    d.body.innerHTML =
      `<div class="fa-page-bar">` +
      (withDoc ? `<a class="fa-page-bar-doc" href="#top">Paper</a>` : `<a class="fa-page-bar-home" href="./">Site</a>`) +
      `</div><main class="fa-page-main">` +
      `<nav class="fa-contents" aria-label="Contents"><details class="fa-contents-card" open><summary class="fa-contents-title"><strong>Contents</strong></summary><ol>` +
      `<li><details class="fa-contents-sub"><summary><a href="#v1">Vol 1 Foundations</a></summary><ol>` +
      `<li><details class="fa-contents-sub"><summary><a href="#c2">Chapter 2 Models of QU</a></summary><ol><li><a href="#s1">The Hecke model at <code id="m">q</code></a></li></ol></details></li>` +
      `</ol></details></li>` +
      `<li><a href="#v2">Vol 2 Structural Mechanics</a></li>` +
      `</ol><details class="fa-contents-more"><summary class="fa-contents-title"><strong>Figures</strong> (1)</summary><ol><li><a href="#f1">Figure 1</a></li></ol></details></details></nav>` +
      `<p><a id="v1"></a></p><h2>Vol 1</h2><p><a id="c2"></a></p><h3>Chapter 2</h3><h4 id="s1">The Hecke model</h4><p id="f1">fig</p>` +
      `</main>`;
    const at: Record<string, number> = { v1: 100, c2: 300, s1: 500, f1: 600 };
    let scroll = 0;
    const rect = (top: number) => ({ top, bottom: top + 20, left: 0, right: 100, width: 100, height: 20, x: 0, y: top });
    const E = w.Element.prototype as unknown as { getBoundingClientRect: () => unknown; getClientRects: () => unknown };
    E.getBoundingClientRect = function (this: { id: string; className: string }) {
      return this.className.includes("fa-page-bar") && !this.className.includes("crumb") ? rect(0) : rect((at[this.id] ?? 0) - scroll);
    };
    E.getClientRects = () => [rect(0)];
    new Function("window", "document", "setTimeout", js)(w, d, w.setTimeout.bind(w));
    const trail = () => [...d.querySelectorAll(".fa-page-crumb li a")].map((a) => a.textContent);
    const to = async (y: number) => {
      scroll = y;
      w.dispatchEvent(new w.Event("scroll"));
      await w.happyDOM.waitUntilComplete();
    };
    return { w, d, trail, to };
  }

  it("names the volume, chapter and section at the top of the view, and follows the reader as they scroll", async () => {
    const { d, trail, to } = page();
    const nav = d.querySelector(".fa-page-bar > nav.fa-page-crumb")!;
    expect(nav.getAttribute("aria-label")).toBeTruthy();
    // Above the first volume: the row is there, empty.
    expect(trail()).toEqual([]);
    await to(250);
    expect(trail()).toEqual(["Vol 1 Foundations"]);
    await to(450);
    expect(trail()).toEqual(["Vol 1 Foundations", "Chapter 2 Models of QU"]);
    await to(495);
    expect(trail()).toEqual(["Vol 1 Foundations", "Chapter 2 Models of QU", "The Hecke model at q"]);
    // The last step is the current one; each step is a link to its place; the copied math keeps no id.
    const links = [...d.querySelectorAll(".fa-page-crumb a")];
    expect(links.map((a) => a.getAttribute("href"))).toEqual(["#v1", "#c2", "#s1"]);
    expect(links[2]!.getAttribute("aria-current")).toBe("location");
    expect(links[0]!.hasAttribute("aria-current")).toBe(false);
    expect(d.querySelectorAll("#m").length).toBe(1);
    // A target not yet drawn (a lazy page's later chapter) is skipped, not a stop; the figures list is not the document's shape.
    await to(10000);
    expect(trail()).toEqual(["Vol 1 Foundations", "Chapter 2 Models of QU", "The Hecke model at q"]);
    // Scrolling back up takes it back.
    await to(0);
    expect(trail()).toEqual([]);
  });

  it("is drawn only on a document's page: a bar naming the document, over a page with its own contents", () => {
    expect(page(false).d.querySelector(".fa-page-crumb")).toBeNull();
  });

  it("keeps its row while empty, in the bar's own colours, and is not drawn where the bar scrolls away", () => {
    expect(rule(".fa-page-crumb")).toContain("min-height:1.5em");
    expect(rule(".fa-page-crumb a")).toContain("color:inherit");
    expect(css).toContain("@media (max-width:49.99rem){.fa-page-crumb{display:none}}");
    expect(rule(".fa-page-crumb a:focus-visible")).toContain("outline:2px solid currentColor");
  });
});

describe("tags, stamping and writing", () => {
  it("links the layout and the DRAFT banner relative to the site root, marked so they are written once", () => {
    expect(pageLayoutTags("../")).toBe(
      `<link rel="stylesheet" href="../${PAGE_LAYOUT_CSS_FILE}" ${PAGE_LAYOUT_MARK}><script src="../${PAGE_LAYOUT_JS_FILE}" defer ${PAGE_LAYOUT_MARK}></script>` +
        `<script src="../${DRAFT_BANNER_JS_FILE}" defer ${PAGE_LAYOUT_MARK}></script><noscript data-fa-draft-noscript><link rel="stylesheet" href="../${DRAFT_BANNER_NOSCRIPT_CSS_FILE}"></noscript>`,
    );
    const page = "<html><head><title>x</title></head><body></body></html>";
    const once = withPageLayout(page, "");
    expect(once).toContain(`href="${PAGE_LAYOUT_CSS_FILE}"`);
    expect(once.indexOf(PAGE_LAYOUT_MARK)).toBeLessThan(once.indexOf("</head>"));
    expect(withPageLayout(once, "")).toBe(once);
    expect(withPageLayout("<p>no head</p>", "")).toBe("<p>no head</p>");
  });

  it("thinPageHtml links the layout when asked, before the page's own stylesheet, and not otherwise", () => {
    const base = { title: "t", jsonld: "n.jsonld", script: "s.js", configId: "c", config: {}, body: `<main class="${PAGE_MAIN_CLASS}"></main>` };
    expect(thinPageHtml(base)).not.toContain(PAGE_LAYOUT_MARK);
    const html = thinPageHtml({ ...base, layout: "../", stylesheet: "../own.css" });
    expect(html).toContain(`href="../${PAGE_LAYOUT_CSS_FILE}"`);
    expect(html.indexOf(PAGE_LAYOUT_CSS_FILE)).toBeLessThan(html.indexOf("own.css"));
  });

  it("writes the four files, and leaves bytes that already match alone", () => {
    const dir = mkdtempSync(join(tmpdir(), "page-layout-"));
    try {
      expect(writePageLayout(dir)).toEqual([PAGE_LAYOUT_CSS_FILE, PAGE_LAYOUT_JS_FILE, DRAFT_BANNER_JS_FILE, DRAFT_BANNER_NOSCRIPT_CSS_FILE]);
      expect(readFileSync(join(dir, DRAFT_BANNER_NOSCRIPT_CSS_FILE), "utf-8")).toBe(readFileSync(DRAFT_BANNER_NOSCRIPT_CSS_SOURCE, "utf-8"));
      expect(readFileSync(join(dir, DRAFT_BANNER_JS_FILE), "utf-8")).toBe(readFileSync(DRAFT_BANNER_JS_SOURCE, "utf-8"));
      expect(readFileSync(join(dir, PAGE_LAYOUT_CSS_FILE), "utf-8")).toBe(css);
      expect(writePageLayout(dir)).toEqual([]);
      writeFileSync(join(dir, PAGE_LAYOUT_JS_FILE), "stale");
      expect(writePageLayout(dir)).toEqual([PAGE_LAYOUT_JS_FILE]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("draft-banner.js (owner, 2026-11-17: DRAFT everywhere but the official host)", () => {
  const banner = readFileSync(DRAFT_BANNER_JS_SOURCE, "utf-8");
  it("decides from the host at load, against one official host, by exact match", () => {
    expect(banner).toContain('var OFFICIAL_HOSTS = ["smart.who.int"];');
    expect(banner).toContain("window.location.hostname");
    expect(banner).toContain("OFFICIAL_HOSTS.indexOf(host) >= 0");
  });
  it("builds no markup from a string", () => {
    expect(banner).not.toMatch(/innerHTML|insertAdjacentHTML|document\.write/);
  });
  it("says DRAFT with no script, since a page that cannot read its host cannot tell it is official", () => {
    expect(draftBannerNoscript("../")).toBe(`<noscript data-fa-draft-noscript><link rel="stylesheet" href="../${DRAFT_BANNER_NOSCRIPT_CSS_FILE}"></noscript>`);
    expect(readFileSync(DRAFT_BANNER_NOSCRIPT_CSS_SOURCE, "utf-8")).toMatch(/body::before \{\s*content: "DRAFT /);
  });
  it("puts no inline <style> in a page, so a thin page stays a shell of links", () => {
    expect(pageLayoutTags("")).not.toContain("<style");
  });
});
