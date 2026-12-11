/*
 * bib-review.client.js: reference review on every block of a document page.
 * Source of the runtime `bib-review-runtime.ts` inlines after the block
 * panel's own (cat-harness-tools edit-links.js); the shared helpers
 * (bibReviewTitle, bibReviewBody, the verdicts, the bibliography search) are
 * put before it from their TypeScript, so the page and the workflow cannot
 * drift apart. Skill: library/cataloguing/bib-review.
 *
 * What it adds, all of it loaded only when used:
 *   - a 📚 badge on a block's ⋮ when the block cites sources, coloured by how
 *     far those references have been adjudicated;
 *   - in the 📚 References pane, under each reference: its review status, its
 *     provenance snapshot, the PDF opened at the passage (pdf.js's own search
 *     highlights it), "use the highlighted passage" to capture a snapshot, and
 *     a short review form that files a GitHub issue;
 *   - "Add a missing reference": search this folio's bibliography and the
 *     layers it depends on, or describe a new work.
 * No token is in the browser: every action is a prefilled GitHub issue.
 */
(function (C) {
  "use strict";
  if (typeof window === "undefined" || window.faBibReview) return;
  var URL_LIMIT = 7500;

  function el(tag, props, kids) {
    var n = document.createElement(tag);
    if (props) for (var k in props) { if (k === "dataset") { for (var d in props[k]) n.dataset[d] = props[k][d]; } else if (k in n) n[k] = props[k]; else n.setAttribute(k, props[k]); }
    if (kids) for (var i = 0; i < kids.length; i++) if (kids[i] != null) n.append(kids[i]);
    return n;
  }
  // The block a box belongs to. When the panel is open the harness MOVES the
  // block's box into it (leaving an unmarked hidden span behind), so a box in
  // the panel is resolved through the block's own anchor, which never moves.
  function blkOf(box) {
    if (!box) return null;
    if (box.closest(".fa-block-panel")) {
      var a = box.dataset.block && document.getElementById(box.dataset.block);
      return a ? a.closest(".fa-block") || a.closest("[data-src]") || a.parentElement : null;
    }
    return box.closest(".fa-block") || box.closest("[data-src]") || box.parentElement || null;
  }
  function keyOfHref(h) { try { return decodeURIComponent(new URL(h, location.href).pathname.split("/").filter(Boolean).pop() || ""); } catch (e) { return ""; } }
  // The references a block cites, in the order the 📚 pane lists them (the harness's refsOf).
  function refsOf(box) {
    var b = blkOf(box), out = [], seen = {};
    if (!b) return out;
    var sps = b.querySelectorAll("span.cite[data-keys]");
    for (var i = 0; i < sps.length; i++) {
      var sp = sps[i];
      if (sp.closest(".fa-block-panel")) continue;
      var links = {}, as = sp.querySelectorAll("a[href]");
      for (var j = 0; j < as.length; j++) { var k0 = keyOfHref(as[j].getAttribute("href")); if (k0) links[k0] = as[j]; }
      var ks = sp.dataset.keys.split(/\s+/).filter(Boolean);
      for (var m = 0; m < ks.length; m++) {
        var k = ks[m];
        if (seen[k]) continue;
        seen[k] = 1;
        var a = links[k];
        out.push({ key: k, href: a ? a.href : "", text: a ? a.textContent.trim() : k });
      }
    }
    return out;
  }
  function boxOf(label) {
    var all = document.querySelectorAll('.block-actions[data-block="' + CSS.escape(label) + '"]');
    for (var i = 0; i < all.length; i++) if (!all[i].closest(".fa-block-panel")) return all[i];
    return all[0] || null;
  }

  // ── The recorded reviews: one small file per document, read once, on demand ──
  var summaryP = null;
  function summary() {
    if (!summaryP) summaryP = (C.data ? fetch(new URL(C.data, location.href).href).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }) : Promise.resolve(null))
      .then(function (s) { return s && s.blocks ? s : { blocks: {} }; });
    return summaryP;
  }
  function stateOf(s, label, key) { var b = s.blocks[label]; return (b && b.refs && b.refs[key]) || null; }
  var STATUS = {
    person: ["✓", "adjudicated by a person"],
    agent: ["🤖", "adjudicated by an agent"],
    "person+agent": ["✓🤖", "adjudicated by an agent and a person"],
    proposed: ["…", "reviewed, not yet adjudicated"],
    feedback: ["💬", "has feedback, no verdict"],
  };
  function verdictMeans(code) { for (var i = 0; i < BIB_REVIEW_VERDICTS.length; i++) if (BIB_REVIEW_VERDICTS[i].code === code) return BIB_REVIEW_VERDICTS[i].means; return ""; }
  // ok: every reference adjudicated as supporting; warn: one disputed or not supporting; todo: otherwise.
  function blockTone(s, label, refs) {
    var tone = "ok";
    for (var i = 0; i < refs.length; i++) {
      var st = stateOf(s, label, refs[i].key);
      if (st && (st.disputed || (st.verdict && st.verdict !== "supports" && st.status !== "proposed"))) return "warn";
      if (!st || st.status === "proposed" || st.status === "feedback" || st.verdict !== "supports") tone = "todo";
    }
    return tone;
  }

  // ── 📚 on the ⋮: the block cites sources ──
  function badge(box, s) {
    var t = box.querySelector(":scope > .ba-trigger"), refs = refsOf(box);
    var old = box.querySelectorAll(".fa-bib-badge");
    for (var i = 0; i < old.length; i++) if (old[i].parentElement !== t || !refs.length) old[i].remove();
    if (!t || !refs.length) return;
    var b = t.querySelector(":scope > .fa-bib-badge");
    if (!b) { b = el("span", { className: "fa-bib-badge", "aria-hidden": "true" }); t.append(b); }
    var n = String(refs.length), tone = s ? blockTone(s, box.dataset.block || "", refs) : "todo";
    if (b.dataset.n !== n || b.dataset.tone !== tone) {
      b.dataset.n = n;
      b.dataset.tone = tone;
      b.textContent = refs.length > 1 ? n : "";
      var what = "Cites " + refs.length + " source" + (refs.length === 1 ? "" : "s") + (tone === "ok" ? ", all adjudicated" : tone === "warn" ? ", one needs attention" : "");
      b.title = what;
      var base = (t.getAttribute("aria-label") || t.title || "Actions on this block").replace(/ — Cites .*$/, "");
      t.setAttribute("aria-label", base + " — " + what);
    }
  }
  var cached = null, queued = 0;
  function scan() {
    queued = 0;
    var boxes = document.querySelectorAll(".block-actions[data-block]");
    for (var i = 0; i < boxes.length; i++) badge(boxes[i], cached);
    var p = document.querySelector(".fa-block-panel.open");
    if (p) augmentPanel(p);
  }
  function later() { if (!queued) queued = setTimeout(scan, 120); }

  // ── The PDF: the copy the bibliography entry offers, opened at the passage ──
  var pages = {};
  function page(href) { return pages[href] || (pages[href] = fetch(href).then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); })); }
  // The site root, read off the route the bibliography page declares (var route="/…/").
  function siteRoot(href) {
    return page(href).then(function (html) {
      var i = html.indexOf("var route=");
      if (i < 0) return "";
      try { var route = JSON.parse(html.slice(i + 10, html.indexOf(";", i))), u = new URL(href), at = u.pathname.indexOf(route); return at < 0 ? "" : u.origin + u.pathname.slice(0, at + 1); } catch (e) { return ""; }
    }).catch(function () { return ""; });
  }
  function waitFor(node, sel, ms) {
    return new Promise(function (res) {
      var hit = node.querySelector(sel);
      if (hit) return res(hit);
      var done = false, ob = new MutationObserver(function () { var h = node.querySelector(sel); if (h) { done = true; ob.disconnect(); res(h); } });
      ob.observe(node, { childList: true, subtree: true });
      setTimeout(function () { if (!done) { ob.disconnect(); res(node.querySelector(sel)); } }, ms);
    });
  }
  function hashFor(prov) {
    if (!prov) return "";
    var q = String(prov.quote || prov.head || "").replace(/\s+/g, " ").trim().split(" ").slice(0, 12).join(" ");
    return "#page=" + prov.page + (q ? "&search=" + encodeURIComponent(q) + "&phrase=true" : "");
  }
  function probe(src) {
    return fetch(src, { headers: { Range: "bytes=0-4" }, cache: "no-cache" }).then(function (r) {
      if (!r.ok && r.status !== 206) throw new Error("HTTP " + r.status);
      return r.arrayBuffer();
    }).then(function (b) { if (String.fromCharCode.apply(null, new Uint8Array(b).slice(0, 5)) !== "%PDF-") throw new Error("not a PDF"); });
  }
  // Opens the reference's PDF in the pane, at `prov` when given. Resolves to the frame, or null with the reason said.
  function openPdf(ui, prov) {
    var det = ui.det, holder = det.querySelector(".bp-ref-body");
    det.open = true;
    ui.say("Looking for a copy of the work…");
    return waitFor(holder, ".fa-bib-detail", 10000).then(function (detail) {
      var fig = ui.pdf.querySelector("[data-fa-pdf-viewer]") || (detail && detail.querySelector("[data-fa-pdf-viewer]"));
      if (!fig) {
        ui.say(!detail ? "The entry could not be loaded." : C.privateStore
          ? "No open copy of this work can be shown here. If it is held in the private document store (" + C.privateStore + "), open it there with your own access, and record the page and the passage's first and last words in the review — never its text."
          : "No open-access or held copy of this work is recorded, so it cannot be shown here. Its sources are listed above; record the page and the passage's first and last words in the review.");
        return null;
      }
      var f = fig.querySelector("iframe"), ms = [];
      try { ms = f.dataset.mirrors ? JSON.parse(f.dataset.mirrors) : [{ src: f.dataset.src, label: "the recorded copy" }]; } catch (e) {}
      var pd = fig.closest("details");
      if (pd) pd.open = true;
      // The entry's own lazy loader did not come with it; this pane drives the frame.
      ui.pdf.replaceChildren(fig);
      f.style.height = "70vh";
      return siteRoot(ui.ref.href).then(function (root) {
        if (!root) { ui.say("The PDF viewer's place on this site could not be found. Open the copy on its own from the links under the frame."); return null; }
        var viewer = root + (C.viewer || "assets/vendor/pdfjs/web/viewer.html");
        var tried = [];
        function at(i) {
          if (i >= ms.length) { ui.say("None of the copies could be opened here: " + tried.join("; ") + ". Use the links under the frame."); return null; }
          ui.say("Opening the copy from " + ms[i].label + " (" + (i + 1) + " of " + ms.length + ")…");
          return probe(ms[i].src).then(function () {
            f.src = viewer + "?src=" + encodeURIComponent(ms[i].src) + hashFor(prov);
            ui.copy = ms[i].src;
            // Which copy, and when: what lets a later reviewer trust the coordinates.
            ui.retrieved = new Date().toISOString();
            ui.open = ms[i].open === true || ms[i].access === "open" || /open[- ]access/i.test(ms[i].label || "");
            ui.say(prov ? "Showing page " + prov.page + " with the passage highlighted. Select a different passage and press “Use the highlighted passage” to correct it." : "Select the passage this block relies on, then press “Use the highlighted passage”.");
            ui.capture.hidden = false;
            return f;
          }, function (e) { tried.push(ms[i].label + " (" + ((e && e.message) || e) + ")"); return at(i + 1); });
        }
        return at(0);
      });
    });
  }
  // Fair use: a snapshot LOCATES the passage. It keeps the page, the highlighted
  // regions, the first and last words, the length, when and which copy was read —
  // and the words themselves only for a short passage of an open source.
  var FAIR_USE_QUOTE_MAX = 300, ANCHOR_MAX = 60;
  function anchor(text, fromEnd) {
    var ws = text.split(" "), out = [];
    for (var i = 0; i < ws.length; i++) {
      var w = fromEnd ? ws[ws.length - 1 - i] : ws[i];
      if ((out.join(" ") + " " + w).trim().length > ANCHOR_MAX) break;
      fromEnd ? out.unshift(w) : out.push(w);
    }
    return out.join(" ") || text.slice(fromEnd ? -ANCHOR_MAX : 0, fromEnd ? undefined : ANCHOR_MAX);
  }
  function locate(text, access) {
    var p = { head: anchor(text, false), tail: anchor(text, true), length: text.length };
    if (access === "open" && text.length <= FAIR_USE_QUOTE_MAX) p.quote = text;
    return p;
  }
  function sha256Of(app) {
    var doc = app && app.pdfDocument;
    if (!doc || !window.crypto || !crypto.subtle) return Promise.resolve(null);
    return doc.getData().then(function (bytes) { return crypto.subtle.digest("SHA-256", bytes); }).then(function (h) {
      return Array.prototype.map.call(new Uint8Array(h), function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
    }, function () { return null; });
  }
  // The selection in the viewer: its pages and coordinates, its anchors, and the copy's digest.
  function captured(f) {
    var w = f.contentWindow, sel = w.getSelection(), text = sel ? sel.toString().replace(/\s+/g, " ").trim() : "";
    if (!text) return Promise.resolve({ error: "Select the passage in the PDF first (drag across it), then press this again." });
    var app = w.PDFViewerApplication, pg = app && app.page, last = null, regions = [];
    if (sel.rangeCount) {
      var r = sel.getRangeAt(0), node = function (n) { return n.nodeType === 1 ? n : n.parentElement; };
      var pe = node(r.startContainer) && node(r.startContainer).closest(".page[data-page-number]");
      var pz = node(r.endContainer) && node(r.endContainer).closest(".page[data-page-number]");
      if (pz) last = Number(pz.dataset.pageNumber) || null;
      if (pe) {
        pg = Number(pe.dataset.pageNumber) || pg;
        var pr = pe.getBoundingClientRect(), rs = r.getClientRects();
        var c = function (v) { return Math.max(0, Math.min(1, Math.round(v * 10000) / 10000)); };
        for (var i = 0; i < rs.length && regions.length < 40; i++) {
          var q = rs[i];
          if (q.width < 1 || q.height < 1 || q.top > pr.bottom) continue; // regions on the first page only
          regions.push({ x: c((q.left - pr.left) / pr.width), y: c((q.top - pr.top) / pr.height), w: c(q.width / pr.width), h: c(q.height / pr.height) });
        }
      }
    }
    if (!pg) return Promise.resolve({ error: "The page could not be read from the viewer; type it in the review." });
    return sha256Of(app).then(function (sha) {
      var p = { page: pg, text: text, regions: regions };
      if (last && last > pg) p.toPage = last;
      if (sha) p.fixity = { sha256: sha };
      return p;
    });
  }

  // ── The review form: one per reference, filed as an issue in the reviewer's name ──
  function field(label, input, hint) { return el("label", { className: "fa-rv-f" }, [el("span", { textContent: label }), input, hint ? el("small", { textContent: hint }) : null]); }
  function actorFields() {
    var me = el("input", { type: "checkbox", checked: true }), ag = el("input", { type: "checkbox" }), name = el("input", { type: "text", placeholder: "which agent (model, skill or tool)", maxLength: 200 });
    var box = el("fieldset", { className: "fa-rv-who" }, [el("legend", { textContent: "Reviewed by" }), el("label", {}, [me, document.createTextNode(" a person (me)")]), el("label", {}, [ag, document.createTextNode(" an agent ")]), name]);
    return { node: box, get: function () { var a = []; if (ag.checked || name.value.trim()) a.push(name.value.trim() ? { kind: "agent", name: name.value.trim() } : { kind: "agent" }); if (me.checked) a.push({ kind: "person" }); return a; } };
  }
  function provFields() {
    var pg = el("input", { type: "number", min: 1, step: 1, className: "fa-rv-page" });
    var acc = el("select", {}, [el("option", { value: "restricted", textContent: "not open: locate it, never quote it" }), el("option", { value: "open", textContent: "open access, or reusable under its licence" })]);
    var hd = el("input", { type: "text", maxLength: ANCHOR_MAX, placeholder: "its first few words" }), tl = el("input", { type: "text", maxLength: ANCHOR_MAX, placeholder: "its last few words" });
    var where = el("small", { className: "fa-rv-where" });
    var node = el("div", { className: "fa-rv-prov" }, [field("Page", pg), field("The source is", acc, "A source that is not open keeps only where the passage is; its copy belongs in the folio's private document store."), field("Passage starts", hd), field("Passage ends", tl), where]);
    var cap = null, src = null, retrieved = null;
    function describe() {
      if (!cap) { where.textContent = ""; return; }
      var l = locate(cap.text, acc.value);
      where.textContent = (cap.regions && cap.regions.length ? cap.regions.length + " highlighted region(s) on p. " + cap.page + "; " : "") + cap.text.length + " characters selected; " +
        (l.quote ? "short and open, so kept word for word." : "kept by its place and first and last words only (fair use).") + (cap.fixity ? " Copy sha256 " + cap.fixity.sha256.slice(0, 12) + "…" : "");
    }
    acc.onchange = describe;
    return {
      node: node,
      set: function (p, copy, when, open) {
        cap = p; src = copy || null; retrieved = when || new Date().toISOString();
        if (open) acc.value = "open";
        var l = locate(p.text, acc.value);
        pg.value = p.page; hd.value = l.head; tl.value = l.tail;
        describe();
      },
      get: function () {
        var n = parseInt(pg.value, 10), h = hd.value.trim(), t = tl.value.trim();
        if (!n && !h && !t) return null;
        if (!n || !h) return { error: "Give the page and the passage's first words, or neither." };
        var p = { page: n, head: h, access: acc.value, retrieved: retrieved || new Date().toISOString() };
        if (t) p.tail = t;
        if (cap && cap.page === n) {
          var l = locate(cap.text, acc.value);
          p.length = l.length;
          if (l.quote) p.quote = l.quote;
          if (cap.toPage) p.toPage = cap.toPage;
          if (cap.regions && cap.regions.length) p.regions = cap.regions;
          if (cap.fixity) p.fixity = cap.fixity;
        }
        if (src && /^https?:/.test(src)) p.source = src;
        return p;
      },
    };
  }
  function ingestField() {
    var s = el("select", {}, [el("option", { value: "none", textContent: "No" }), el("option", { value: "snapshot", textContent: "Keep the provenance snapshot" }), el("option", { value: "deep", textContent: "Ingest the source deeply into the knowledge graph" })]);
    return { node: field("Take into the knowledge graph", s), get: function () { return s.value; } };
  }
  function blockUrl(label) { return location.href.split("#")[0] + "#" + encodeURIComponent(label); }
  function file(review, out) {
    if (!C.repo) { out.textContent = "This page names no GitHub repository, so a review cannot be filed from it."; return; }
    var title = bibReviewTitle(review), body = renderSubmission("bib-review", bibReviewSummary(review, { url: blockUrl(review.block) }), review);
    var base = "https://github.com/" + C.repo + "/issues/new?";
    var url = base + new URLSearchParams({ title: title, body: body, labels: BIB_REVIEW_LABEL }).toString();
    if (url.length <= URL_LIMIT) { window.open(url, "_blank", "noopener"); out.textContent = "The issue opened in a new tab: check it and press Submit."; return; }
    // Past GitHub's URL limit: copy the body, open the issue with the title.
    var go = function () { window.open(base + new URLSearchParams({ title: title, body: "(Paste the review from your clipboard here.)", labels: BIB_REVIEW_LABEL }).toString(), "_blank", "noopener"); };
    (navigator.clipboard ? navigator.clipboard.writeText(body) : Promise.reject()).then(function () { out.textContent = "The review is long, so it was copied: paste it into the issue that opened, then Submit."; go(); }, function () { out.textContent = "The review is too long for a link and could not be copied. Shorten the feedback or the passage."; });
  }
  function reviewForm(ui) {
    var form = el("form", { className: "fa-rv-form", hidden: true });
    var verdicts = el("fieldset", { className: "fa-rv-verdict" }, [el("legend", { textContent: "Verdict" })]);
    var none = el("input", { type: "radio", name: "v-" + ui.id, value: "", checked: true });
    verdicts.append(el("label", { title: "File feedback or a provenance snapshot without a verdict" }, [none, document.createTextNode(" No verdict")]));
    BIB_REVIEW_VERDICTS.forEach(function (v) { verdicts.append(el("label", { title: v.means }, [el("input", { type: "radio", name: "v-" + ui.id, value: v.code }), document.createTextNode(" " + v.code.replace(/-/g, " "))])); });
    var fb = el("textarea", { rows: 3, maxLength: 6000, placeholder: "What is right or wrong about this reference for this block" });
    var who = actorFields(), prov = provFields(), ing = ingestField(), out = el("p", { className: "bp-sub", role: "status" });
    ui.prov = prov;
    form.append(verdicts, field("Feedback", fb), prov.node, who.node, ing.node,
      el("p", { className: "bp-sub", textContent: "Filed as a GitHub issue in your name. An owner, member or collaborator's review is recorded as adjudicated; anyone else's as a proposal." }),
      el("button", { type: "submit", className: "bp-copy", textContent: "Open the review as a GitHub issue" }), out);
    form.onsubmit = function (e) {
      e.preventDefault();
      var v = (form.querySelector('input[type=radio]:checked') || {}).value || "", p = prov.get(), f = fb.value.trim(), actor = who.get();
      if (p && p.error) { out.textContent = p.error; return; }
      if (!actor.length) { out.textContent = "Say who made the judgement: you, an agent, or both."; return; }
      if (v && v !== "supports" && v !== "cannot-verify" && !f) { out.textContent = "Say why, in the feedback."; return; }
      var action = v ? "adjudicate" : p ? "provenance" : "feedback";
      if (action === "feedback" && !f) { out.textContent = "Choose a verdict, give the passage, or write feedback."; return; }
      var r = { $schema: "folio-bib-review/v1", action: action, content: C.content, block: ui.label, key: ui.ref.key, actor: actor };
      if (ui.source) r.source = ui.source;
      if (v) r.verdict = v;
      if (f) r.feedback = f;
      if (p) r.provenance = p;
      var ig = ing.get();
      if (ig !== "none") r.ingest = ig;
      file(r, out);
    };
    return form;
  }

  // ── Under each reference in the 📚 pane ──
  var uid = 0;
  function augmentRef(det, ref, label, box) {
    var ui = { det: det, ref: ref, label: label, id: ++uid, source: box && box.dataset.src };
    var status = el("p", { className: "fa-rv-status" }), provP = el("p", { className: "fa-rv-provline" });
    var msg = el("p", { className: "bp-sub fa-rv-msg", role: "status" });
    ui.say = function (t) { msg.textContent = t; };
    ui.pdf = el("div", { className: "fa-rv-pdf" });
    var view = el("button", { type: "button", className: "bp-copy", textContent: "📄 View the PDF" });
    var rev = el("button", { type: "button", className: "bp-copy", textContent: "⚖ Review this reference" });
    ui.capture = el("button", { type: "button", className: "bp-copy", textContent: "📍 Use the highlighted passage", hidden: true, title: "Keep the passage selected in the PDF as this reference's provenance snapshot" });
    var form = reviewForm(ui);
    var bar = el("div", { className: "fa-rv" }, [status, provP, el("div", { className: "fa-rv-btns" }, [view, ui.capture, rev]), msg, ui.pdf, form]);
    det.append(bar);
    var prov = null;
    view.onclick = function () { view.disabled = true; openPdf(ui, prov).then(function (f) { ui.frame = f; view.disabled = false; }); };
    rev.onclick = function () { form.hidden = !form.hidden; if (!form.hidden) det.open = true; };
    ui.capture.onclick = function () {
      if (!ui.frame) return;
      var go = function (c) {
        if (c.error) { ui.say(c.error); return; }
        ui.prov.set(c, ui.copy, ui.retrieved, ui.open);
        form.hidden = false;
        ui.say("Located on page " + c.page + (c.toPage ? "–" + c.toPage : "") + ": “" + anchor(c.text, false) + " … ”. Add a verdict or feedback if you have one, then open the issue.");
      };
      try { captured(ui.frame).then(go, function () { go({ error: "The selection could not be read; type the page and first words in the review." }); }); } catch (e) { go({ error: "This page may not read the viewer's selection (it is on another site): type the page and first words in the review." }); }
    };
    summary().then(function (s) {
      var st = stateOf(s, label, ref.key);
      var chip = det.querySelector(":scope > summary .fa-rv-chip");
      if (!chip) { chip = el("span", { className: "fa-rv-chip" }); var own = det.querySelector(":scope > summary .bp-ref-own"); det.querySelector(":scope > summary").insertBefore(chip, own || null); }
      if (!st) {
        status.textContent = "Not yet reviewed for this block.";
        chip.textContent = "";
      } else {
        var S = STATUS[st.status] || ["", st.status];
        chip.textContent = S[0];
        chip.title = S[1] + (st.verdict ? ": " + st.verdict : "") + (st.disputed ? " (disputed)" : "");
        chip.dataset.tone = st.disputed || (st.verdict && st.verdict !== "supports") ? "warn" : st.status === "person" || st.status === "person+agent" || st.status === "agent" ? "ok" : "todo";
        status.replaceChildren(document.createTextNode(S[0] + " " + S[1].charAt(0).toUpperCase() + S[1].slice(1) + (st.verdict ? ": " + st.verdict.replace(/-/g, " ") + " — " + verdictMeans(st.verdict) : ".") + (st.disputed ? " A person and an agent disagree." : "")));
        if (st.history && st.history.length) {
          var hist = el("details", { className: "fa-rv-hist" }, [el("summary", { textContent: st.history.length + " review" + (st.history.length === 1 ? "" : "s") })]);
          var ul = el("ul");
          st.history.forEach(function (h) {
            var a = el("a", { href: "https://github.com/" + C.repo + "/issues/" + h.issue, textContent: "#" + h.issue, target: "_blank", rel: "noopener" });
            ul.append(el("li", {}, [a, document.createTextNode(" " + h.at.slice(0, 10) + " · @" + h.by + " · " + h.actor + " · " + (h.verdict || h.action) + (h.standing === "proposed" ? " (proposed)" : "") + (h.feedback ? " — " + h.feedback : ""))]));
          });
          hist.append(ul);
          status.append(hist);
        }
      }
      prov = st && st.provenance;
      if (prov) {
        var show = el("a", { href: "#", textContent: "show it in the PDF" });
        show.onclick = function (e) { e.preventDefault(); view.disabled = true; openPdf(ui, prov).then(function (f) { ui.frame = f; view.disabled = false; }); };
        var said = prov.quote ? "“" + prov.quote + "”" : "“" + (prov.head || "") + " … " + (prov.tail || "") + "”";
        provP.replaceChildren(document.createTextNode("📍 Provenance: page " + prov.page + (prov.toPage ? "–" + prov.toPage : "") + " — " + said + (prov.retrieved ? " · read " + prov.retrieved.slice(0, 10) : "") + (prov.fixity && prov.fixity.sha256 ? " · sha256 " + prov.fixity.sha256.slice(0, 12) + "…" : "") + (prov.standing === "proposed" ? " (proposed)" : "") + " "), show);
        view.textContent = "📄 View the PDF at the passage";
      } else provP.textContent = "📍 No provenance snapshot yet: view the PDF, select the passage this block relies on, and use it.";
    });
  }

  // ── Add a missing reference: one the knowledge graph holds, or a new one ──
  var searchFiles = {};
  function searchBase() { return C.bibliography ? new URL(C.bibliography.replace(/\/?$/, "/") + "search/", location.href).href : ""; }
  function load(name) { return searchFiles[name] || (searchFiles[name] = fetch(searchBase() + name).then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })); }
  function addMissing(label, box) {
    var det = el("details", { className: "fa-rv-add" }, [el("summary", { textContent: "➕ Add a missing reference" })]);
    var wrap = el("div", { className: "fa-rv" });
    det.append(wrap);
    var built = false;
    det.addEventListener("toggle", function () { if (det.open && !built) { built = true; fillAdd(wrap, label, box); } });
    return det;
  }
  function fillAdd(wrap, label, box) {
    var chosen = null, ui = { label: label, id: ++uid };
    var q = el("input", { type: "search", placeholder: "Search this folio's bibliography and the layers it uses", maxLength: 200 });
    var hits = el("ul", { className: "fa-rv-hits" }), picked = el("p", { className: "bp-sub", role: "status" });
    // A new work: free text, structured Dublin Core, or both (owner, 2026-12-10).
    var cite = el("textarea", { rows: 3, maxLength: 8000, placeholder: "The citation as you would write it, or pasted BibTeX / CSL-JSON" });
    var DC = [["title", "dc:title", "input", ""], ["creator", "dc:creator", "textarea", "one per line: Family, Given"], ["date", "dc:date", "input", "YYYY or YYYY-MM-DD"], ["identifier", "dc:identifier", "textarea", "one per line: DOI, ISBN, URL, handle"], ["publisher", "dc:publisher", "input", ""], ["type", "dc:type", "input", "Text, report, article \u2026"], ["language", "dc:language", "input", "en"]];
    var dcIn = {};
    var dcBox = el("fieldset", { className: "fa-rv-dc" }, [el("legend", { textContent: "Dublin Core (structured)" })]);
    DC.forEach(function (d) { var i = d[2] === "textarea" ? el("textarea", { rows: 2, maxLength: 2000, placeholder: d[3] }) : el("input", { type: "text", maxLength: 500, placeholder: d[3] }); dcIn[d[0]] = i; dcBox.append(field(d[1], i)); });
    var pdf = el("input", { type: "url", placeholder: "an open-access PDF of the work" });
    var newRef = el("details", { className: "fa-rv-new" }, [el("summary", { textContent: "It is not there: describe a new reference" }), field("Citation (free text)", cite), dcBox, field("Open-access PDF", pdf)]);
    var fb = el("textarea", { rows: 2, maxLength: 6000, placeholder: "What this block uses the work for" });
    var who = actorFields(), prov = provFields(), ing = ingestField(), out = el("p", { className: "bp-sub", role: "status" });
    var submit = el("button", { type: "submit", className: "bp-copy", textContent: "Open as a GitHub issue" });
    var form = el("form", {}, [field("Search", q, searchBase() ? "" : "No searchable bibliography is published with this page: describe the work below."), hits, picked, newRef, field("Why it belongs here", fb), prov.node, who.node, ing.node, submit, out]);
    wrap.append(form);
    summary().then(function (s) {
      var m = (s.blocks[label] && s.blocks[label].missing) || [];
      if (!m.length) return;
      var ul = el("ul");
      m.forEach(function (x) { ul.append(el("li", {}, [el("a", { href: "https://github.com/" + C.repo + "/issues/" + x.issue, textContent: "#" + x.issue, target: "_blank", rel: "noopener" }), document.createTextNode(" " + (x.key || x.title || "a new reference") + " · @" + x.by + (x.standing === "proposed" ? " (proposed)" : " (accepted)"))])); });
      wrap.prepend(el("div", { className: "bp-sub" }, [document.createTextNode("Already asked for this block:"), ul]));
    });
    var timer = 0;
    q.oninput = function () {
      clearTimeout(timer);
      if (!searchBase()) return;
      timer = setTimeout(function () {
        var text = q.value.trim();
        if (text.length < 2) { hits.replaceChildren(); return; }
        searchIndex(text, load, { limit: 8 }).then(function (r) {
          hits.replaceChildren();
          if (!r.hits.length) { hits.append(el("li", { className: "bp-sub", textContent: "Nothing found: describe it as a new reference." })); return; }
          r.hits.forEach(function (h) {
            var b = el("button", { type: "button", className: "fa-rv-hit", textContent: h.c + (h.y ? " (" + h.y + ")" : "") });
            b.onclick = function () { chosen = h.k; newRef.open = false; picked.textContent = "Selected: " + h.k + " — " + h.c; };
            hits.append(el("li", {}, [b]));
          });
        }, function () { hits.replaceChildren(el("li", { className: "bp-sub", textContent: "The bibliography's search index could not be read." })); });
      }, 250);
    };
    newRef.addEventListener("toggle", function () { if (newRef.open) { chosen = null; picked.textContent = ""; } });
    form.onsubmit = function (e) {
      e.preventDefault();
      var p = prov.get(), actor = who.get(), f = fb.value.trim();
      if (p && p.error) { out.textContent = p.error; return; }
      if (!actor.length) { out.textContent = "Say who is asking: you, an agent, or both."; return; }
      var r = { $schema: "folio-bib-review/v1", action: "add-reference", content: C.content, block: label, actor: actor };
      if (box && box.dataset.src) r.source = box.dataset.src;
      if (chosen) r.key = chosen;
      else {
        var n = {}, dc = {}, any = false;
        if (cite.value.trim()) n.citation = cite.value.trim();
        DC.forEach(function (d) { var vs = dcIn[d[0]].value.split(d[2] === "textarea" ? /\n/ : /\n|;/).map(function (x) { return x.trim(); }).filter(Boolean); if (vs.length) { dc[d[0]] = vs; any = true; } });
        if (any) n.dc = dc;
        if (pdf.value.trim()) n.pdf = pdf.value.trim();
        if (!n.citation && !(dc.title || dc.identifier)) { out.textContent = "Pick a reference from the search, or give the new one a citation, or a dc:title or dc:identifier."; return; }
        r.reference = n;
      }
      if (f) r.feedback = f;
      if (p) r.provenance = p;
      var ig = ing.get();
      if (ig !== "none") r.ingest = ig;
      file(r, out);
    };
  }

  // ── Into the panel the harness draws ──
  function augmentPanel(panel) {
    var body = panel.querySelector(".bp-body"), sub = panel.querySelector(".bp-head .bp-sub");
    if (!body || !sub) return;
    var label = sub.textContent || "", tab = panel.querySelector(".bp-tab[aria-selected=true]");
    var pane = tab && tab.dataset.pane, box = boxOf(label);
    if (pane === "refs") {
      var refs = refsOf(box), dets = body.querySelectorAll(":scope > details.bp-ref");
      for (var i = 0; i < dets.length; i++) if (!dets[i].dataset.faRv && refs[i]) { dets[i].dataset.faRv = "1"; augmentRef(dets[i], refs[i], label, box); }
      if (!body.querySelector(":scope > .fa-rv-add")) body.append(addMissing(label, box));
    } else if (pane === "edit" && !panel.querySelector('.bp-tab[data-pane="refs"]') && !body.querySelector(":scope > .fa-rv-add")) {
      // A block with no 📚 pane (it cites nothing, and the page links no bibliography) can still be given a reference.
      body.append(addMissing(label, box));
    }
  }

  var css = document.createElement("style");
  css.id = "fa-bib-review-css";
  css.textContent =
    ".ba-trigger{position:relative}.ba-trigger .fa-bib-badge{position:absolute;left:-5px;bottom:-4px;min-width:9px;height:9px;padding:0 2px;border-radius:6px;font:700 8px/9px system-ui,sans-serif;color:#fff;background:#6a5acd;box-shadow:0 0 0 2px var(--body-background-color,#fff);pointer-events:none}" +
    ".ba-trigger .fa-bib-badge[data-tone=ok]{background:#2e7d32}.ba-trigger .fa-bib-badge[data-tone=warn]{background:#c62828}" +
    ".fa-rv [hidden],.fa-rv-add [hidden]{display:none!important}" +
    ".fa-rv{border-top:1px dashed #8886;margin:.4rem 10px .6rem;padding-top:.4rem;font-size:.88rem}.fa-rv-btns{display:flex;flex-wrap:wrap;gap:4px}" +
    ".fa-rv-chip{font-size:.8rem}.fa-rv-chip[data-tone=ok]{color:#2e7d32}.fa-rv-chip[data-tone=warn]{color:#c62828}" +
    ".fa-rv-form,.fa-rv-add form{display:flex;flex-direction:column;gap:.4rem;margin-top:.4rem}.fa-rv-f{display:flex;flex-direction:column;gap:.15rem}.fa-rv-f>span{font-weight:600;font-size:.8rem}" +
    ".fa-rv input[type=text],.fa-rv input[type=url],.fa-rv input[type=search],.fa-rv input[type=number],.fa-rv textarea,.fa-rv select{font:inherit;padding:.25rem .4rem;border:1px solid #8888;border-radius:5px;background:transparent;color:inherit;box-sizing:border-box;width:100%}" +
    ".fa-rv .fa-rv-page{width:7rem}.fa-rv fieldset{border:1px solid #8885;border-radius:6px;padding:.3rem .5rem;margin:0}.fa-rv fieldset label{display:inline-block;margin-right:.6rem}" +
    ".fa-rv-hits{list-style:none;padding:0;margin:0}.fa-rv-hit{all:unset;cursor:pointer;display:block;padding:.2rem .3rem;border-radius:4px}.fa-rv-hit:hover,.fa-rv-hit:focus{background:#8882}" +
    ".fa-rv-add{border:1px dashed #8886;border-radius:8px;margin:10px 0;padding:6px 10px}.fa-rv-add>summary{cursor:pointer;font-weight:600}.fa-rv-pdf iframe{width:100%}";
  (document.head || document.documentElement).append(css);

  window.faBibReview = { refsOf: refsOf, summary: summary, open: openPdf, scan: scan };
  summary().then(function (s) { cached = s; later(); });
  new MutationObserver(function (ms) {
    for (var i = 0; i < ms.length; i++) {
      var t = ms[i].target;
      if (t.nodeType === 1 && t.closest && t.closest(".fa-rv")) continue;
      later();
      return;
    }
  }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "aria-selected"] });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", later);
  else later();
})(window.__faBibReviewCfg || {});
