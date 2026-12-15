/**
 * The browser half of the rail from shared data — bundled into
 * `assets/js/navbar.js` by `gen-navbar-assets.ts`.
 *
 * It runs `renderRailRegions` — the same function the build runs for an audit —
 * over the page's own `#fa-rail` block and the shared data the page loaded just
 * before it (`assets/navbar/rail-<hash>.js`). Loaded `defer`, so it runs after
 * the document is parsed and before `DOMContentLoaded`: `navbar-row.js` and
 * `docs-ui.js`, which start at `DOMContentLoaded`, find the rail already drawn.
 *
 * @module cat-harness/scripts/navbar-client
 */
import { RAIL_PAGE_ID, renderRailRegions, type RailPage } from "./lib/harness-rail.ts";
import { wireNavAnchor, wireNavFolds, wireNavResize } from "./lib/navbar.ts";
import { localisePageBar, localiseRail, navbarStringsFile, railLocale, railRootPath } from "./lib/navbar-locale.ts";

declare const self: { FaRailData?: Record<string, string>; FaNavStrings?: Record<string, Record<string, string>> };

/**
 * The rail in the page's language (owner, 2026-11-12): on a page whose
 * `<html lang>` is not English, load the site's `strings-<locale>.js` and swap
 * the labels it translates, in the rail and in the page's top bar. No file,
 * or no entry, leaves the English as built
 * (`navbar-locale.ts`). After `draw`, which replaces the rail's contents.
 */
function localise(nav: Element, siteRoot: string): void {
  const loc = railLocale(document.documentElement.getAttribute("lang"));
  if (!loc) return;
  const apply = (): void => {
    const map = self.FaNavStrings?.[loc];
    if (!map) return;
    localiseRail(nav, map);
    // The page's top bar (an IG's menu) from the same map (owner, 2026-11-13).
    localisePageBar(document, map);
  };
  if (self.FaNavStrings?.[loc]) return apply();
  // The script's address is built from page data, so both parts are held to
  // what they can legitimately be: `railLocale` admits a language tag only, and
  // the root a relative path of `.`/`..` segments (`railRootPath`).
  const base = railRootPath(siteRoot);
  if (base === undefined) return;
  const s = document.createElement("script");
  s.src = `${base}/${navbarStringsFile(loc)}`;
  s.onload = apply;
  document.head.appendChild(s);
}

/**
 * THE OPEN FOLDER IN THE PAGE'S TOP BAR TOO (owner, 2026-11-13): the bar's
 * site name reads "<site>: Library" on a page in the Library folder, as the
 * rail's header reads the site's name over "Library". Read from the header the
 * rail just drew, so the two cannot disagree; no folder, no suffix.
 */
function folderInPageBar(nav: Element): void {
  const folder = nav.querySelector(".fa-nav-head .fa-nav-folder")?.textContent?.trim();
  const home = document.querySelector(".fa-page-bar-home");
  if (!folder || !home || home.querySelector(".fa-page-bar-folder")) return;
  const s = document.createElement("span");
  s.className = "fa-page-bar-folder";
  s.textContent = `: ${folder}`;
  home.appendChild(s);
}

/**
 * THE PAGE BAR NAMES THE NODE BEING VIEWED (owner, 2026-11-29): on a document
 * or another visualised node, the bar's title is that node's own title ("The
 * Mechanics and Elements of Quantum Observable Universes", not the site's
 * name), and it goes to the top of that node's view rather than the site's
 * landing. The rail's home mark stays the way to the site's landing.
 *
 * The node's title is the page's own `<title>` before " | <site>", the form
 * every built page carries; a page whose title is the site's name (the
 * landing) or that is the site's root keeps the bar as built. Returns whether
 * it renamed the bar.
 */
function nodeInPageBar(toRoot: string): boolean {
  const home = document.querySelector<HTMLAnchorElement>("a.fa-page-bar-home");
  if (!home) return false;
  // The bar already names the document beside the site ("mathlib4: Data"),
  // built in by site-bar.ts: renaming the home link too would say it twice.
  if (document.querySelector(".fa-page-bar-doc")) return true;
  const site = (home.textContent ?? "").trim();
  const sep = document.title.lastIndexOf(" | ");
  const own = (sep > 0 ? document.title.slice(0, sep) : "").trim();
  if (!own || own === site || (sep > 0 && document.title.slice(sep + 3).trim() !== site)) return false;
  if (toRoot.replace(/\/+$/, "") === "." || toRoot === "") return false;
  home.textContent = own;
  home.href = location.pathname + location.search;
  home.title = own;
  // A click on the node's own name, already on its page, goes to its top.
  home.addEventListener("click", (e) => {
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    try {
      history.pushState(null, "", home.href);
    } catch {
      /* the scroll still happens */
    }
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  });
  return true;
}

function draw(): void {
  const block = document.getElementById(RAIL_PAGE_ID);
  const nav = document.querySelector('nav.fa-nav[data-fa-rail="pending"]');
  if (!block || !nav) return;
  let page: RailPage;
  try {
    page = {
      ...(JSON.parse(block.textContent || "{}") as Omit<RailPage, "root" | "toRoot">),
      root: block.getAttribute("data-fa-root") ?? ".",
      toRoot: block.getAttribute("data-fa-to-root") ?? ".",
      // Set by a site that composes this one into a larger site (smart-html-jtd).
      ...(block.getAttribute("data-fa-home") ? { home: block.getAttribute("data-fa-home")! } : {}),
      ...(block.getAttribute("data-fa-home-name") ? { homeName: block.getAttribute("data-fa-home-name")! } : {}),
      // One copy of a page published per language: the reader's.
      ...(document.documentElement.lang ? { lang: document.documentElement.lang } : {}),
    };
  } catch {
    console.warn("navbar: #fa-rail is not valid JSON; the rail keeps its Home link only.");
    return;
  }
  const shared = self.FaRailData?.[page.data];
  if (typeof shared !== "string") {
    console.warn(`navbar: shared rail data ${page.data} did not load; the rail keeps its Home link only.`);
    return;
  }
  nav.innerHTML = renderRailRegions(shared, page);
  nav.removeAttribute("data-fa-rail");
  if (!nodeInPageBar(page.toRoot)) folderInPageBar(nav);
  // The SITE's root (`data-fa-to-root`), where the shared rail data and the
  // strings files are: on a site composed onto the platform (an IG),
  // `data-fa-root` is the platform's address, for the platform's links.
  localise(nav, page.toRoot);
}

draw();
// The fold toggles on parent rows (owner, 2026-10-15): one delegated handler.
wireNavFolds(document);
// The drag edge (owner, 2026-11-10): after `draw`, which replaces the rail's contents.
wireNavResize(document);
// The reader keeps their place when the rail opens, closes or is dragged (owner, 2026-11-16).
wireNavAnchor(document);
