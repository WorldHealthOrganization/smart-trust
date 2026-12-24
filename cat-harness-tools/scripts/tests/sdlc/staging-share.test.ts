/**
 * staging-share: a preview keeps only what differs from the live site.
 * Owner, 2026-10-31: "if asset not changed in staging then link to main asset".
 */
import { describe, test, expect } from "bun:test";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { FRAGMENT } from "../../staging-banner.ts";
import { applyShare, borrowedFromLive, ensureShare404, keptBreakdown, MAX_PREVIEW_STORED_BYTES, normaliseLiveHtml, normalisePreviewHtml, NOT_FOUND_HTML, planShare, sameAsLive, SHARE_404_SCRIPT, sharePreview, workerSource } from "../../staging-share.ts";

const LIVE = `<html><head>
<link rel="canonical" href="https://x/a.html">
<meta name="fa-staging" content=""><meta name="fa-search-index" content=""><title>API</title></head><body class="c"><p>same</p></body></html>`;
const PREVIEW = `<html><head>
<meta name="fa-staging" content="preview"><meta name="fa-search-index" content="published"><title>API (staging: s1)</title></head><body class="c">${FRAGMENT}<p>same</p></body></html>`;

function tree(files: Record<string, string>): string {
  const d = mkdtempSync(join(tmpdir(), "share-"));
  for (const [p, c] of Object.entries(files)) {
    mkdirSync(join(d, p, ".."), { recursive: true });
    writeFileSync(join(d, p), c);
  }
  return d;
}

describe("what counts as the live site's copy", () => {
  test("a page that differs only by the per-preview edits is shared", () => {
    expect(normalisePreviewHtml(PREVIEW, "s1")).toBe(normaliseLiveHtml(LIVE));
    expect(sameAsLive("a.html", Buffer.from(PREVIEW), Buffer.from(LIVE), "s1")).toBe(true);
  });
  test("a page whose content differs is kept", () => {
    const changed = PREVIEW.replace("<p>same</p>", "<p>changed</p>");
    expect(sameAsLive("a.html", Buffer.from(changed), Buffer.from(LIVE), "s1")).toBe(false);
  });
  test("a non-HTML file is shared only byte for byte", () => {
    expect(sameAsLive("x.css", Buffer.from("a{}"), Buffer.from("a{}"), "s1")).toBe(true);
    expect(sameAsLive("x.css", Buffer.from("a{} "), Buffer.from("a{}"), "s1")).toBe(false);
  });
  test("the preview's own facts are never shared", () => {
    expect(sameAsLive("staging.json", Buffer.from("{}"), Buffer.from("{}"), "s1")).toBe(false);
    expect(sameAsLive("index.html", Buffer.from(PREVIEW), Buffer.from(LIVE), "s1")).toBe(false);
    expect(sameAsLive("en/index.html", Buffer.from(PREVIEW), Buffer.from(LIVE), "s1")).toBe(true);
  });
});

describe("the plan", () => {
  test("shares what matches, keeps what differs or is new", () => {
    const root = tree({ "a.html": LIVE, "x.css": "a{}", "y.css": "b{}" });
    const preview = tree({ "a.html": PREVIEW, "x.css": "a{}", "y.css": "b{ }", "new.html": "<p>n</p>" });
    const plan = planShare(root, preview, "s1");
    expect(plan.shared.sort()).toEqual(["a.html", "x.css"]);
    expect(plan.kept).toBe(2);
  });
});

describe("the fallback", () => {
  test("the worker marks a live page as the preview's", () => {
    const src = workerSource("published");
    expect(src).toContain(JSON.stringify(FRAGMENT));
    expect(src).toContain('var SEARCH="published"');
  });
  test("the root 404 names no preview", () => {
    expect(NOT_FOUND_HTML).not.toMatch(/STAGING\/[a-z0-9-]+\//i);
    expect(NOT_FOUND_HTML).toContain("staging-sw.js");
  });
});

describe("a publisher applies the share (qou-uipv)", () => {
  test("applying removes the shared files and writes the worker and shared.json", () => {
    const root = tree({ "a.html": LIVE, "x.css": "a{}" });
    const preview = tree({ "index.html": PREVIEW, "a.html": PREVIEW, "x.css": "a{}", "new.html": "<p>n</p>" });
    const r = applyShare(root, preview, "s1");
    expect(r.shared.sort()).toEqual(["a.html", "x.css"]);
    expect(existsSync(join(preview, "a.html"))).toBe(false);
    expect(existsSync(join(preview, "new.html"))).toBe(true);
    expect(readFileSync(join(preview, "staging-sw.js"), "utf-8")).toContain("self.registration.scope");
    expect(JSON.parse(readFileSync(join(preview, "shared.json"), "utf-8"))).toEqual({ version: 1, shared: 2, kept: 2 });
    expect(r.keptBytes).toBeGreaterThan(0);
  });
  test("a preview that still stores more than the cap is refused", () => {
    const big = "x".repeat(1024);
    const root = tree({});
    const preview = tree({ "big.bin": big });
    expect(MAX_PREVIEW_STORED_BYTES).toBeLessThan(1024 ** 3);
    expect(() => sharePreview(root, preview, "s1", () => {})).not.toThrow();
    const huge = tree({});
    writeFileSync(join(huge, "huge.bin"), Buffer.alloc(MAX_PREVIEW_STORED_BYTES + 1));
    expect(() => sharePreview(root, huge, "s1", () => {})).toThrow(/not deployed/);
  });
  test("site-wide aggregates are taken from the live site even when they differ", () => {
    const root = tree({ "assets/js/search/manifest.json": "{\"a\":1}", "p/i18n/fr/blocks/1.json": "old", "en/p/index.hydrated.html": "<p>old</p>" });
    const preview = tree({
      "assets/js/search/manifest.json": "{\"a\":2}", "assets/js/search/scope.json": "[]", "assets/js/search-data.json": "{}",
      "p/i18n/fr/blocks/1.json": "new", "en/p/index.hydrated.html": "<p>new</p>", "en/p/ch1/index.html": "<p>changed</p>",
    });
    const r = applyShare(root, preview, "s1");
    expect(r.shared.sort()).toEqual(["assets/js/search-data.json", "assets/js/search/manifest.json", "assets/js/search/scope.json", "en/p/index.hydrated.html", "p/i18n/fr/blocks/1.json"]);
    expect(existsSync(join(preview, "en/p/ch1/index.html"))).toBe(true);
    expect(borrowedFromLive("index.html")).toBe(false);
    expect(borrowedFromLive("en/p/index.html")).toBe(false);
  });
  test("the log says where the kept bytes are, largest first", () => {
    const preview = tree({ "en/papers/a.pdf": "x".repeat(3000), "en/papers/b.pdf": "x".repeat(10), "assets/s.json": "{}" });
    const lines: string[] = [];
    sharePreview(tree({}), preview, "s1", (l) => lines.push(l));
    const rows = keptBreakdown(preview);
    expect(rows[0]).toMatch(/^under en\/papers\/: 2 file\(s\)/);
    expect(rows.some((r) => r.startsWith("type .pdf: 2 file(s)"))).toBe(true);
    expect(lines.filter((l) => l.startsWith("  kept ")).length).toBe(rows.length);
  });
  test("the live 404 page gains the worker bootstrap once, and keeps its own text", () => {
    const own = tree({ "404.html": "<html><body><h1>Lost</h1></body></html>" });
    expect(ensureShare404(own)).toBe("injected");
    const html = readFileSync(join(own, "404.html"), "utf-8");
    expect(html).toContain("<h1>Lost</h1>");
    expect(html).toContain(SHARE_404_SCRIPT);
    expect(html.indexOf(SHARE_404_SCRIPT)).toBeLessThan(html.indexOf("</body>"));
    expect(ensureShare404(own)).toBe("already");
    const none = tree({});
    expect(ensureShare404(none)).toBe("written");
    expect(readFileSync(join(none, "404.html"), "utf-8")).toBe(NOT_FOUND_HTML);
  });
  test("the bootstrap does nothing off a preview path, and registers the preview's worker on one", () => {
    expect(SHARE_404_SCRIPT).toContain("if(!m)return;");
    expect(SHARE_404_SCRIPT).toContain("root+'staging-sw.js',{scope:root}");
    expect(SHARE_404_SCRIPT).not.toMatch(/(?:branches|STAGING)\/[a-z0-9-]+\//i);
  });
});
