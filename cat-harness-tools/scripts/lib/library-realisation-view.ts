/**
 * How a page shows a library entry's statements beside their realisations —
 * the source's statement (L1), its precise reading in words (L2) and its
 * executable form (L3), with the folio blocks that use each form.
 *
 * @module scripts/lib/library-realisation-view
 *
 * Owner, 2026-11-28: *"when viewing library/ should be able to see KG lean
 * from papers ingested. those should link to folio/ papers"*, and *"when
 * looking a biblio index should also show lean and snapshot (fair use) of
 * paper result and its computable (lean) format. same general process [as]
 * who smart guidelines and figure of decision tree in L1 to DMN in L2"*.
 *
 * The data is `library-realisation/v1`
 * (`schemas/library/library-realisation.ts`). This file names no content
 * type: a Lean declaration and a decision table are drawn by the same code.
 *
 * ## Why a string of browser code
 *
 * As `library-withheld-view.ts`: the library viewer's entry page and the
 * bibliography page both run it inline, and a unit test evaluates the SAME
 * text rather than a re-typed copy. It needs `esc` from the page.
 *
 * ## Three outcomes, never two
 *
 * The file loads and lists statements; the file is ABSENT (404), which means
 * no statement of the entry has been realised yet and draws nothing; or the
 * fetch fails some other way, which is said, because "not realised" and
 * "could not read" must never look the same.
 *
 * @covers none — browser code for a viewer; judges nothing
 */
import { LIBRARY_REALISATION_SITE_DIR } from "../../schemas/library/library-realisation.ts";

export { LIBRARY_REALISATION_SITE_DIR };

export const REALISATION_CSS = String.raw`
.realised { border-left: 3px solid var(--accent, #3b6ea5); padding: .2rem 0 .2rem .8rem; margin: .8rem 0; }
.realised h3 { margin: .1rem 0 .3rem; font-size: 1rem; }
.realised blockquote { margin: .3rem 0; padding: .3rem .6rem; border-left: 2px solid rgba(127,127,127,.4); font-size: .92rem; }
.realised .layer { display: inline-block; min-width: 1.9em; font-size: .72rem; font-weight: 600; border: 1px solid currentColor; border-radius: 3px; padding: 0 .25em; margin-right: .35em; text-align: center; opacity: .8; }
.realised pre.l2 { white-space: pre-wrap; font-size: .85rem; margin: .3rem 0; }
.realised ul.used { margin: .2rem 0 .4rem 1.2rem; padding: 0; }
.realised figure.snap { margin: .3rem 0; }
.realised figure.snap img { display: block; max-width: 100%; height: auto; border: 1px solid rgba(127,127,127,.35); background: #fff; }
.realised .pill { border: 1px solid currentColor; border-radius: 8px; padding: 0 .4em; font-size: .75rem; }
.pill.l3 { font-size: .72rem; }
.real-head { border: 1px solid rgba(127,127,127,.35); border-radius: 6px; padding: .6rem .8rem; margin: .6rem 0 1rem; }
.real-head p { margin: .2rem 0; }
.real-tally { display: flex; flex-wrap: wrap; gap: .4rem 1.2rem; }
.real-tally b { font-size: 1.15rem; }
.ov { margin: .6rem 0 1.2rem; }
.ov-bar { display: flex; height: .7rem; border-radius: .35rem; overflow: hidden; background: rgba(127,127,127,.2); margin: .4rem 0 .6rem; }
.ov-bar span { display: block; height: 100%; }
.ov-key { display: inline-block; width: .7em; height: .7em; border-radius: 2px; margin-right: .35em; vertical-align: baseline; }
.ov-proved { background: #15803d; } .ov-stated { background: #0e7490; } .ov-defect { background: #b91c1c; }
.ov-ingest-linked { background: #b45309; } .ov-paper-cited { background: #1d4ed8; } .ov-none { background: #9ca3af; }
.ov-filter { display: flex; flex-wrap: wrap; gap: .4rem; margin: .5rem 0; }
.ov-filter input { position: absolute; opacity: 0; pointer-events: none; }
.ov-filter label { display: inline-flex; align-items: center; min-height: 2.2rem; padding: 0 .75rem; border: 1px solid rgba(127,127,127,.5); border-radius: 1.1rem; cursor: pointer; font-size: .85rem; }
.ov-filter input:checked + label { background: var(--accent, #3b6ea5); border-color: var(--accent, #3b6ea5); }
.ov-filter input:checked + label span { color: #fff; font-weight: 600; }
.ov-filter input:focus-visible + label { outline: 2px solid var(--accent, #3b6ea5); outline-offset: 2px; }
.ov-table { overflow-x: auto; flex-basis: 100%; }
.ov-table table { border-collapse: collapse; width: 100%; font-size: .9rem; }
.ov-table th, .ov-table td { text-align: left; padding: .35rem .6rem; border-bottom: 1px solid rgba(127,127,127,.25); vertical-align: top; }
.ov-chip { display: inline-block; padding: 0 .5em; border-radius: .6em; font-size: .78rem; font-weight: 600; color: #fff; white-space: nowrap; }
.ov-chip.ov-none { color: #111; }
#ovf-proved:checked ~ .ov-table tr[data-s]:not([data-s="proved"]),
#ovf-stated:checked ~ .ov-table tr[data-s]:not([data-s="stated"]),
#ovf-defect:checked ~ .ov-table tr[data-s]:not([data-s="defect"]),
#ovf-ingest-linked:checked ~ .ov-table tr[data-s]:not([data-s="ingest-linked"]),
#ovf-paper-cited:checked ~ .ov-table tr[data-s]:not([data-s="paper-cited"]),
#ovf-none:checked ~ .ov-table tr[data-s]:not([data-s="none"]) { display: none; }
.ov-places { display: grid; grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr)); gap: .3rem .8rem; margin: .3rem 0; font-size: .9rem; }
`;

export const REALISATION_VIEW_JS = String.raw`
/* REALISATIONS (library-realisation-view.ts): an entry's statements beside
   their L2 and L3 forms. ROOT is the site root, which every href in the file
   is relative to. */
function realisationsHref(dataDir, id){
  return dataDir + "realisations/" + encodeURIComponent(id) + ".json";
}
function fetchRealisations(dataDir, id){
  return fetch(realisationsHref(dataDir, id), {cache: "no-cache"}).then(function(r){
    // A body left unread holds its response open, so the page never goes
    // quiet (Playwright's "networkidle" waits on it): read it and drop it.
    if (r.status === 404) return r.text().then(function(){ return null; });
    if (!r.ok) return r.text().then(function(){ throw new Error("HTTP " + r.status); });
    return r.json();
  });
}
function realisationLink(root, href, text){
  return href ? '<a href="' + esc(root + href) + '">' + text + '</a>' : text;
}
function realisationForm(f, root){
  var status = f.status ? ' <span class="pill' + (f.status === "proved" || f.status === "validated" ? ' ok' : f.status === "defect" ? ' warn' : '') + '">' + esc(f.status) + '</span>' : '';
  var head = '<p><span class="layer">' + esc(f.layer) + '</span>' + esc(f.form) + ' ' +
    realisationLink(root, f.href, '<code>' + esc(f.name) + '</code>') + status + '</p>';
  var l2 = f.description && f.description.text
    ? '<p><span class="layer">' + esc(f.description.layer) + '</span>in words (its doc comment or description)</p><pre class="l2">' + esc(f.description.text) + '</pre>'
    : '';
  var used = f.usedBy || [];
  var uses = used.length
    ? '<p class="note">Used in the folio:</p><ul class="used">' + used.map(function(u){
        return '<li>' + realisationLink(root, u.href, esc(u.title || u.label)) + ' <span class="note">(' + esc(u.how) +
          (u.document ? ', ' + esc(u.document) : '') + ')</span></li>';
      }).join("") + '</ul>'
    : '<p class="note">No folio block formalises or cites it yet.</p>';
  /* Layers in order: the words (L2) above the form they read (L3). */
  return l2 + head + uses;
}
/* One statement: the source's words first (an excerpt, quoted to identify
   the result, and said to be one), then each form. blockHref(blockId) gives
   the statement's row on this page, or null. */
function realisedStatementHtml(s, root, blockHref){
  var label = [s.kind, s.number].filter(Boolean).join(" ");
  label = label ? label.charAt(0).toUpperCase() + label.slice(1) : s.claim;
  var where = [s.section, s.pages ? "p. " + s.pages : ""].filter(Boolean).join(", ");
  var row = s.block && blockHref ? blockHref(s.block) : null;
  var title = '<h3>' + (row ? '<a href="' + esc(row) + '">' + esc(label) + '</a>' : esc(label)) +
    (s.name ? ' <span class="note">' + esc(s.name) + '</span>' : '') +
    (s.rung ? ' <span class="pill' + (s.rung === "proved" ? ' ok' : s.rung === "defect" ? ' warn' : '') + '">' + esc(s.rung) + '</span>' : '') + '</h3>';
  var ex = s.excerpt && s.excerpt.text
    ? '<p><span class="layer">' + esc(s.excerpt.layer || "L1") + '</span>the source' + (where ? ', ' + esc(where) : '') + '</p>' +
      '<blockquote>' + esc(s.excerpt.text) + (s.excerpt.truncated ? ' …' : '') + '</blockquote>' +
      '<p class="note">' + (s.excerpt.truncated ? 'An excerpt, ' : 'Quoted ') + 'to identify the result; the full text is the source’s.</p>'
    : '';
  /* The same statement as printed: a formula seldom survives text extraction. */
  var sn = s.snapshot && s.snapshot.href
    ? '<figure class="snap"><img loading="lazy" src="' + esc(root + s.snapshot.href) + '" alt="' + esc(label + ', as printed in the source') + '"' +
        (s.snapshot.width ? ' width="' + esc(s.snapshot.width) + '"' : '') + (s.snapshot.height ? ' height="' + esc(s.snapshot.height) + '"' : '') + '>' +
      '<figcaption class="note">As printed' + (s.snapshot.page ? ', page ' + esc(s.snapshot.page) + ' of the source PDF' : '') +
        (s.snapshot.truncated ? ', cut to half a page' : '') + ': a snapshot to identify the result' +
        (s.snapshot.context && (s.snapshot.context[0] || s.snapshot.context[1])
          ? ', with the lines around it' + (s.snapshot.marked ? '; the bars in the margins mark the statement' : '')
          : '') + '.</figcaption></figure>'
    : '';
  return '<div class="realised" id="real-' + esc(String(s.claim).replace(/[^A-Za-z0-9_-]+/g, "-")) + '">' + title + ex + sn +
    (s.realisations || []).map(function(f){ return realisationForm(f, root); }).join("") + '</div>';
}
/* The paper's own card above its Lean: who wrote it, where to read it, and
   how far each cited result has got (owner, 2026-12-04: fair use only, with
   links back to the source). Rungs come from cited-result-escalation. */
var RUNG_WORDS = [["proved", "proved"], ["stated", "stated as a named hypothesis"], ["extracted", "claim node only"], ["defect", "defect (sorry or axiom)"]];
function realisationHeadHtml(doc, noTally){
  var src = doc && doc.source, ss = (doc && doc.statements) || [];
  var card = "";
  if (src && src.title) {
    var who = (src.authors || []).join(", ");
    var pub = [src.container, src.issued].filter(Boolean).join(", ");
    card = '<p><b>' + esc(src.title) + '</b>' + (who ? ' — ' + esc(who) : '') + (pub ? ' <span class="note">(' + esc(pub) + ')</span>' : '') + '</p>' +
      (src.url ? '<p>Read the source: <a href="' + esc(src.url) + '">' + esc(src.url) + '</a></p>' : '') +
      '<p class="note">Quoted here only to identify each result; the text is the authors’.</p>';
  }
  var counts = {};
  ss.forEach(function(s){ if (s.rung) counts[s.rung] = (counts[s.rung] || 0) + 1; });
  var tally = noTally ? "" : RUNG_WORDS.filter(function(r){ return counts[r[0]]; }).map(function(r){
    return '<span><b>' + counts[r[0]] + '</b> ' + esc(r[1]) + '</span>';
  }).join("");
  if (!card && !tally) return "";
  return '<div class="real-head">' + card + (tally ? '<p class="real-tally">' + tally + '</p>' : '') + '</div>';
}
/* THE OVERVIEW: every numbered statement of the entry with how far its
   formal form has got, not only the realised ones (owner, 2026-12-04: a
   per-paper overview for every ingested paper). Numbers, kinds and pages
   only: it quotes nothing. The filter is radio buttons and CSS, so it works
   inside innerHTML with no handler. */
var OVERVIEW_WORDS = [
  ["proved", "Proved", "a declaration names the result and proves it, with no sorry"],
  ["stated", "Stated", "a named hypothesis states it; not yet proved"],
  ["defect", "Defect", "a sorry or an axiom carries it"],
  ["ingest-linked", "Unconfirmed match", "ingestion matched a declaration by name; nothing links it to the result, so it is not counted as proved"],
  ["paper-cited", "Not in Lean yet", "the folio cites the paper, but no declaration names this result"],
  ["none", "Not formalised", "neither cited nor formalised"]
];
function overviewLabel(r){
  var l = [r.kind, r.number].filter(Boolean).join(" ");
  return l ? l.charAt(0).toUpperCase() + l.slice(1) : r.claim;
}
function overviewHtml(doc, root, blockHref){
  var ov = doc && doc.overview;
  if (!ov || !ov.results) return "";
  var rows = ov.results, n = rows.length, tally = ov.tally || {};
  var realised = {};
  ((doc && doc.statements) || []).forEach(function(s){ realised[s.claim] = true; });
  var present = OVERVIEW_WORDS.filter(function(w){ return tally[w[0]]; });
  var bar = n ? '<div class="ov-bar" role="img" aria-label="' + esc(present.map(function(w){ return tally[w[0]] + " " + w[1].toLowerCase(); }).join(", ")) + '">' +
    present.map(function(w){ return '<span class="ov-' + w[0] + '" style="width:' + (100 * tally[w[0]] / n).toFixed(2) + '%"></span>'; }).join("") + '</div>' : '';
  /* Divs, not a list: a theme's list bullets would sit beside the colour keys. */
  var key = '<div class="ov-places">' + present.map(function(w){
    return '<div title="' + esc(w[2]) + '"><span class="ov-key ov-' + w[0] + '" aria-hidden="true"></span>' + esc(w[1]) + ': <b>' + tally[w[0]] + '</b></div>';
  }).join("") + '</div>';
  var skipped = Object.keys(ov.notListed || {}).filter(function(k){ return ov.notListed[k]; }).map(function(k){ return ov.notListed[k] + " " + k + (ov.notListed[k] === 1 ? "" : "s"); });
  var lead = '<p class="note">' + n + ' numbered result' + (n === 1 ? '' : 's') + (skipped.length ? ', plus ' + esc(skipped.join(", ")) + ' not listed' : '') +
    '. Only numbers and pages are listed here; the statements are the authors’.</p>';
  var filter = n > 1 && present.length > 1 ? '<input type="radio" name="ovf" id="ovf-all" checked><label for="ovf-all"><span>All ' + n + '</span></label>' +
    present.map(function(w){ return '<input type="radio" name="ovf" id="ovf-' + w[0] + '"><label for="ovf-' + w[0] + '"><span>' + esc(w[1]) + ' ' + tally[w[0]] + '</span></label>'; }).join("") : '';
  var words = {}; OVERVIEW_WORDS.forEach(function(w){ words[w[0]] = w; });
  var body = rows.map(function(r){
    var w = words[r.status] || [r.status, r.status, ""];
    var label = esc(overviewLabel(r));
    var to = realised[r.claim] ? "#real-" + String(r.claim).replace(/[^A-Za-z0-9_-]+/g, "-") : (r.block && blockHref ? blockHref(r.block) : null);
    var lean = (r.lean || []).map(function(f){
      /* The last part of the name, in full on hover: the column stays narrow. */
      var name = '<code title="' + esc(f.name) + '">' + esc(String(f.name).split(".").pop()) + '</code>';
      return (f.href ? '<a href="' + esc(root + f.href) + '">' + name + '</a>' : name) + (f.status === "unconfirmed" ? ' <span class="note">(unconfirmed)</span>' : '');
    }).join("<br>");
    return '<tr data-s="' + esc(r.status) + '"><td>' + (to ? '<a href="' + esc(to) + '">' + label + '</a>' : label) + '</td>' +
      '<td>' + (r.pages ? 'p. ' + esc(r.pages) : '') + '</td>' +
      '<td><span class="ov-chip ov-' + esc(r.status) + '" title="' + esc(w[2]) + '">' + esc(w[1]) + '</span></td>' +
      '<td>' + (lean || '<span class="note">—</span>') + '</td></tr>';
  }).join("");
  var table = n ? '<div class="ov-table"><table><thead><tr><th scope="col">Result</th><th scope="col">Pages</th><th scope="col">Lean</th><th scope="col">Declaration</th></tr></thead><tbody>' + body + '</tbody></table></div>' : '';
  var cb = ov.citedBy, places = (cb && cb.places) || [];
  /* The directories' common leading part is said once, so each place reads short. */
  var common = places.length > 1 ? places.map(function(p){ return p.path.split("/"); }).reduce(function(a, b){
    var i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++; return a.slice(0, i);
  }) : [];
  var cut = common.length ? common.join("/") + "/" : "";
  var cited = places.length ? '<h3>Where the folio cites this paper <span class="note">(' + cb.files + ' file' + (cb.files === 1 ? '' : 's') +
      (cut ? ', under ' + esc(cut) : '') + ')</span></h3><div class="ov-places">' +
    places.map(function(p){
      var t = esc(p.path.slice(cut.length) || p.path) + ' <span class="note">' + p.files + '</span>';
      return '<div>' + (p.href ? '<a href="' + esc(p.href) + '">' + t + '</a>' : t) + '</div>';
    }).join("") + '</div>' : '';
  /* The radios sit beside the table, so a checked one can hide the other rows (CSS ~). */
  var list = table ? '<div class="ov-filter"' + (filter ? ' role="group" aria-label="Show results by Lean status"' : '') + '>' + filter + table + '</div>' : '';
  return '<div class="ov">' + bar + key + lead + list + cited + '</div>';
}
function realisationsHtml(doc, root, blockHref, heading){
  var ss = (doc && doc.statements) || [];
  var ov = heading === false ? "" : overviewHtml(doc, root, blockHref);
  if (!ss.length && !ov) return "";
  if (heading === false) return ss.map(function(s){ return realisedStatementHtml(s, root, blockHref); }).join("");
  var detail = ss.length ? '<p class="note">Each result as the source gives it (L1), its reading in words (L2) and its executable form (L3).</p>' +
    ss.map(function(s){ return realisedStatementHtml(s, root, blockHref); }).join("") : '';
  if (ov) {
    var n = doc.overview.results.length;
    return '<h2>This paper’s Lean <span class="note">(' + n + ' result' + (n === 1 ? '' : 's') + ')</span></h2>' + realisationHeadHtml(doc, true) + ov +
      (detail ? '<h3>Cited results, as printed and formalised <span class="note">(' + ss.length + ')</span></h3>' + detail : '');
  }
  return '<h2>This paper’s Lean <span class="note">(' + ss.length + ' cited result' + (ss.length === 1 ? '' : 's') + ')</span></h2>' +
    realisationHeadHtml(doc) + detail;
}
/* A badge on the statement's own row in the block table, pointing up at it. */
function markRealisedRows(doc, rowId){
  ((doc && doc.statements) || []).forEach(function(s){
    if (!s.block) return;
    var tr = document.getElementById(rowId(s.block));
    if (!tr || tr.querySelector(".pill.l3")) return;
    var cell = tr.querySelector("td.bt") || tr.lastElementChild;
    if (!cell) return;
    var forms = (s.realisations || []).map(function(f){ return f.form; }).filter(function(x, i, a){ return a.indexOf(x) === i; });
    var a = document.createElement("a");
    a.className = "pill ok l3";
    a.href = "#real-" + String(s.claim).replace(/[^A-Za-z0-9_-]+/g, "-");
    a.textContent = "L3: " + forms.join(", ");
    cell.insertBefore(a, cell.firstChild);
  });
}
`;
