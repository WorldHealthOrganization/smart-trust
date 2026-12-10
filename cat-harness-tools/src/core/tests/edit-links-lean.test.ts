import { describe, expect, test } from "bun:test";
import { EDIT_LINKS_RUNTIME, compactActionsHtml, leanDataAttrs } from "../edit-links.ts";

// happy-dom is in the platform's tree (a transitive dependency), not this
// layer's own: without it the DOM tests skip and the attribute test still runs.
const HD = (await import("happy-dom").catch(() => undefined)) as typeof import("happy-dom") | undefined;

/** A page with one block, run through the runtime in happy-dom. */
function page(lean?: Parameters<typeof leanDataAttrs>[0]) {
  const w = new HD!.Window({ url: "https://example.test/doc/" });
  const d = w.document;
  d.body.innerHTML =
    `<div class="main-content"><a id="def:x"></a>` +
    compactActionsHtml({ label: "def:x", source: "folio/p/c/x.md", ...(lean ? { lean } : {}) }) +
    `<p>Text</p></div>`;
  d.head.innerHTML = `<script type="application/json" id="fa-edit-cfg">{"repo":"o/r","branch":"b"}</script>`;
  new Function("window", "document", "location", "history", "navigator", "CSS", EDIT_LINKS_RUNTIME)(
    w, d, w.location, w.history, w.navigator, { escape: (s: string) => s.replace(/["\\]/g, "\\$&") },
  );
  return { w, d, box: d.querySelector(".block-actions")! };
}

describe("∀ Lean icon in the block gutter (owner, 2026-11-19)", () => {
  test("the box carries the Lean facts as data attributes, and none without a declaration", () => {
    expect(leanDataAttrs(undefined)).toBe("");
    const a = leanDataAttrs({ decl: "A.b", status: "compiled", source: "https://x/y.lean#L3", docs: "../lean/A.html#A.b" });
    expect(a).toContain('data-lean="A.b"');
    expect(a).toContain('data-lean-status="compiled"');
    expect(a).toContain('data-lean-src="https://x/y.lean#L3"');
    expect(a).toContain('data-lean-doc="../lean/A.html#A.b"');
    expect(a).not.toContain("data-lean-node");
  });

  test("the declaration's KG node and its renderer are carried together, or not at all", () => {
    const a = leanDataAttrs({ decl: "A.b", node: "../lean/data/d/A.b.jsonld", module: "../lean/data/m/A.jsonld", render: "../lean/lean-decl.js", css: "../lean/style.css" });
    expect(a).toContain('data-lean-node="../lean/data/d/A.b.jsonld"');
    expect(a).toContain('data-lean-render="../lean/lean-decl.js"');
    expect(a).toContain('data-lean-mod="../lean/data/m/A.jsonld"');
    expect(a).toContain('data-lean-css="../lean/style.css"');
    expect(leanDataAttrs({ decl: "A.b", node: "../lean/data/d/A.b.jsonld", module: "m", css: "c" })).not.toContain("data-lean-");
  });

});

describe.skipIf(!HD)("∀ Lean icon: the runtime, in happy-dom", () => {
  test("a block with a declaration gets a ∀ in its box; the 📣 stays the one trigger", () => {
    const { box } = page({ decl: "A.b", status: "drafted", source: "https://x/y.lean#L3" });
    const lean = box.querySelector(":scope > .ba-lean") as unknown as HTMLElement;
    expect(lean).not.toBeNull();
    expect(lean.textContent).toBe("\u2200");
    expect(lean.dataset.pane).toBe("lean");
    expect(lean.dataset.status).toBe("drafted");
    // The 📣 is still the trigger and counts nothing from the ∀.
    const trigger = box.querySelector(":scope > .ba-trigger") as unknown as HTMLElement;
    expect(trigger.dataset.pane).toBe("edit");
    expect(trigger.querySelector(".ba-n")).toBeNull();
  });

  test("a block without one has no ∀", () => {
    const { box } = page();
    expect(box.querySelector(".ba-lean")).toBeNull();
  });

  test("the one 📣 panel holds the Lean section: declaration, status and both links (owner, 2026-12-04)", () => {
    const { d, box } = page({ decl: "A.b", status: "compiled", source: "https://x/y.lean#L3", docs: "../lean/A.html#A.b" });
    // Only the trigger shows beside the block: the ∀ is condensed into it.
    expect((box.querySelector(":scope > .ba-lean") as unknown as HTMLElement).classList.contains("ba-trigger")).toBe(false);
    (box.querySelector(":scope > .ba-trigger") as unknown as HTMLElement).click();
    const panel = d.querySelector(".fa-block-panel")!;
    expect(panel.classList.contains("open")).toBe(true);
    // One panel with a tray (qou#11022): the Lean formalisation is its ∀ tab.
    (Array.from(panel.querySelectorAll(".bp-tab")).find((t) => t.textContent!.includes("Lean")) as unknown as HTMLElement).click();
    expect(panel.querySelector('.bp-tab[aria-selected="true"]')!.textContent).toContain("Lean");
    expect(panel.querySelector(".bp-where")!.textContent).toContain("Lean formalisation");
    expect(panel.querySelector(".bp-lean-decl")!.textContent).toBe("A.b");
    expect(panel.querySelector(".bp-lean-status")!.textContent).toContain("Compiled");
    const hrefs = Array.from(panel.querySelectorAll("a.bp-lean-link")).map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual(["../lean/A.html#A.b", "https://x/y.lean#L3"]);
  });

  test("with a KG node, the ∀ panel draws the rendered declaration through the render's own script", () => {
    const { w, d, box } = page({ decl: "A.b", status: "compiled", docs: "../lean/d/A.b/", node: "../lean/data/d/A.b.jsonld", module: "../lean/data/m/A.jsonld", render: "../lean/lean-decl.js", css: "../lean/style.css" });
    const calls: Array<{ holder: unknown; o: unknown }> = [];
    (w as unknown as { faLeanDecl: unknown }).faLeanDecl = { render: (holder: unknown, o: unknown) => calls.push({ holder, o }) };
    (box.querySelector(".ba-lean") as unknown as HTMLElement).click();
    const holder = d.querySelector(".fa-block-panel .bp-lean-node");
    expect(holder).not.toBeNull();
    expect(calls).toHaveLength(1);
    expect(calls[0]!.holder).toBe(holder);
    expect(calls[0]!.o).toEqual({ node: "https://example.test/lean/data/d/A.b.jsonld", fallback: { module: "https://example.test/lean/data/m/A.jsonld", name: "A.b" }, compact: true });
    expect(d.querySelector('link[rel="stylesheet"][href="https://example.test/lean/style.css"]')).not.toBeNull();
    // The links stay below it.
    expect(Array.from(d.querySelectorAll(".fa-block-panel a.bp-lean-link")).map((a) => a.getAttribute("href"))).toEqual(["../lean/d/A.b/"]);
  });

  test("without the renderer on the page, the panel loads the render's script", () => {
    const { d, box } = page({ decl: "A.b", node: "../lean/data/d/A.b.jsonld", render: "../lean/lean-decl.js" });
    (box.querySelector(".ba-lean") as unknown as HTMLElement).click();
    expect(d.querySelector('script[src="https://example.test/lean/lean-decl.js"]')).not.toBeNull();
    // Loading, or (happy-dom fetches nothing) the failure, naming where it tried.
    expect(d.querySelector(".fa-block-panel .bp-lean-node")!.textContent).toMatch(/Loading the rendered declaration|could not be loaded from https:\/\/example\.test\/lean\/lean-decl\.js/);
  });

  test("a declaration the rendered docs do not list shows only its source", () => {
    const { d, box } = page({ decl: "A.b", source: "https://x/y.lean#L3" });
    (box.querySelector(".ba-lean") as unknown as HTMLElement).click();
    const hrefs = Array.from(d.querySelectorAll(".fa-block-panel a.bp-lean-link")).map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual(["https://x/y.lean#L3"]);
  });
});
