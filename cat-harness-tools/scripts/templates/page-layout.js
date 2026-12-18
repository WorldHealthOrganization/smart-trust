// page-layout.js: the scrolling half of page-layout.css (cat-harness-tools
// `scripts/page-layout.ts`, which says why). Five things, each a no-op on a
// page that does not need it. Plain ES5, no dependencies, idempotent.
//
// 1. The stuck bar's height as `--fa-page-bar-h` on <html>, which the
//    stylesheet's `scroll-padding-top` reads, so an anchor or a focus scroll
//    lands below the bar rather than under it. 0 while the bar is not stuck.
// 2. A `#hash` whose target the page draws AFTER load (a thin page draws from
//    JSON): scrolled to once, when it appears. The browser tried at load, when
//    there was nothing to scroll to.
// 3. Back, forward and reload return to where the reader was. The browser's
//    own restore ran before the drawn content existed and stopped short.
// 4. A bar whose page made its BODY the centred column (a replica page's own
//    `body{max-width:…;margin:0 auto}`) is drawn full width anyway, from the
//    rail's edge to the window's and flush with the top, as on every other
//    page (owner, 2026-10-15: "the top bar must be FULL WIDTH").
// 5. On a document's page, a breadcrumb under the bar's title naming the
//    volume, chapter and section at the top of the view (see `crumbs`).
(function () {
  "use strict";
  var root = document.documentElement;
  if (root.hasAttribute("data-fa-page-layout")) return;
  root.setAttribute("data-fa-page-layout", "");

  function bar() {
    return document.querySelector(".fa-page-bar");
  }

  function measure() {
    var b = bar();
    if (!b) return;
    var stuck = window.getComputedStyle(b).position === "sticky";
    root.style.setProperty("--fa-page-bar-h", stuck ? Math.ceil(b.getBoundingClientRect().height) + "px" : "0px");
  }

  // A jump this script makes is instant. The theme sets
  // `scroll-behavior: smooth` on <html>, and a smooth jump on a page still
  // drawing animates toward a spot that keeps moving: on a long document it
  // stopped thousands of pixels short, then jumped again (dth-hrh, 2026-10-31).
  function instantly(f) {
    var s = root.style, was = s.scrollBehavior;
    s.scrollBehavior = "auto";
    try { f(); } finally { s.scrollBehavior = was; }
  }

  // Stop helping the moment the reader scrolls on their own.
  var reader = false;
  function readerMoved() { reader = true; }
  ["wheel", "touchstart", "keydown", "mousedown"].forEach(function (t) {
    window.addEventListener(t, readerMoved, { passive: true, once: true });
  });

  function settleHash() {
    var h = window.location.hash;
    if (!h || h.length < 2) return;
    var id;
    try { id = decodeURIComponent(h.slice(1)); } catch (_e) { return; }
    if (document.getElementById(id) || typeof MutationObserver === "undefined") return;
    var mo = new MutationObserver(function () {
      var t = document.getElementById(id);
      if (!t) return;
      mo.disconnect();
      if (!reader) instantly(function () { t.scrollIntoView(); });
    });
    mo.observe(document.body, { childList: true, subtree: true });
    window.setTimeout(function () { mo.disconnect(); }, 15000);
  }

  var KEY = "fa-page-scroll:" + window.location.pathname;
  function navigationType() {
    try {
      var e = window.performance.getEntriesByType("navigation")[0];
      return e ? e.type : "";
    } catch (_e) { return ""; }
  }
  function remember() {
    try { window.sessionStorage.setItem(KEY, String(Math.round(window.scrollY || 0))); } catch (_e) { /* private mode */ }
  }
  function restore() {
    var type = navigationType();
    if (type !== "back_forward" && type !== "reload") return;
    var y = 0;
    try { y = Number(window.sessionStorage.getItem(KEY)) || 0; } catch (_e) { return; }
    if (y <= 0) return;
    var tries = 0;
    (function step() {
      if (reader || Math.abs((window.scrollY || 0) - y) <= 2) return;
      if (root.scrollHeight - window.innerHeight >= y) { instantly(function () { window.scrollTo(0, y); }); return; }
      if (++tries < 50) window.setTimeout(step, 100);
    })();
  }

  // The browser jumped to the hash before the bar was measured, so the
  // target may sit under the bar: once more, now the padding is known.
  function rejumpHash() {
    var h = window.location.hash;
    if (!h || h.length < 2 || reader) return;
    var t;
    try { t = document.getElementById(decodeURIComponent(h.slice(1))); } catch (_e) { return; }
    if (t) instantly(function () { t.scrollIntoView(); });
  }

  var bleedQueued = false;
  function fullBleed() {
    bleedQueued = false;
    var b = bar();
    if (!b || b.parentElement !== document.body) return;
    var bs = window.getComputedStyle(document.body);
    if (bs.maxWidth === "none" && parseFloat(bs.paddingTop) === 0 && parseFloat(bs.marginLeft) === 0) return;
    b.style.marginLeft = ""; b.style.marginRight = ""; b.style.width = ""; b.style.maxWidth = ""; b.style.marginTop = "";
    var nav = document.querySelector("nav.fa-nav");
    var vw = root.clientWidth;
    // On a right-to-left page the rail is on the RIGHT (`navbar.css` uses
    // logical properties), so its edge is measured from that side and the bar
    // is placed from it.
    var rtl = bs.direction === "rtl";
    // At rest the rail is a strip, and the bar starts at its edge; opened over
    // the page it covers the bar's start, as it covers the content's.
    var edge = nav ? Math.max(0, rtl
      ? Math.min(vw - nav.getBoundingClientRect().left, parseFloat(bs.paddingRight) + parseFloat(bs.marginRight) || 0)
      : Math.min(nav.getBoundingClientRect().right, parseFloat(bs.paddingLeft) + parseFloat(bs.marginLeft) || 0)) : 0;
    var r = b.getBoundingClientRect();
    b.style.maxWidth = "none";
    b.style.width = (vw - edge) + "px";
    if (rtl) b.style.marginRight = (r.right - (vw - edge)) + "px";
    else b.style.marginLeft = (edge - r.left) + "px";
    b.style.marginTop = "-" + bs.paddingTop;
  }
  function queueBleed() {
    if (bleedQueued) return;
    bleedQueued = true;
    (window.requestAnimationFrame || setTimeout)(fullBleed);
  }

  // 5. THE BREADCRUMB UNDER A DOCUMENT'S TITLE (owner, 2026-12-15: "a
  //    breadcrumbs subtitle to paper title that changes based on the content
  //    blocks at the top of the display view... like 'Vol 1: Foundations /
  //    Chapter 2 Models of QU'"). Only on a document page: a bar that names
  //    the document (`.fa-page-bar-doc`) over a page that carries its own
  //    contents (`nav.fa-contents`, the same tree the rail's "On this page"
  //    is read from, `contentsTreeOf`). Each entry's chain of ancestors is
  //    the trail; the entry shown is the last one whose target has scrolled
  //    up to the bar. A lazy page draws its sections later, so a target not
  //    yet on the page is skipped, and looked up again on the next scroll.
  //    The trail is links, so a reader can jump back to the volume or the
  //    chapter; it is not a live region, which would announce every scroll.
  function contentsChains(nav) {
    var out = [];
    function ownLink(li) {
      for (var i = 0; i < li.children.length; i++) {
        var c = li.children[i];
        if (c.tagName === "A") return c;
        if (c.tagName === "DETAILS") {
          var s = c.querySelector("summary");
          var a = s && s.querySelector("a");
          if (a) return a;
        }
      }
      return null;
    }
    function ownList(li) {
      for (var i = 0; i < li.children.length; i++) {
        var c = li.children[i];
        if (c.tagName === "OL") return c;
        if (c.tagName === "DETAILS") {
          for (var j = 0; j < c.children.length; j++) if (c.children[j].tagName === "OL") return c.children[j];
        }
      }
      return null;
    }
    function walk(ol, chain) {
      for (var i = 0; i < ol.children.length; i++) {
        var li = ol.children[i];
        if (li.tagName !== "LI") continue;
        var a = ownLink(li);
        var href = a && a.getAttribute("href");
        var next = chain;
        if (href && href.charAt(0) === "#" && href.length > 1) {
          var id;
          try { id = decodeURIComponent(href.slice(1)); } catch (_e) { id = href.slice(1); }
          next = chain.concat([{ id: id, href: href, link: a }]);
          out.push({ id: id, chain: next, el: null });
        }
        var sub = ownList(li);
        if (sub) walk(sub, next);
      }
    }
    // Only the document's own list: the card's first <ol>, not its lists of
    // figures and tables (`details.fa-contents-more`).
    var first = nav.querySelector("ol");
    if (first) walk(first, []);
    return out;
  }

  function crumbs() {
    var b = bar();
    var doc = b && b.querySelector(".fa-page-bar-doc");
    var nav = document.querySelector("nav.fa-contents");
    if (!doc || !nav || b.querySelector(".fa-page-crumb")) return;
    var entries = contentsChains(nav);
    if (entries.length < 2) return;
    var trail = document.createElement("nav");
    trail.className = "fa-page-crumb";
    trail.setAttribute("aria-label", "Where you are in the document");
    var list = document.createElement("ol");
    trail.appendChild(list);
    b.appendChild(trail);

    var shown = null;
    function label(link) {
      // The entry's own words, as the contents card draws them (its math
      // included), without ids that would repeat the card's.
      var span = document.createElement("span");
      for (var n = link.firstChild; n; n = n.nextSibling) span.appendChild(n.cloneNode(true));
      var withIds = span.querySelectorAll("[id]");
      for (var k = 0; k < withIds.length; k++) withIds[k].removeAttribute("id");
      return span;
    }
    function draw(entry) {
      if (entry === shown) return;
      shown = entry;
      while (list.firstChild) list.removeChild(list.firstChild);
      if (!entry) return;
      for (var i = 0; i < entry.chain.length; i++) {
        var step = entry.chain[i];
        var li = document.createElement("li");
        var a = document.createElement("a");
        a.setAttribute("href", step.href);
        a.appendChild(label(step.link));
        if (i === entry.chain.length - 1) a.setAttribute("aria-current", "location");
        li.appendChild(a);
        list.appendChild(li);
      }
    }
    function visible(el) {
      return el.getClientRects().length > 0;
    }
    function update() {
      queued = false;
      var line = b.getBoundingClientRect().bottom + 8;
      var at = null;
      // Document order is reading order, so the first target still below the
      // line ends the search.
      for (var i = 0; i < entries.length; i++) {
        var e = entries[i];
        if (!e.el || !e.el.isConnected) e.el = document.getElementById(e.id);
        if (!e.el || !visible(e.el)) continue;
        if (e.el.getBoundingClientRect().top > line) break;
        at = e;
      }
      draw(at);
    }
    var queued = false;
    function queue() {
      if (queued) return;
      queued = true;
      (window.requestAnimationFrame || setTimeout)(update);
    }
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    window.addEventListener("hashchange", queue);
    update();
  }

  function start() {
    crumbs();
    fullBleed();
    window.addEventListener("resize", queueBleed);
    if (bar() && bar().parentElement === document.body) {
      // The bar's start is the rail's edge, and the rail MOVES it: pointed
      // at, focused or pinned, the rail opens and `navbar.css` widens body's
      // padding-left to match (56px to 264px, with a transition). A body
      // whose own max-width fixes its content box does not resize when only
      // its padding does, so watching the content box alone left the bar
      // where the closed rail ended, under the open one (measured: bar at
      // 264..1488 in a 1280px window). So the border box, the rail itself,
      // and the end of a padding transition each re-place it.
      if (typeof ResizeObserver !== "undefined") {
        new ResizeObserver(queueBleed).observe(document.body, { box: "border-box" });
        var rail = document.querySelector("nav.fa-nav");
        if (rail) new ResizeObserver(queueBleed).observe(rail);
      }
      document.body.addEventListener("transitionend", function (e) {
        if (e.target === document.body) queueBleed();
      });
    }
    measure();
    var b = bar();
    if (b && typeof ResizeObserver !== "undefined") new ResizeObserver(measure).observe(b);
    window.addEventListener("resize", measure);
    if (navigationType() !== "back_forward" && navigationType() !== "reload") rejumpHash();
    settleHash();
    restore();
  }

  window.addEventListener("pagehide", remember);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
