import { describe, expect, test } from "bun:test";
import { EDIT_LINKS_RUNTIME, compactActionsHtml } from "../edit-links.ts";

// The block panel's tray and its References pane (owner, 2026-12-03,
// qou#11022): one icon beside a block opens a panel a third of the window
// wide, with a tray of the block's actions; References lists the sources the
// block cites, each with its bibliography entry and the cited results its
// library copy holds, the block's own first.
const HD = (await import("happy-dom").catch(() => undefined)) as typeof import("happy-dom") | undefined;

const DETAIL = `<!doctype html><html><body><main><h1>Title</h1>
<section class="fa-bib-detail" data-fa-bib-key="k1"><p class="fa-bib-cite">Author (2000). <em>A Book</em>.</p>
<a class="rel" href="../../">All references</a>
<div class="fa-bib-real" data-fa-bib-library="k1-lib" hidden></div></section></main>
<script>(function(){var route="/en/bib/";})();</script></body></html>`;

const REAL = {
  statements: [
    { claim: "k1-lib#theorem:2", kind: "theorem", number: "2", realisations: [] },
    {
      claim: "k1-lib#theorem:1", kind: "theorem", number: "1", name: "Main",
      excerpt: { text: "Every x is y.", truncated: false, layer: "L1" },
      snapshot: { layer: "L1", href: "assets/library/snap/k1.png", page: 3 },
      realisations: [{ layer: "L3", form: "lean", name: "A.b", usedBy: [{ label: "def:x", how: "cites" }] }],
    },
  ],
};

function page(body: string, fetched: Record<string, unknown> = {}) {
  const w = new HD!.Window({ url: "https://example.test/en/doc/" });
  const d = w.document;
  d.body.innerHTML = `<div class="main-content"><div class="fa-block"><p><a id="def:x"></a>` +
    compactActionsHtml({ label: "def:x", source: "folio/p/c/x.md" }) + `</p>${body}</div></div>`;
  d.head.innerHTML = `<script type="application/json" id="fa-edit-cfg">{"repo":"o/r","branch":"b"}</script>`;
  const seen: string[] = [];
  const fetch = (u: string) => {
    seen.push(String(u));
    const v = fetched[String(u)];
    if (v === undefined) return Promise.resolve({ ok: false, status: 404, text: () => Promise.resolve(""), json: () => Promise.resolve(null) });
    return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(typeof v === "string" ? v : JSON.stringify(v)), json: () => Promise.resolve(v) });
  };
  (w as unknown as { fetch: unknown }).fetch = fetch;
  new Function("window", "document", "location", "history", "navigator", "CSS", "fetch", "DOMParser", EDIT_LINKS_RUNTIME)(
    w, d, w.location, w.history, w.navigator, { escape: (s: string) => s.replace(/["\\]/g, "\\$&") }, fetch, w.DOMParser,
  );
  return { w, d, seen, box: d.querySelector(".block-actions")! };
}
const settle = async (w: { happyDOM: { waitUntilComplete(): Promise<void> } }) => {
  for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0));
  await w.happyDOM.waitUntilComplete();
};
const CITE = `<p>See <span class="cite" data-keys="k1 k2">[<a href="../bib/references/k1/">Author 2000</a>]</span>.</p>`;

describe.skipIf(!HD)("block panel: one icon, a tray of the block's actions", () => {
  test("the trigger opens one panel whose tray lists the block's panes and its link and bookmark", () => {
    const { d, box } = page(CITE);
    (box.querySelector(".ba-trigger") as unknown as HTMLElement).click();
    const tabs = Array.from(d.querySelectorAll(".fa-block-panel .bp-tab")).map((t) => t.textContent);
    expect(tabs.some((t) => t!.includes("Improve"))).toBe(true);
    expect(tabs.some((t) => t!.includes("Refs"))).toBe(true);
    // A block with no citation has no References pane.
    const plain = page("<p>No citations.</p>");
    (plain.box.querySelector(".ba-trigger") as unknown as HTMLElement).click();
    expect(Array.from(plain.d.querySelectorAll(".bp-tab")).some((t) => t.textContent!.includes("Refs"))).toBe(false);
  });

  test("a block that cites nothing still links the bibliography when the page has one, and lists the page's other languages", () => {
    const { d, box } = page(`<p>No citations.</p></div><div class="fa-block">${CITE}`);
    const alt = d.createElement("link");
    alt.setAttribute("rel", "alternate");
    alt.setAttribute("hreflang", "fr");
    alt.setAttribute("href", "https://example.test/fr/doc/");
    d.head.append(alt);
    d.documentElement.setAttribute("lang", "en");
    (box.querySelector(".ba-trigger") as unknown as HTMLElement).click();
    const tabs = Array.from(d.querySelectorAll(".bp-tab")) as unknown as HTMLElement[];
    tabs.find((t) => t.textContent!.includes("Refs"))!.click();
    expect(d.querySelector(".bp-body")!.textContent).toContain("This block cites no source.");
    expect(d.querySelector("a.bp-ref-all")!.getAttribute("href")).toBe("https://example.test/en/bib/");
    (Array.from(d.querySelectorAll(".bp-tab")) as unknown as HTMLElement[]).find((t) => t.textContent!.includes("Languages"))!.click();
    expect(d.querySelector(".bp-translations a")!.getAttribute("href")).toBe("https://example.test/fr/doc/#def%3Ax");
  });

  test("References lists each cited key once, and says which have no bibliography page", () => {
    const { d, box } = page(CITE + `<p><span class="cite" data-keys="k1">[<a href="../bib/references/k1/">Author 2000</a>]</span></p>`);
    (box.querySelector(".ba-trigger") as unknown as HTMLElement).click();
    const tab = Array.from(d.querySelectorAll(".bp-tab")).find((t) => t.textContent!.includes("Refs")) as unknown as HTMLElement;
    tab.click();
    const refs = Array.from(d.querySelectorAll(".bp-ref"));
    expect(refs).toHaveLength(2);
    expect(refs[0]!.querySelector(".bp-ref-own")!.getAttribute("href")).toBe("https://example.test/en/bib/references/k1/");
    expect(refs[1]!.textContent).toContain("not in the bibliography");
    // "Open full page" goes to the one published entry.
    expect(d.querySelector(".bp-page")!.getAttribute("href")).toBe("https://example.test/en/bib/references/k1/");
  });

  test("opening a source shows its entry, its links rebased, and the block's own cited result first with its snapshot", async () => {
    const { w, d, box, seen } = page(CITE, {
      "https://example.test/en/bib/references/k1/": DETAIL,
      "https://example.test/assets/library/realisations/k1-lib.json": REAL,
    });
    (box.querySelector(".ba-trigger") as unknown as HTMLElement).click();
    (Array.from(d.querySelectorAll(".bp-tab")).find((t) => t.textContent!.includes("Refs")) as unknown as HTMLElement).click();
    const det = d.querySelector(".bp-ref") as unknown as HTMLDetailsElement;
    det.open = true;
    det.dispatchEvent(new w.Event("toggle") as unknown as Event);
    await settle(w as never);
    expect(seen).toContain("https://example.test/assets/library/realisations/k1-lib.json");
    const body = det.querySelector(".bp-ref-body")!;
    expect(body.querySelector(".fa-bib-cite")!.textContent).toContain("A Book");
    expect(body.querySelector("a.rel")!.getAttribute("href")).toBe("https://example.test/en/bib/");
    const real = body.querySelector(".fa-bib-real")!;
    expect(real.innerHTML.indexOf("The results this block relies on")).toBeLessThan(real.innerHTML.indexOf("Main"));
    expect(real.querySelector("img")!.getAttribute("src")).toBe("https://example.test/assets/library/snap/k1.png");
    // The other statement is behind a closed disclosure.
    expect(real.querySelector("details.bp-ref-more")!.textContent).toContain("Theorem 2");
  });
});
