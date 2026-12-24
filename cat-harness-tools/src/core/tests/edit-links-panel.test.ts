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

function page(body: string, fetched: Record<string, unknown> = {}, cfg: Record<string, unknown> = { repo: "o/r", branch: "b" }) {
  const w = new HD!.Window({ url: "https://example.test/en/doc/" });
  const d = w.document;
  d.body.innerHTML = `<div class="main-content"><div class="fa-block"><p><a id="def:x"></a>` +
    compactActionsHtml({ label: "def:x", source: "folio/p/c/x.md" }) + `</p>${body}</div></div>`;
  d.head.innerHTML = `<script type="application/json" id="fa-edit-cfg">${JSON.stringify(cfg)}</script>`;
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

  test("a block that cites a source gets a book badge under the ⋮, which opens References (owner, 2026-12-15)", () => {
    const { d, box } = page(CITE);
    const b = box.querySelector(":scope > .ba-refs") as unknown as HTMLElement;
    expect(b).not.toBeNull();
    expect(b.getAttribute("aria-label")).toBe("References: the 2 sources this block cites");
    expect(b.querySelector("svg")).not.toBeNull();
    expect(b.classList.contains("ba-trigger")).toBe(false);
    b.click();
    expect(d.querySelector(".fa-block-panel .bp-tab[aria-selected=true], .fa-block-panel .bp-tab.on")?.textContent ?? d.querySelector(".fa-block-panel")!.textContent).toContain("Refs");
  });

  test("a block that cites nothing has no book badge", () => {
    const { box } = page(`<p>No citation.</p>`);
    expect(box.querySelector(":scope > .ba-refs")).toBeNull();
  });

  test("reopening the panel keeps ONE suggest link (owner, 2026-12-11: \"why two suggest a change?\")", async () => {
    const { w, d, box } = page("<p>No citations.</p>");
    const trigger = box.querySelector(".ba-trigger") as unknown as HTMLElement;
    for (let i = 0; i < 3; i++) {
      trigger.click();
      await settle(w);
      (d.querySelector(".fa-block-panel .bp-close, .fa-block-panel [aria-label=Close]") as unknown as HTMLElement | null)?.click();
      await settle(w);
    }
    trigger.click();
    await settle(w);
    expect(d.querySelectorAll('a[data-fa-link="suggest"]').length).toBe(1);
  });

  test("the folio's feedback kinds are one button each, in order, replacing the one 📣 link, and stay one set on reopening", async () => {
    const kinds = [
      { name: "block-question", template: "block-question.yml", fields: ["block"], title: "Question", heading: "❓ Ask a question", explain: "Ask about this section." },
      { name: "block-error", template: "block-error.yml", fields: ["block"], title: "Error", heading: "⚠ Report an error", explain: "Something is wrong." },
    ];
    const { w, d, box } = page("<p>No citations.</p>", {}, { repo: "o/r", branch: "b", feedbackKinds: kinds });
    const trigger = box.querySelector(".ba-trigger") as unknown as HTMLElement;
    trigger.click();
    await settle(w);
    trigger.click();
    await settle(w);
    const shown = Array.from(d.querySelectorAll(".fa-block-panel a[data-fa-link]")).filter((a) => !(a as unknown as HTMLElement).hidden);
    expect(shown.map((a) => (a as unknown as HTMLElement).dataset.faLink)).toEqual(["suggest", "kind:block-question", "kind:block-error", "edit"]);
    const q = d.querySelector('a[data-fa-link="kind:block-question"]')!;
    expect(q.getAttribute("href")).toContain("https://github.com/o/r/issues/new?");
    expect(q.getAttribute("href")).toContain("template=block-question.yml");
    expect(q.textContent).toContain("Ask a question");
    expect(q.textContent).toContain("Ask about this section.");
  });

  test("a kind with its form is filled in the panel, then GitHub opens its form with every field filled in", async () => {
    const form = [
      { id: "intro", label: "intro", type: "markdown", value: "Thanks" },
      { id: "block", label: "Block", type: "input" },
      { id: "language", label: "Language", type: "dropdown", options: ["Lean", "Rust"], required: true },
      { id: "code", label: "Code", type: "textarea", mono: true, required: true },
      { id: "note", label: "Note", type: "input" },
    ];
    const kinds = [{ name: "block-reproducer", template: "block-reproducer.yml", fields: ["block", "language", "code", "note"], title: "Reproducer", heading: "🧪 Show it with code", explain: "x", form }];
    const { w, d, box } = page("<p>No citations.</p>", {}, { repo: "o/r", branch: "b", feedbackKinds: kinds });
    const opened: string[] = [];
    (w as unknown as { open: (u: string) => void }).open = (u: string) => { opened.push(u); };
    (box.querySelector(".ba-trigger") as unknown as HTMLElement).click();
    await settle(w);
    (d.querySelector('a[data-fa-link="kind:block-reproducer"]') as unknown as HTMLElement).click();
    await settle(w);
    const f = d.querySelector(".fa-kind-form")!;
    expect(f).not.toBeNull();
    // The block is filled in for the reader, not asked for.
    expect(f.querySelectorAll("input, textarea").length).toBe(2);
    // Required fields are checked before GitHub opens.
    (f.querySelector(".fk-send") as unknown as HTMLElement).click();
    await settle(w);
    expect(opened.length).toBe(0);
    expect(f.querySelector(".fk-status")!.textContent).toContain("Language");
    (Array.from(f.querySelectorAll(".fk-chips button")).find((b) => b.textContent === "Rust") as unknown as HTMLElement).click();
    (f.querySelector("textarea") as unknown as HTMLTextAreaElement).value = "fn main() {}";
    (f.querySelector(".fk-send") as unknown as HTMLElement).click();
    await settle(w);
    expect(opened.length).toBe(1);
    const q = new URL(opened[0]!).searchParams;
    expect(q.get("template")).toBe("block-reproducer.yml");
    expect(q.get("block")).toBe("def:x");
    expect(q.get("language")).toBe("Rust");
    expect(q.get("code")).toBe("fn main() {}");
    expect(q.has("note")).toBe(false);
    // Back restores the panel's buttons.
    (Array.from(f.querySelectorAll("button")).find((b) => b.textContent!.includes("Back")) as unknown as HTMLElement).click();
    expect(d.querySelector(".fa-kind-form")).toBeNull();
    expect((d.querySelector('a[data-fa-link="kind:block-reproducer"]') as unknown as HTMLElement).hidden).toBe(false);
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

// Owner, 2026-12-15: "triple dots to hard to see. also not on the top of the
// paper. I also don't want this translation deail in paper title area b/c
// should be under [...]".
describe.skipIf(!HD)("the page's own ⋮ at its title", () => {
  function titled(withH1 = true) {
    const w = new HD!.Window({ url: "https://example.test/en/doc/" });
    const d = w.document;
    d.body.innerHTML = `<div class="main-content">${withH1 ? "<h1>The Paper</h1>" : ""}` +
      `<div class="fa-translation-badges"><span>6/6 languages</span></div>` +
      `<div class="fa-block"><p><a id="def:x"></a>` + compactActionsHtml({ label: "def:x", source: "folio/p/c/x.md" }) + `</p><p>Text.</p></div></div>`;
    d.head.innerHTML = `<script type="application/json" id="fa-edit-cfg">{"repo":"o/r","branch":"b"}</script>`;
    new Function("window", "document", "location", "history", "navigator", "CSS", EDIT_LINKS_RUNTIME)(
      w, d, w.location, w.history, w.navigator, { escape: (s: string) => s.replace(/["\\]/g, "\\$&") },
    );
    return { w, d };
  }

  test("the title gets a named ⋮ that opens the panel on the page's languages, with the badges moved in and the panel naming the page", () => {
    const { d } = titled();
    const b = d.querySelector("h1 > button.fa-title-menu") as unknown as HTMLElement;
    expect(b).toBeTruthy();
    expect(b.getAttribute("aria-label")).toContain("languages");
    expect(d.documentElement.classList.contains("fa-bp-title-menu")).toBe(true);
    b.click();
    const panel = d.querySelector(".fa-block-panel")!;
    expect(panel.querySelector(".bp-head h3")!.textContent).toBe("The Paper");
    expect(panel.querySelector(".bp-head .bp-sub")!.textContent).toBe("This page");
    expect(panel.querySelector('.bp-tab[data-pane="languages"]')).toBeTruthy();
    expect(panel.querySelector(".bp-body .fa-translation-badges")).toBeTruthy();
  });

  test("with the title's ⋮ drawn, the badges are not drawn under the title, and every ⋮ is drawn at full strength", () => {
    const { d } = titled();
    const css = d.getElementById("fa-bp-link-css")!.textContent!;
    expect(css).toContain("html.fa-bp.fa-bp-title-menu .fa-translation-badges:not(.bp-body .fa-translation-badges){display:none}");
    expect(css).toContain("html.fa-bp .block-actions>.ba-trigger{opacity:1;font-weight:900");
  });

  test("a page with no title draws no title ⋮ and keeps its badges where they are", () => {
    const { d } = titled(false);
    expect(d.querySelector(".fa-title-menu")).toBeNull();
    expect(d.documentElement.classList.contains("fa-bp-title-menu")).toBe(false);
  });
});
