/**
 * The shared QA report page: one renderer for every QA report in every
 * harness (Lean volume QA, block QA, test reports, lint, locale QA, CI and
 * repository health, IRIS and FHIR runs).
 *
 * @module pipeline/qa-report-page
 *
 * A report is turned into a {@link QaPage} by a small adapter (see
 * {@link qaPageFromKgQa} for `kg-qa/v1`), and {@link renderQaReportPage}
 * writes one self-contained HTML page from it. The layout follows the
 * Miller's-law rules for QA reports (cat-harness `ui-core/chunk-capacity.md`
 * §QA reports) and the owner's choices on the wireframes in
 * folio-assistant-sci `docs/proposals/lean-volume-qa-page/`:
 *
 * - a status line, then 3–5 groups organised by what the reader must do, with
 *   bars on one common scale and severity shown by a symbol (✗ fail, ! warn,
 *   · suggestion), never by colour alone;
 * - a switch between two views, "by <axis>" (chapter, file, locale…) and
 *   "by check";
 * - filters by severity, group and check, and a text search over where and message;
 * - long lists show five rows and a "Show N more" button;
 * - each finding expands, on demand, into a panel linking the source content,
 *   the test that produced it, the QA report entry, and where the fix is made
 *   (process and skill).
 *
 * Messages are shown IN FULL, never cut: a finding is only actionable if the
 * reader can see the items it names (convention `actionable-check-message`).
 *
 * The page needs no server and no network: the findings travel in a JSON
 * island, and the bucket, row and detail functions below run both here (for
 * the first view, so the page reads without JavaScript) and in the browser
 * (view switch, show-more, detail panels). They therefore close over nothing.
 */
import type { KgQaReport } from "../schemas/sdlc/kg-qa";

export type QaSeverity = "fail" | "warn" | "advisory";

export interface QaPageCheck {
  id: string;
  title: string;
  /** What the check asserts, in one sentence. */
  what?: string;
  severity: QaSeverity;
  /** Title of the group (one of {@link QaPage.groups}). */
  group: string;
  /** Path or URL of the tool that runs the check. */
  tool?: string;
  /** URL of the tool's source, opened from the test's drop-down. */
  toolHref?: string;
  /** URL of the skill, and of the process, that the check and its fix follow. */
  skillHref?: string;
  fixHref?: string;
  /** Skill that defines the check. */
  skill?: string;
  /** Process in which a finding of this check is fixed. */
  fixProcess?: string;
  /** Skill to follow while fixing. */
  fixSkill?: string;
  /** What to change, in one sentence. */
  fixHint?: string;
}

export interface QaPageFinding {
  check: string;
  /** Severity, when it differs from the check's. */
  severity?: QaSeverity;
  /** Human-readable location ("Algebra › Groups › nar-intro"). */
  where: string;
  /** The message, shown in full. */
  detail: string;
  /** Bucket value per axis key, e.g. `{ chapter: "Groups" }`. */
  axes?: Record<string, string>;
  /**
   * Where the content is. `raw` is a URL the page may fetch for the source
   * text, and `line` the line the finding is at, so the source drop-down can
   * show the lines around it.
   */
  content?: { path?: string; rendered?: string; view?: string; edit?: string; raw?: string; line?: number };
  run?: { report?: string; commit?: string; at?: string; log?: string };
  fix?: { hint?: string; process?: string; skill?: string };
  history?: string;
}

export interface QaPage {
  title: string;
  /** Breadcrumb under "QA reports". */
  crumb?: string;
  /** Group titles in display order (3–5). */
  groups: string[];
  checks: QaPageCheck[];
  findings: QaPageFinding[];
  /** The "by <axis>" views. A "check" view is always added. */
  axes: { key: string; label: string }[];
  /** Change since the last run, e.g. "+3 since 2026-12-03". */
  delta?: string;
  /** Run line, e.g. "main@5ac408c · 2026-12-04 07:50 UTC". */
  run?: string;
  /** Items only a person can check. */
  manual?: string[];
  /** Link to the raw report, offered beside every list. */
  rawHref?: string;
  /** The I/O contract the findings follow. */
  contract?: { label: string; href?: string };
  /** Other views of the same results, such as a tool's own report page, linked beside the raw report. */
  links?: { label: string; href: string }[];
}

const PAGE_SIZE = 5;
const BUCKETS_SHOWN = 12;

// ---- functions shared with the browser: no closures, no imports ----

function esc(s: unknown): string {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
}

function sevOf(f: QaPageFinding, checks: Record<string, QaPageCheck>): QaSeverity {
  return f.severity ?? checks[f.check]?.severity ?? "warn";
}

/** Findings grouped for one view, largest bucket first (group order for "check"). */
function bucketsFor(page: QaPage, view: string): [string, number[]][] {
  const checks: Record<string, QaPageCheck> = {};
  for (const c of page.checks) checks[c.id] = c;
  const out = new Map<string, number[]>();
  if (view === "check") for (const g of page.groups) out.set(g, []);
  page.findings.forEach((f, i) => {
    const key = view === "check" ? (checks[f.check]?.group ?? "Other") : (f.axes?.[view] ?? "(none)");
    if (!out.has(key)) out.set(key, []);
    out.get(key)!.push(i);
  });
  const list = [...out.entries()].filter(([, v]) => v.length);
  return view === "check" ? list : list.sort((a, b) => b[1].length - a[1].length);
}

export function detailHtml(page: QaPage, i: number): string {
  const f = page.findings[i]!;
  let c: QaPageCheck | undefined;
  for (const x of page.checks) if (x.id === f.check) c = x;
  const sev = f.severity ?? c?.severity ?? "warn";
  const sym = { fail: "✗", warn: "!", advisory: "·" }[sev];
  const a = (href: string | undefined, text: string) => (href ? `<a href="${esc(href)}">${esc(text)}</a>` : "");
  const join = (parts: string[]) => parts.filter(Boolean).join(" · ");
  const ct = f.content ?? {};
  const run = f.run ?? {};
  const fix = { hint: f.fix?.hint ?? c?.fixHint, process: f.fix?.process ?? c?.fixProcess, skill: f.fix?.skill ?? c?.fixSkill };
  // Each line is a drop-down: its summary is the short form, and opening it
  // loads the rest (sectionHtml, then anything it fetches).
  const sec = (key: string, label: string, summary: string) =>
    `<details class="qa-sec" data-sec="${key}" data-i="${i}"><summary><span class="qa-sec-k">${label}</span><span>${summary}</span></summary><div class="qa-sec-body"></div></details>`;
  return (
    `<div class="qa-what"><span class="qa-sec-k">What failed</span><span>${sym} ${esc(sev)} · <b>${esc(c?.title ?? f.check)}</b>${c?.what ? ` — ${esc(c.what)}` : ""}<br>${esc(f.detail)}</span></div>` +
    sec("source", "Source content", `${esc(f.where)}<br>${join([a(ct.rendered, "Open rendered"), a(ct.view, "View source"), a(ct.edit, "Edit")]) || "no link recorded"}`) +
    sec("test", "Test", join([`<b>${esc(c?.title ?? f.check)}</b>`, c?.tool ? `tool <code>${esc(c.tool)}</code>` : ""])) +
    sec("report", "QA report", join([run.report ? `<a href="${esc(run.report)}"><code>${esc(run.report)}</code></a>` : "", esc(join([run.commit ?? "", run.at ?? ""])), page.contract ? `contract ${esc(page.contract.label)}` : ""]) || "not recorded") +
    sec("fix", "How to fix", esc(fix.hint ?? "not recorded")) +
    `<div class="qa-what"><span class="qa-sec-k">History</span><span>${esc(f.history ?? "first seen this run")}</span></div>`
  );
}

/** The body of one drop-down of a finding's panel. Anything to fetch is named by a `data-fetch` element, which the page script fills. */
export function sectionHtml(page: QaPage, i: number, key: string): string {
  const f = page.findings[i]!;
  let c: QaPageCheck | undefined;
  for (const x of page.checks) if (x.id === f.check) c = x;
  const a = (href: string | undefined, text: string) => (href ? `<a href="${esc(href)}">${esc(text)}</a>` : "");
  const dl = (rows: [string, string][]) => `<dl class="qa-dl">${rows.filter(([, v]) => v).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join("")}</dl>`;
  const others = (same: (g: QaPageFinding) => boolean, label: string) => {
    const idx: number[] = [];
    page.findings.forEach((g, j) => { if (j !== i && same(g)) idx.push(j); });
    if (!idx.length) return `<p class="qa-mute">No other finding ${label}.</p>`;
    const shown = idx.slice(0, 10).map((j) => `<li>${esc(page.findings[j]!.where)} — ${esc(page.findings[j]!.detail)}</li>`).join("");
    return `<p><b>${idx.length} other finding${idx.length === 1 ? "" : "s"} ${label}</b>${idx.length > 10 ? ` (first 10 shown; filter by check or search to see all)` : ""}</p><ul>${shown}</ul>`;
  };
  const ct = f.content ?? {};
  const run = f.run ?? {};
  if (key === "source") {
    const line = ct.line ?? Number((/:(\d+)(?::\d+)?(?: ›|$)/.exec(f.where) ?? [])[1] ?? 0);
    return (
      dl([["Location", esc(f.where)], ["File", ct.path ? `<code>${esc(ct.path)}</code>` : ""], ["Links", [a(ct.rendered, "Open rendered"), a(ct.view, "View source"), a(ct.edit, "Edit")].filter(Boolean).join(" · ")]]) +
      (ct.raw ? `<div data-fetch="${esc(ct.raw)}" data-kind="source" data-line="${line || ""}"><p class="qa-mute">Loading the source…</p></div>` : "") +
      others((g) => !!ct.path && g.content?.path === ct.path, "in this file")
    );
  }
  if (key === "test") {
    return (
      dl([
        ["Check", `<code>${esc(f.check)}</code>`],
        ["Asserts", esc(c?.what ?? "")],
        ["Group", esc(c?.group ?? "")],
        ["Severity", esc(f.severity ?? c?.severity ?? "")],
        ["Tool", c?.tool ? (c.toolHref ? `<a href="${esc(c.toolHref)}"><code>${esc(c.tool)}</code></a>` : `<code>${esc(c.tool)}</code>`) : ""],
        ["Skill", c?.skill ? (c.skillHref ? a(c.skillHref, c.skill) : esc(c.skill)) : ""],
        ["Contract", page.contract ? (page.contract.href ? a(page.contract.href, page.contract.label) : esc(page.contract.label)) : ""],
      ]) + others((g) => g.check === f.check, "from this check")
    );
  }
  if (key === "report") {
    return (
      dl([["Report", run.report ? a(run.report, run.report) : "not recorded"], ["Commit", esc(run.commit ?? "")], ["Run at", esc(run.at ?? "")], ["Run log", a(run.log, run.log ?? "")], ["Raw report", a(page.rawHref, page.rawHref ?? "")]]) +
      (run.report && /\.json($|[?#])/.test(run.report) ? `<div data-fetch="${esc(run.report)}" data-kind="json"><p class="qa-mute">Loading the report…</p></div>` : "")
    );
  }
  const fix = { hint: f.fix?.hint ?? c?.fixHint, process: f.fix?.process ?? c?.fixProcess, skill: f.fix?.skill ?? c?.fixSkill };
  return dl([
    ["What to change", esc(fix.hint ?? "not recorded")],
    ["Process", fix.process ? (c?.fixHref ? a(c.fixHref, fix.process) : esc(fix.process)) : ""],
    ["Skill", esc(fix.skill ?? "")],
    ["Edit", a(ct.edit, "Edit the source")],
  ]);
}

function rowsHtml(page: QaPage, idx: number[], shown: number): string {
  const order = { fail: 0, warn: 1, advisory: 2 } as Record<string, number>;
  const checks: Record<string, QaPageCheck> = {};
  for (const c of page.checks) checks[c.id] = c;
  const sev = (i: number) => page.findings[i]!.severity ?? checks[page.findings[i]!.check]?.severity ?? "warn";
  const sorted = [...idx].sort((x, y) => order[sev(x)]! - order[sev(y)]!);
  const sym = { fail: "✗", warn: "!", advisory: "·" } as Record<string, string>;
  let h = "";
  for (const i of sorted.slice(0, shown)) {
    const f = page.findings[i]!;
    h += `<details class="qa-row" data-i="${i}"><summary title="Show full details"><span class="qa-sev" title="${sev(i)}">${sym[sev(i)]}</span> <span class="qa-where">${esc(f.where)}</span><span class="qa-msg">${esc(f.detail)}</span><span class="qa-open">Details ▸</span></summary><div class="qa-body"></div></details>`;
  }
  if (sorted.length > shown) {
    const more = Math.min(25, sorted.length - shown);
    h += `<p class="qa-more-row"><button type="button" class="qa-more" data-idx="${sorted.join(",")}" data-shown="${shown}">Show ${more} more</button> <span class="qa-mute">${shown} of ${sorted.length} shown</span></p>`;
  }
  return h;
}

function bucketsHtml(page: QaPage, view: string, bucketsShown: number, pageSize: number): string {
  const checks: Record<string, QaPageCheck> = {};
  for (const c of page.checks) checks[c.id] = c;
  const b = bucketsFor(page, view);
  const mx = Math.max(1, ...b.map(([, v]) => v.length));
  let h = "";
  b.slice(0, bucketsShown).forEach(([name, idx], n) => {
    const byCheck = new Map<string, number[]>();
    for (const i of idx) {
      const k = page.findings[i]!.check;
      if (!byCheck.has(k)) byCheck.set(k, []);
      byCheck.get(k)!.push(i);
    }
    let inner = "";
    const rank = (k: string) => ({ fail: 0, warn: 1, advisory: 2 } as Record<string, number>)[checks[k]?.severity ?? "warn"]!;
    // Worst severity first, then the largest: a bucket opens on what blocks.
    [...byCheck.entries()].sort((x, y) => rank(x[0]) - rank(y[0]) || y[1].length - x[1].length).forEach(([k, l], m) => {
      const c = checks[k];
      inner += `<details class="qa-check"${n === 0 && m === 0 ? " open" : ""}><summary><b>${esc(c?.title ?? k)}</b> — ${l.length}${c?.what ? `<br><span class="qa-mute">${esc(c.what)}</span>` : ""}</summary><div>${rowsHtml(page, l, pageSize)}</div></details>`;
    });
    h += `<details class="qa-bucket"${n === 0 ? " open" : ""}><summary><b>${esc(name)}</b> <span class="qa-bar" style="width:${Math.round((160 * idx.length) / mx)}px"></span> ${idx.length}</summary><div>${inner}</div></details>`;
  });
  if (b.length > bucketsShown) h += `<p><button type="button" class="qa-more-buckets" data-shown="${bucketsShown}">Show ${b.length - bucketsShown} more</button> <span class="qa-mute">${bucketsShown} of ${b.length} shown</span></p>`;
  return h;
}

// ---- server side ----

const CSS = `
.qa{max-width:1100px;margin:0 auto;padding:16px;font:15px/1.45 system-ui,sans-serif;color:var(--qa-ink,#1b1b1b);background:var(--qa-bg,#fff)}
.qa h1{font-size:24px;margin:8px 0}.qa h2{font-size:18px;margin:20px 0 8px}
.qa-mute{color:var(--qa-mute,#5f5f5f)}.qa code{font-size:13px}
.qa-groups{border-collapse:collapse;width:100%}.qa-groups td{padding:4px 6px;vertical-align:middle}
.qa-bar{display:inline-block;height:10px;background:currentColor;vertical-align:middle;margin:0 6px}
.qa-filters{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:12px 0}
.qa-filters label{display:inline-flex;align-items:center;gap:4px;min-height:44px}
.qa-filters select,.qa-filters input[type=search]{min-height:40px;font:inherit;padding:4px 8px}
.qa-filters input[type=search]{min-width:14em}
.qa-seg{display:inline-flex;border:1px solid currentColor;margin:12px 0 4px}
.qa-seg button{min-height:44px;padding:10px 16px;border:0;background:none;color:inherit;font:inherit;cursor:pointer}
.qa-seg button[aria-pressed=true]{background:var(--qa-ink,#1b1b1b);color:var(--qa-bg,#fff)}
.qa details{border:1px solid var(--qa-line,#d0d0d0);margin:6px 0}.qa summary{padding:10px;cursor:pointer;min-height:24px}
.qa details>div{padding:0 12px 12px}.qa-row summary{display:grid;grid-template-columns:2em minmax(10em,30%) 1fr auto;gap:8px;cursor:pointer}.qa-row summary:hover{background:var(--qa-hover,#f3f6fb)}
.qa-what,.qa-sec>summary{display:grid;grid-template-columns:9em 1fr;gap:8px;padding:6px 0}.qa-sec-k{font-weight:600;color:var(--qa-mute,#5f5f5f)}
.qa-sec>summary{cursor:pointer}.qa-sec>summary .qa-sec-k::before{content:"▸ ";color:var(--qa-link,#1a56b0)}.qa-sec[open]>summary .qa-sec-k::before{content:"▾ "}
.qa-sec-body{margin:0 0 8px 9em;padding:8px 12px;border-left:3px solid var(--qa-line,#d0d7de);background:var(--qa-bg,#fff)}
.qa-dl{display:grid;grid-template-columns:8em 1fr;gap:4px 8px;margin:0}.qa-dl dt{color:var(--qa-mute,#5f5f5f)}.qa-dl dd{margin:0}
.qa-src{font:12px/1.4 ui-monospace,monospace;white-space:pre;overflow:auto;max-height:24em;margin:8px 0}.qa-src .hl{background:#fff3b0;display:inline-block;min-width:100%}
.qa-open{color:var(--qa-link,#1a56b0);white-space:nowrap;font-size:13px}.qa-row[open] .qa-open{visibility:hidden}
.qa-msg{overflow-wrap:anywhere}.qa-body{background:var(--qa-fill,#f4f4f4)}
.qa button.qa-more,.qa button.qa-more-buckets{min-height:44px;padding:8px 14px}
@media(max-width:700px){.qa-row summary{grid-template-columns:2em 1fr}.qa-msg,.qa-open{grid-column:2}}
@media(prefers-color-scheme:dark){.qa{--qa-ink:#eaeaea;--qa-bg:#161616;--qa-mute:#a8a8a8;--qa-line:#3a3a3a;--qa-fill:#222}}
`;

const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Render one QA report page. `view` picks the view shown first. */
export function renderQaReportPage(page: QaPage, view = page.axes[0]?.key ?? "check"): string {
  const checks: Record<string, QaPageCheck> = {};
  for (const c of page.checks) checks[c.id] = c;
  const sev = (f: QaPageFinding) => sevOf(f, checks);
  const n = (s: QaSeverity) => page.findings.filter((f) => sev(f) === s).length;
  const blocking = n("fail") + n("warn");
  const perGroup = page.groups.map((g) => {
    const fs = page.findings.filter((f) => checks[f.check]?.group === g);
    return { g, blocking: fs.filter((f) => sev(f) !== "advisory").length, advisory: fs.filter((f) => sev(f) === "advisory").length, nChecks: page.checks.filter((c) => c.group === g).length };
  });
  const mx = Math.max(1, ...perGroup.map((x) => x.blocking));
  const axes = [...page.axes.filter((a) => a.key !== "check"), { key: "check", label: "check" }];
  const status = [
    blocking ? "<b>✗ Not passing</b>" : "<b>✓ Passing</b>",
    plural(n("fail"), "failure"),
    plural(n("warn"), "warning"),
    plural(n("advisory"), "suggestion"),
    page.delta ? esc(page.delta) : "",
    page.run ? esc(page.run) : "",
    page.rawHref ? `<a href="${esc(page.rawHref)}">raw report</a>` : "",
    ...(page.links ?? []).map((l) => `<a href="${esc(l.href)}">${esc(l.label)}</a>`),
  ].filter(Boolean).join(" · ");
  const groups = perGroup
    .map((x) => `<tr><td style="width:38%"><b>${esc(x.g)}</b> <span class="qa-mute">· ${plural(x.nChecks, "check")}</span></td><td><span class="qa-bar" style="width:${Math.round((260 * x.blocking) / mx)}px"></span>${x.blocking ? x.blocking : "✓ 0"}${x.advisory ? ` <span class="qa-mute">· ${plural(x.advisory, "suggestion")}</span>` : ""}</td></tr>`)
    .join("");
  const manual = page.manual?.length ? `<tr><td><b>Checked by hand</b> <span class="qa-mute">· ${plural(page.manual.length, "item")}</span></td><td>☐ ${page.manual.length} to confirm</td></tr>` : "";
  const seg = axes.map((a) => `<button type="button" data-view="${esc(a.key)}" aria-pressed="${a.key === view}">By ${esc(a.label)}</button>`).join("");
  const label = axes.find((a) => a.key === view)?.label ?? view;
  const data = JSON.stringify(page).replace(/</g, "\\u003c");
  const script = [esc, bucketsFor, detailHtml, sectionHtml, rowsHtml, bucketsHtml].map((f) => f.toString()).join("\n");
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(page.title)}</title><style>${CSS}</style><body><main class="qa">
<p class="qa-mute">QA reports${page.crumb ? ` › ${esc(page.crumb)}` : ""}</p><h1>${esc(page.title)}</h1>
<p>${status}</p>
<table class="qa-groups">${groups}${manual}</table>
<form class="qa-filters" id="qa-filters" role="search" aria-label="Filter problems" onsubmit="return false">
<label><input type="checkbox" name="sev" value="fail" checked> ✗ failures</label>
<label><input type="checkbox" name="sev" value="warn" checked> ! warnings</label>
<label><input type="checkbox" name="sev" value="advisory" checked> · suggestions</label>
<select name="group" aria-label="Group"><option value="">All groups</option>${page.groups.map((g) => `<option>${esc(g)}</option>`).join("")}</select>
<select name="check" aria-label="Check"><option value="">All checks</option>${page.checks.filter((c) => page.findings.some((f) => f.check === c.id)).map((c) => `<option value="${esc(c.id)}">${esc(c.title)}</option>`).join("")}</select>
<input type="search" name="q" placeholder="Search where or message" aria-label="Search">
<span class="qa-mute" id="qa-count" aria-live="polite"></span>
</form>
<div class="qa-seg" role="group" aria-label="Group by">${seg}</div>
<h2 id="qa-heading">Problems by ${esc(label)}</h2>
<div id="qa-buckets">${bucketsHtml(page, view, BUCKETS_SHOWN, PAGE_SIZE)}</div>
${page.manual?.length ? `<h2>Checked by hand</h2><ul>${page.manual.map((m) => `<li>☐ ${esc(m)}</li>`).join("")}</ul>` : ""}
<script type="application/json" id="qa-data">${data}</script>
<script>
${script}
(function () {
  var full = JSON.parse(document.getElementById("qa-data").textContent), page = full;
  var root = document.getElementById("qa-buckets"), view = ${JSON.stringify(view)};
  var form = document.getElementById("qa-filters"), last = "fail,warn,advisory|||";
  function draw(n) { root.innerHTML = bucketsHtml(page, view, n, ${PAGE_SIZE}); }
  // Filters narrow the findings, then the same functions redraw the view.
  function filter() {
    var sev = Array.prototype.filter.call(form.querySelectorAll("input[name=sev]"), function (x) { return x.checked; }).map(function (x) { return x.value; });
    var g = form.group.value, c = form.check.value, q = form.q.value.trim().toLowerCase();
    // "change" also fires when the search box loses focus: redraw only on a
    // real change, or a click on a row would close it again.
    var key = [sev.join(), g, c, q].join("|");
    if (key === last) return;
    last = key;
    var ck = {}; full.checks.forEach(function (x) { ck[x.id] = x; });
    var fs = full.findings.filter(function (f) {
      var s = f.severity || (ck[f.check] && ck[f.check].severity) || "warn";
      return sev.indexOf(s) >= 0 && (!g || (ck[f.check] && ck[f.check].group) === g) && (!c || f.check === c) &&
        (!q || (f.where + " " + f.detail + " " + f.check).toLowerCase().indexOf(q) >= 0);
    });
    page = Object.assign({}, full, { findings: fs });
    document.getElementById("qa-count").textContent = fs.length === full.findings.length ? "" : fs.length + " of " + full.findings.length + " shown";
    draw(${BUCKETS_SHOWN});
  }
  form.addEventListener("input", filter);
  form.addEventListener("change", filter);
  document.querySelectorAll(".qa-seg button").forEach(function (b) {
    b.addEventListener("click", function () {
      view = b.dataset.view;
      document.querySelectorAll(".qa-seg button").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
      document.getElementById("qa-heading").textContent = "Problems by " + b.textContent.replace(/^By /, "");
      draw(${BUCKETS_SHOWN});
    });
  });
  root.addEventListener("toggle", function (e) {
    var d = e.target;
    if (d.classList && d.classList.contains("qa-row") && d.open) {
      var body = d.querySelector(".qa-body");
      if (!body.innerHTML) body.innerHTML = detailHtml(page, Number(d.dataset.i));
    } else if (d.classList && d.classList.contains("qa-sec") && d.open) {
      var sb = d.querySelector(".qa-sec-body");
      if (sb.innerHTML) return;
      sb.innerHTML = sectionHtml(page, Number(d.dataset.i), d.dataset.sec);
      sb.querySelectorAll("[data-fetch]").forEach(load);
    }
  }, true);
  // Loads what a drop-down names: an excerpt of the source around the line,
  // or the report itself. A failure says why and leaves the link to open.
  function load(el) {
    var url = el.dataset.fetch, kind = el.dataset.kind;
    fetch(url).then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); }).then(function (t) {
      if (kind === "json") { try { t = JSON.stringify(JSON.parse(t), null, 2); } catch (x) {} }
      var lines = t.split("\\n"), n = Number(el.dataset.line) || 0;
      var from = n ? Math.max(1, n - 5) : 1, to = n ? Math.min(lines.length, n + 5) : Math.min(lines.length, 200);
      var out = "";
      for (var k = from; k <= to; k++) out += '<span' + (k === n ? ' class="hl"' : "") + '><b>' + k + "</b> " + esc(lines[k - 1]) + "</span>\\n";
      el.innerHTML = '<pre class="qa-src">' + out + "</pre>" +
        (to < lines.length || from > 1 ? '<button type="button" class="qa-all">Show all ' + lines.length + " lines</button>" : "");
      var b = el.querySelector(".qa-all");
      if (b) b.addEventListener("click", function () { el.dataset.line = ""; el.innerHTML = '<pre class="qa-src">' + lines.map(function (x, j) { return "<span><b>" + (j + 1) + "</b> " + esc(x) + "</span>"; }).join("\\n") + "</pre>"; });
    }).catch(function (err) {
      el.innerHTML = '<p class="qa-mute">Could not load (' + esc(err.message) + ') — <a href="' + esc(url) + '">open it</a>.</p>';
    });
  }
  root.addEventListener("click", function (e) {
    var b = e.target;
    if (b.classList.contains("qa-more")) {
      var idx = b.dataset.idx.split(",").map(Number), shown = Number(b.dataset.shown) + 25;
      var p = b.parentElement, box = p.parentElement;
      box.querySelectorAll(":scope > .qa-row, :scope > .qa-more-row").forEach(function (x) { x.remove(); });
      box.insertAdjacentHTML("beforeend", rowsHtml(page, idx, shown));
    } else if (b.classList.contains("qa-more-buckets")) {
      draw(Number(b.dataset.shown) + ${BUCKETS_SHOWN});
    }
  });
})();
</script></main>`;
}

// ---- adapter: kg-qa/v1 ----

/**
 * A {@link QaPage} from `kg-qa/v1` reports. Severity comes from the criterion
 * definitions (`criteria`), and the group from `group`; the finding's own
 * `content`, `source`, `run` and `fix` links are carried through.
 */
export function qaPageFromKgQa(
  reports: KgQaReport[],
  opts: {
    title: string;
    crumb?: string;
    criteria: Record<string, { title?: string; what?: string; severity: QaSeverity; group: string; tool?: string; skill?: string; fixProcess?: string; fixSkill?: string; fixHint?: string }>;
    groups: string[];
    axis?: { key: string; label: string; of: (r: KgQaReport) => string };
    run?: string;
    delta?: string;
  },
): QaPage {
  const checks: QaPageCheck[] = Object.entries(opts.criteria).map(([id, c]) => ({ id, title: c.title ?? id.replace(/-/g, " "), ...c }));
  const findings: QaPageFinding[] = [];
  for (const r of reports) {
    for (const [id, e] of Object.entries(r.criteria)) {
      if (e.result === "pass" || e.result === "n/a") continue;
      for (const f of e.findings) {
        findings.push({
          check: f.source?.check ?? id,
          where: `${r.subject.id} › ${f.where}`,
          detail: f.detail,
          axes: opts.axis ? { [opts.axis.key]: opts.axis.of(r) } : undefined,
          content: { path: r.subject.path ?? undefined, ...f.content },
          run: f.run,
          fix: f.fix,
        });
      }
    }
  }
  return {
    title: opts.title,
    crumb: opts.crumb,
    groups: opts.groups,
    checks,
    findings,
    axes: opts.axis ? [{ key: opts.axis.key, label: opts.axis.label }] : [],
    run: opts.run,
    delta: opts.delta,
    contract: { label: "kg-qa/v1" },
  };
}
