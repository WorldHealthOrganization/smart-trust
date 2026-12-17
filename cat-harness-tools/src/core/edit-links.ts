/**
 * edit-links — the ONE recipe for "edit this on GitHub" and "give feedback on
 * this" links, for every page the platform publishes (owner, 2026-10-06:
 * "make sure feedback/edit links are changed across all harness/visualizers
 * to be dynamic"). Moved here from the core layer's `block-actions.ts` so
 * the harness's own generators can use it: the harness may not import core,
 * and core re-exports this.
 *
 * Originally block-actions: every rendered block links back to where it can be changed:
 * **[edit]** opens the block's Markdown source in GitHub's editor, and
 * **[feedback]** opens a new GitHub issue about that block, from the folio's
 * own issue form when it has one. Bean `uphx`, REQ-17 of the round 2
 * public-comment CRD (owner, 2026-10-06: *"each block should also have an
 * [edit] and [feedback] icons … back to edit source on github or create an
 * issue to change block contents"*, and *"make this common folio-asst-core
 * functionality … create an issue w/ optional parameterized template"*).
 *
 * The FHIR layer's IG builder already does this per heading ("Edit this page
 * on GitHub" and a 📣 feedback icon); this
 * is the same reader affordance for a document folio, per BLOCK, because a
 * block is what a comment, a change-set and an edit are about.
 *
 * ## The template is the folio's, and optional
 *
 * A folio that wants structured feedback adds a GitHub issue form,
 * `.github/ISSUE_TEMPLATE/block-feedback.yml` by default. The link then names
 * that template and prefills ONLY the fields the form declares, by id, from
 * {@link BlockContext}: `block`, `section`, `source`, `page`, `url`. A field
 * the form does not declare is not sent, so a form can ask for as little as
 * it likes. With no form the link opens a blank issue whose body carries the
 * same facts, so the link works on day one.
 *
 * Nothing here decides anything or writes to GitHub: it builds URLs.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { HARNESS_ROOT } from "../../scripts/lib/roots.ts";
import { REALISATION_CSS, REALISATION_VIEW_JS } from "../../scripts/lib/library-realisation-view.ts";

/** What a block's links are built from. */
export interface BlockContext {
  /** The block's label: its anchor id on the page. */
  label: string;
  /** The block's source, relative to the repository root (`folio/<doc>/<ch>/<root>.md`). */
  source: string;
  /** The section the block is in, as its heading reads. */
  section?: string;
  /** The page the block renders on, relative to the site root (`<doc>/index.html`). */
  page?: string;
  /** The line the thing starts on in its source, when known: the source link points at it. */
  line?: number;
  /** A repository other than the config's, for a source in a submodule (`sourceLinks` resolves it). */
  repo?: string;
  /** The block's address as the reader sees it, when the site's URL is not configured (the browser knows it). */
  pageUrl?: string;
  /** The Lean declaration that formalises the block, when it has one: what the ∀ icon's pane shows ({@link BlockLean}). */
  lean?: BlockLean;
}

/**
 * A block's Lean formalisation, as the ∀ icon in the right gutter shows it
 * (owner, 2026-11-19: a ∀ icon "that opens a panel with the Lean declaration,
 * its status, a link to the rendered Lean docs page and a link to the Lean
 * source on GitHub"). Every field is a FACT the producer resolved; the
 * runtime only draws it, so a link that could not be resolved is absent, never
 * guessed.
 */
export interface BlockLean {
  /** The declaration's full name, `QOU.Torsion.lifting_exists`. */
  decl: string;
  /** The PDF ∀ mark's bucket (`leanStatusBucket`): compiled (sorry-free), drafted, or stubbed. */
  status?: "compiled" | "drafted" | "stubbed";
  /** The declaration's line in its `.lean` file on the forge, at a commit (`leanSourceUrl`). */
  source?: string;
  /** The declaration in the folio's rendered Lean (its Lean graph viewer opened at it), relative to the block's page or absolute. Absent when the render does not list it. */
  docs?: string;
  /**
   * The declaration's KG node, the rendered declaration itself (its signature,
   * doc comment, build status, axioms, blocks and cited results; owner,
   * 2026-11-28: the ∀ panel "should show rendered lean in familiar rendering
   * as well as all the stats, links"). Relative to the block's page or
   * absolute. The pane loads it with {@link BlockLean.render}.
   */
  node?: string;
  /** The declaration's module shard, tried when {@link BlockLean.node} cannot be loaded. */
  module?: string;
  /** The script that draws a node (`window.faLeanDecl.render`), published with the render. */
  render?: string;
  /** The stylesheet the node's signature markup needs. */
  css?: string;
}

/** The ∀ icon's facts as `data-lean-*` attributes on a block's box; empty for a block with no Lean declaration. */
export function leanDataAttrs(l: BlockLean | undefined): string {
  if (!l?.decl) return "";
  return (
    ` data-lean="${esc(l.decl)}"` +
    (l.status ? ` data-lean-status="${esc(l.status)}"` : "") +
    (l.source ? ` data-lean-src="${esc(l.source)}"` : "") +
    (l.docs ? ` data-lean-doc="${esc(l.docs)}"` : "") +
    (l.node && l.render ? ` data-lean-node="${esc(l.node)}" data-lean-render="${esc(l.render)}"` : "") +
    (l.node && l.render && l.module ? ` data-lean-mod="${esc(l.module)}"` : "") +
    (l.node && l.render && l.css ? ` data-lean-css="${esc(l.css)}"` : "")
  );
}

export interface BlockActionsConfig {
  /** `owner/repo`. Without it there is nothing to link to, and no links are drawn. */
  repo?: string;
  /** The branch [edit] opens. Default `main`: an edit proposes a change to the published text. */
  branch?: string;
  /** The issue form, a file name under `.github/ISSUE_TEMPLATE/`. Absent: a blank issue. */
  template?: string;
  /** The form's field ids, so only declared fields are prefilled. Read by {@link readIssueForm}. */
  templateFields?: string[];
  /** Labels to put on the new issue. */
  labels?: string[];
  /**
   * The folio's feedback kinds, one button each in the ✎ pane (owner,
   * 2026-12-11: "use templates … a nicer interface to collect feedback …
   * each feedback type skill w/ contract, tool github issue"). Each opens the
   * kind's own GitHub issue form with the block's facts prefilled. Written
   * by the content layer from its structured-submission kinds and the forms
   * the folio has installed; absent, the one 📣 feedback link stays.
   */
  feedbackKinds?: FeedbackKind[];
  /**
   * The issue form the ✍ suggest editor files its change through, when the
   * folio installed it (core's `block-suggestion` kind). Its field ids are
   * that kind's contract: `block`, `source`, `url`, `change`, `why`. Unset,
   * the editor opens a plain issue with the change in its body, which a
   * repository with `blank_issues_enabled: false` turns away.
   */
  suggestTemplate?: string;
  /** The published site's base URL, so an issue can link back to the block. */
  siteUrl?: string;
  /**
   * The content the page shows, by slug (`dpi-h-ra`): every feedback issue is
   * CODED with it, in the title (`Feedback [dpi-h-ra]: …`), the body and a
   * form's `content` field. The title, not a label, because GitHub drops a
   * prefilled label for a reporter who cannot triage (owner, 2026-10-06:
   * "plain issues + coding for content slug").
   */
  content?: string;
  /**
   * The site's variable values as KG nodes (`values.jsonld`, written by
   * `gen-values-jsonld.ts`), relative to the page or absolute: the ✍ suggest
   * editor shows each variable's current value from it.
   */
  values?: string;
  /**
   * The page's KG (`<slug>/graph.jsonld`), relative to the page or absolute:
   * the labels and bibliography keys a profile's checker warns against.
   */
  graph?: string;
  /**
   * The ✍ suggest editor. `module`/`css`/`katex`: where Milkdown Crepe, its
   * stylesheet and KaTeX load from, when not the site's own bundle at
   * `assets/vendor/crepe/` (`scripts/suggest-editor.ts`; tests, a mirror).
   * `profiles`: the editor-checker bundles for this page's blocks
   * (`bundleEditorProfiles` in `pipeline/editor-profiles.ts`), and
   * `katexMacros` the page's KaTeX macro table they are handed.
   */
  suggest?: {
    module?: string;
    css?: string;
    katex?: string;
    katexMacros?: Record<string, string>;
    profiles?: Array<{ id: string; module: string; kinds?: string[]; extensions?: string[]; rawFirstFor?: string[]; tokens?: SuggestTokenRule[] }>;
  };
}

/**
 * A content profile's token rule, as the page config carries it: each pattern
 * a RegExp's `/source/flags` string (see {@link SUGGEST_TOKENS_JS}).
 */
export interface SuggestTokenRule {
  id: string;
  shield?: string;
  find?: string;
  valid?: string;
  trim?: string;
}

export const DEFAULT_TEMPLATE = "block-feedback.yml";

/**
 * One kind of feedback a reader can give on a block, as the panel offers it.
 * The contract (schema, form, skill) is the content layer's structured-
 * submission kind; this is only what a button needs to open its form.
 */
export interface FeedbackKind {
  /** The kind's name: its form is `.github/ISSUE_TEMPLATE/<name>.yml`. */
  name: string;
  /** The form's file name under `.github/ISSUE_TEMPLATE/`. */
  template: string;
  /** The form's field ids, so only declared fields are prefilled ({@link readIssueForm}). */
  fields?: string[];
  /** The word the issue's title starts with (`Question`, `Suggestion` …). */
  title: string;
  /** The button's heading, with its icon (`❓ Ask a question`). */
  heading: string;
  /** One line under the heading on what the button does. */
  explain: string;
  /**
   * A form field that takes one of the block's facts under another id:
   * field id → fact (`{ declaration: "block" }`). Fields named like a fact
   * (`block`, `section`, `source`, `page`, `url`, `content`) need none.
   */
  prefill?: Record<string, string>;
  /**
   * The form's fields, so the panel can show the form itself (owner,
   * 2026-12-11: "panel should have nice UI for (semi)structured input that
   * then gets sent to github issue w/ template"). The reader fills it on
   * the page; GitHub opens the kind's form with every field filled in, to
   * submit. Absent: the button opens GitHub's form directly.
   */
  form?: FeedbackField[];
}

/** One field of a feedback kind's form, as the panel draws it. */
export interface FeedbackField {
  id: string;
  label: string;
  type: "input" | "textarea" | "dropdown" | "markdown";
  description?: string;
  placeholder?: string;
  options?: string[];
  required?: boolean;
  /** Monospace: code, commands, output. */
  mono?: boolean;
  /** `markdown`: the text shown. */
  value?: string;
}

/** A new issue of one feedback kind about the block, from the kind's form. */
export function kindUrl(cfg: BlockActionsConfig, k: FeedbackKind, b: BlockContext): string | undefined {
  if (!cfg.repo) return undefined;
  const values: Record<string, string> = {
    block: b.label,
    section: b.section ?? "",
    source: b.source,
    page: b.page ?? "",
    url: blockPageUrl(cfg, b) ?? "",
    content: cfg.content ?? "",
  };
  const q = new URLSearchParams();
  q.set("title", `${k.title}${cfg.content ? ` [${cfg.content}]` : ""}: ${b.section ? `${b.section} — ` : ""}${b.label}`);
  q.set("template", k.template);
  for (const f of k.fields ?? []) {
    const v = values[k.prefill?.[f] ?? f];
    if (v) q.set(f, v);
  }
  return `https://github.com/${cfg.repo}/issues/new?${q}`;
}

const enc = encodeURIComponent;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** GitHub's editor on the block's source. Proposing the edit makes a branch and a PR. */
export function editUrl(cfg: BlockActionsConfig, source: string, repo?: string): string | undefined {
  const r = repo ?? cfg.repo;
  if (!r) return undefined;
  return `https://github.com/${r}/edit/${cfg.branch ?? "main"}/${source.split("/").map(enc).join("/")}`;
}

/** The block's source as GitHub shows it. */
export function sourceUrl(cfg: BlockActionsConfig, source: string, line?: number, repo?: string): string | undefined {
  const r = repo ?? cfg.repo;
  if (!r) return undefined;
  return `https://github.com/${r}/blob/${cfg.branch ?? "main"}/${source.split("/").map(enc).join("/")}${line ? `#L${line}` : ""}`;
}

/** The block's address on the published site, when the site's URL is known. */
export function blockPageUrl(cfg: BlockActionsConfig, b: BlockContext): string | undefined {
  if (!cfg.siteUrl || !b.page) return b.pageUrl;
  return `${cfg.siteUrl.replace(/\/$/, "")}/${b.page}#${enc(b.label)}`;
}

/**
 * A new issue about the block. With a template, only the fields the form
 * declares are prefilled; without one, the facts go in the body.
 */
export function feedbackUrl(cfg: BlockActionsConfig, b: BlockContext): string | undefined {
  if (!cfg.repo) return undefined;
  const values: Record<string, string> = {
    block: b.label,
    section: b.section ?? "",
    source: b.source,
    page: b.page ?? "",
    url: blockPageUrl(cfg, b) ?? "",
    content: cfg.content ?? "",
  };
  const q = new URLSearchParams();
  q.set("title", `Feedback${cfg.content ? ` [${cfg.content}]` : ""}: ${b.section ? `${b.section} — ` : ""}${b.label}`);
  if (cfg.labels?.length) q.set("labels", cfg.labels.join(","));
  if (cfg.template) {
    q.set("template", cfg.template);
    for (const f of cfg.templateFields ?? []) if (values[f]) q.set(f, values[f]);
  } else {
    const facts = [
      ...(cfg.content ? [`**Content:** \`${cfg.content}\``] : []),
      `**Block:** \`${b.label}\``,
      ...(b.section ? [`**Section:** ${b.section}`] : []),
      `**Source:** ${sourceUrl(cfg, b.source, b.line, b.repo)}`,
      ...(values.url ? [`**On the site:** ${values.url}`] : []),
    ];
    // The comment matrix's columns, so public-comment intake reads the issue
    // like a returned row (the folio site's format, now everyone's).
    q.set("body", [...facts, "", "**Type:** general | technical | editorial", "", "**Comment:**", "", "", "**Proposed change:**", ""].join("\n"));
  }
  return `https://github.com/${cfg.repo}/issues/new?${q}`;
}

/**
 * The field ids an issue form declares (`id:` under `body:`), or `undefined`
 * when the folio has no such form. A plain line scan, as the forms are flat
 * YAML and this needs only the ids.
 */
export function readIssueForm(repoRoot: string, template = DEFAULT_TEMPLATE): string[] | undefined {
  const p = join(repoRoot, ".github", "ISSUE_TEMPLATE", template);
  if (!existsSync(p)) return undefined;
  return [...readFileSync(p, "utf-8").matchAll(/^\s+id:\s*["']?([A-Za-z0-9_-]+)["']?\s*$/gm)].map((m) => m[1]!);
}

/** The links for one block, as HTML. Empty when no repository is known. */
export function blockActionsHtml(cfg: BlockActionsConfig, b: BlockContext): string {
  const edit = editUrl(cfg, b.source);
  const fb = feedbackUrl(cfg, b);
  if (!edit || !fb) return "";
  return (
    `<span class="block-actions" data-block="${esc(b.label)}"${leanDataAttrs(b.lean)}>` +
    `<a class="ba-edit" href="${esc(edit)}" title="Edit this block's source on GitHub (${esc(b.source)})">✎ edit</a>` +
    `<a class="ba-feedback" href="${esc(fb)}" title="Give feedback on this block (opens a GitHub issue)">📣 feedback</a>` +
    `</span>`
  );
}

/**
 * The same URLs, built in the browser. A lazy document page (bean v433) has
 * hundreds of blocks, and a feedback URL carries its prefilled issue, so
 * writing every href into the page cost 864 KB on the DPI-H document. The
 * compact form writes each block's facts as data attributes and this builds
 * the hrefs when a pointer or focus reaches them. `block-actions.test.ts`
 * evaluates it and holds it equal to {@link editUrl} and {@link feedbackUrl}.
 */
export const BLOCK_URLS_JS = `function faBlockUrls(c, b) {
  var enc = encodeURIComponent;
  var path = b.source.split("/").map(enc).join("/");
  var branch = c.branch || "main";
  var repo = b.repo || c.repo;
  var src = "https://github.com/" + repo + "/blob/" + branch + "/" + path + (b.line ? "#L" + b.line : "");
  var url = c.siteUrl && b.page ? c.siteUrl.replace(/\\/$/, "") + "/" + b.page + "#" + enc(b.label) : (b.pageUrl || "");
  var values = { block: b.label, section: b.section || "", source: b.source, page: b.page || "", url: url, content: c.content || "" };
  var q = new URLSearchParams();
  q.set("title", "Feedback" + (c.content ? " [" + c.content + "]" : "") + ": " + (b.section ? b.section + " \u2014 " : "") + b.label);
  if (c.labels && c.labels.length) q.set("labels", c.labels.join(","));
  if (c.template) {
    q.set("template", c.template);
    (c.templateFields || []).forEach(function (f) { if (values[f]) q.set(f, values[f]); });
  } else {
    var facts = c.content ? ["**Content:** \\u0060" + c.content + "\\u0060"] : [];
    facts.push("**Block:** \\u0060" + b.label + "\\u0060");
    if (b.section) facts.push("**Section:** " + b.section);
    facts.push("**Source:** " + src);
    if (url) facts.push("**On the site:** " + url);
    q.set("body", facts.concat(["", "**Type:** general | technical | editorial", "", "**Comment:**", "", "", "**Proposed change:**", ""]).join("\\n"));
  }
  var out = { edit: "https://github.com/" + repo + "/edit/" + branch + "/" + path, suggest: "https://github.com/" + repo + "/edit/" + branch + "/" + path, source: src, feedback: "https://github.com/" + c.repo + "/issues/new?" + q };
  (c.feedbackKinds || []).forEach(function (k) {
    var kq = new URLSearchParams();
    kq.set("title", k.title + (c.content ? " [" + c.content + "]" : "") + ": " + (b.section ? b.section + " \u2014 " : "") + b.label);
    kq.set("template", k.template);
    (k.fields || []).forEach(function (f) { var v = values[(k.prefill && k.prefill[f]) || f]; if (v) kq.set(f, v); });
    out["kind:" + k.name] = "https://github.com/" + c.repo + "/issues/new?" + kq;
  });
  out.facts = values;
  return out;
}`;

/**
 * The tokens the ✍ suggest editor keeps intact: wrapped in ⟦ ⟧ so the
 * editor's Markdown escaping cannot corrupt them, and checked for being
 * well-formed, nothing more (owner, 2026-10-14: "I only want that the syntax
 * is valid"). The harness's own are the Liquid variables and tags and the
 * directives any harness page can carry. Any other syntax is a content
 * profile's: its `folio-editor-checker/v1` node names a `tokens` rule list,
 * which `pipeline/editor-profiles.ts` serialises into the page config
 * (`suggest.profiles[].tokens`), so this runtime knows no content type's
 * syntax (owner's ruling: a content type's syntax belongs to the layer that
 * ships the type).
 *
 * A rule is `{ id, shield?, find?, valid?, trim? }`, each pattern a RegExp or
 * its `/source/flags` string. A `shield` match is wrapped (only its source is
 * kept: the shields join into one global alternation, the harness's first).
 * Each `find` match, less `trim`, must match `valid`. With `ownOnly`, `wrap`
 * and `errors` use the harness's rules alone: for a profile whose module keeps
 * (`remarkFirst`) or checks (`check`) its own syntax itself. The tests
 * evaluate it.
 */
export const SUGGEST_TOKENS_JS = `function faSuggestTokens(contributed) {
  var re = function (s) { if (s instanceof RegExp) return s; var i = s.lastIndexOf("/"); return new RegExp(s.slice(1, i), s.slice(i + 1)); };
  var withG = function (r) { return r.flags.indexOf("g") >= 0 ? r : new RegExp(r.source, r.flags + "g"); };
  var own = [
    { id: "liquid", shield: /\\{\\{[\\s\\S]*?\\}\\}|\\{%[\\s\\S]*?%\\}/, find: /\\{\\{[\\s\\S]*?(?:\\}\\}|$)|\\{%[\\s\\S]*?(?:%\\}|$)/g,
      valid: /^\\{\\{\\s*[A-Za-z_][\\w-]*(?:\\.[\\w-]+|\\[\\d+\\])*\\s*(?:\\|\\s*[A-Za-z_]\\w*(?:\\s*:\\s*[^|{}]+?)?\\s*)*\\}\\}$|^\\{%\\s*[A-Za-z_]\\w*[^%]*%\\}$/ },
    { id: "directive", shield: /:{1,2}[A-Za-z][\\w-]*\\[[^\\]\\n]*\\](?:\\{[^}\\n]*\\})?/, find: /:{1,2}[A-Za-z][\\w-]*\\[[^\\n]*?(?:\\](?:\\{[^\\n]*?\\})?|$)/gm,
      valid: /^:{1,2}[A-Za-z][\\w-]*\\[[^\\]\\n]*\\](?:\\{[^{}\\n]*\\})?$/ },
  ];
  var theirs = (contributed || []).filter(function (t) { return t && typeof t.id === "string"; }).map(function (t) {
    return { id: t.id, shield: t.shield && re(t.shield), find: t.find && re(t.find), valid: t.valid && re(t.valid), trim: t.trim && re(t.trim) };
  });
  var shieldOf = function (rules) {
    return new RegExp(rules.filter(function (r) { return r.shield; }).map(function (r) { return "(?:" + r.shield.source + ")"; }).join("|"), "g");
  };
  var both = own.concat(theirs), ownShield = shieldOf(own), allShield = shieldOf(both);
  return {
    wrap: function (md, ownOnly) { return md.replace(ownOnly ? ownShield : allShield, function (m) { return "\\u27e6" + m + "\\u27e7"; }); },
    errors: function (md, ownOnly) {
      var bad = [];
      (ownOnly ? own : both).forEach(function (r) {
        if (!r.find || !r.valid) return;
        for (const m of md.matchAll(withG(r.find))) if (!r.valid.test(r.trim ? m[0].replace(r.trim, "") : m[0])) bad.push(m[0]);
      });
      return bad;
    },
  };
}`;

/**
 * The block panel (owner, 2026-11-01, Q-STY-2): a block shows only icons on
 * its right, greyed until hover; each icon slides out its own pane from the
 * right edge. ✎ is "Help improve this section" (suggest, feedback, edit, each
 * explained); other layers add panes (public comments: 💬). Only once the
 * runtime has run (html.fa-bp) are the plain links hidden, so a page without
 * JavaScript keeps them.
 */
export const BLOCK_PANEL_CSS = `
html.fa-bp .block-actions { display:flex; flex-direction:column; gap:4px; align-items:flex-end; font-size:.8rem; opacity:.3; }
html.fa-bp .block-actions:hover, html.fa-bp .block-actions:focus-within, html.fa-bp *:hover > .block-actions, html.fa-bp p:hover + .block-actions { opacity:1; }
html.fa-bp .block-actions > a, html.fa-bp .block-actions > .ba-existing { display:none; }
.ba-ic { position:relative; width:28px; height:28px; padding:0; border:1px solid #8885; border-radius:7px; background:color-mix(in srgb, currentColor 5%, transparent); color:inherit; font-size:14px; line-height:1; cursor:pointer; }
.ba-ic:hover, .ba-ic:focus-visible, .ba-ic[aria-expanded="true"] { border-color:var(--link,#0b5cad); }
.ba-ic[aria-expanded="true"] { background:var(--link,#0b5cad); color:#fff; }
.ba-ic .ba-n { position:absolute; top:-6px; right:-8px; min-width:1.1em; padding:1px 4px; border-radius:8px; background:#b35900; color:#fff; font:700 10px/1.2 sans-serif; }
.fa-block-panel { position:fixed; top:var(--fa-staging-offset,0px); right:0; bottom:0; z-index:2147482000; width:min(380px,92vw); overflow-y:auto; box-sizing:border-box; padding:14px 18px;
  background:var(--body-background-color,Canvas); color:var(--body-text-color,CanvasText); border-left:1px solid #8886; box-shadow:-8px 0 24px #0003;
  font-size:.88rem; line-height:1.45; transform:translateX(105%); transition:transform .16s ease; }
.fa-block-panel.open { transform:none; }
@media (prefers-reduced-motion:reduce) { .fa-block-panel { transition:none; } }
.fa-block-panel .bp-tabs { display:flex; gap:6px; margin:0 2rem .6rem 0; }
.fa-block-panel .bp-x { position:absolute; top:10px; right:12px; border:0; background:none; color:inherit; font-size:18px; cursor:pointer; opacity:.7; }
.fa-block-panel h3 { margin:.2rem 0 .1rem; font-size:1rem; }
.fa-block-panel .bp-sub { opacity:.7; font-size:.8rem; margin-bottom:.6rem; }
html.fa-bp .fa-block-panel .block-actions { float:none; display:block; opacity:1; white-space:normal; font-size:inherit; margin:0; }
html.fa-bp .fa-block-panel .block-actions > a { display:block; margin:.5rem 0; padding:.55rem .7rem; border:1px solid #8885; border-radius:8px; text-decoration:none; }
.fa-block-panel .block-actions > a:hover { border-color:var(--link,#0b5cad); }
.fa-block-panel .block-actions > a small { display:block; margin-top:.15rem; color:var(--body-text-color,#555); opacity:.85; font-size:.8rem; }
.fa-block-panel .block-actions > .ba-existing { display:block; margin:.5rem 0; }
html.fa-bp .fa-block-panel .block-actions > .ba-existing { display:block; }
.fa-block-panel .block-actions > .ba-ic { display:none; }
`;

/**
 * The browser half, one script for every page: fills each `a[data-fa-link]`
 * (`edit`, `source` or `feedback`) from the facts on its nearest
 * `[data-src]` host the first time a pointer, focus or touch reaches it, so a
 * page carries facts, not hundreds of URLs, and every page builds the same
 * URL from one recipe. Configuration is a `#fa-edit-cfg` JSON block, else
 * `<meta name="fa-repo">` / `<meta name="fa-branch">` (the docs site's head).
 * `window.faEditLinks.fill(root)` fills eagerly for a page that wants to.
 */
export const EDIT_LINKS_RUNTIME = `(() => {
  if (window.faEditLinks) return;
  ${BLOCK_URLS_JS}
  ${SUGGEST_TOKENS_JS}
  let cfg = null;
  const config = () => {
    if (cfg) return cfg;
    const el = document.getElementById("fa-edit-cfg");
    if (el) cfg = JSON.parse(el.textContent);
    else {
      const meta = (n) => { const m = document.querySelector('meta[name="' + n + '"]'); return m ? m.content : undefined; };
      cfg = { repo: meta("fa-repo"), branch: meta("fa-branch") || "main" };
    }
    return cfg;
  };
  // A link that names a GitHub file but carries no facts (a generator wrote
  // its href from data, e.g. sourceLinks) gives them up from its own URL.
  const GH = /^https:\\/\\/github\\.com\\/([^/]+\\/[^/]+)\\/(?:blob|edit)\\/([^/]+)\\/([^#?]+)(?:#L(\\d+))?$/;
  const adopt = (a) => {
    const m = GH.exec(a.getAttribute("href") || "");
    if (!m) return false;
    a.dataset.repo = m[1]; a.dataset.branch = m[2];
    a.dataset.src = m[3].split("/").map(decodeURIComponent).join("/");
    if (m[4]) a.dataset.line = m[4];
    return true;
  };
  const ready = (host) => {
    if (host.dataset.ready) return;
    if (!host.dataset.src && !(host.matches("a[data-fa-link]") && adopt(host))) return;
    const c0 = config();
    const c = host.dataset.branch ? Object.assign({}, c0, { branch: host.dataset.branch }) : c0;
    if (!c.repo && !host.dataset.repo) return;
    host.dataset.ready = "1";
    const u = urlsOf(host, c);
    const links = host.matches("a[data-fa-link]") ? [host] : host.querySelectorAll("a[data-fa-link]");
    // Only this host's own links: a nested host (a Lean link inside a block's row) fills itself.
    for (const a of links) if ((a === host || a.closest("[data-src]") === host) && u[a.dataset.faLink]) a.href = u[a.dataset.faLink];
  };
  const urlsOf = (host, c) => {
    const label = host.dataset.block || host.dataset.src;
    return faBlockUrls(c, { label: label, source: host.dataset.src, section: host.dataset.sec,
      line: host.dataset.line ? Number(host.dataset.line) : undefined, repo: host.dataset.repo, page: host.dataset.page || c.page,
      pageUrl: location.href.split("#")[0] + "#" + encodeURIComponent(label) });
  };
  const fill = (root) => { addSuggest(root); addKinds(root); for (const h of (root || document).querySelectorAll("[data-src], a[data-fa-link]")) ready(h); };
  // A page that learns its repository later (the folio site reads it from its outline) says so here.
  const configure = (c) => { cfg = c; };
  // ── ✍ suggest: a block's Markdown in a WYSIWYG editor, the change as a prefilled issue ──
  //
  // Beside every ✎ edit link whose source is Markdown, on any page of any
  // harness. The editor (Milkdown Crepe, MIT) is imported only on first use.
  // The text is read through the block's KG node (<block>.jsonld, its text)
  // from the repository itself, and the change leaves as a GitHub issue the
  // reader submits: no OAuth, no token, no server. Variables, directives and
  // any syntax a content profile declares are the reader's to change, add or
  // delete; what is checked is that each is well-formed (faSuggestTokens), and
  // the panel under the editor shows each variable's current value from the
  // site's values.jsonld. Nothing read is written as HTML.
  const unwrap = (md) => md.replace(/\\u27e6([^\\u27e6\\u27e7]*)\\u27e7/g, (m, inner) => inner.replace(/\\\\([!-\\/:-@\\[-\\u0060{-~])/g, "$1"));
  // Variable names and, when the site published them, their current values.
  const variablesIn = (md) => Array.from(md.matchAll(/\\{\\{\\s*([A-Za-z_][\\w.\\-\\[\\]]*)/g), (m) => m[1]);
  const lineDiff = (a, b) => {
    const x = a.split("\\n"), y = b.split("\\n"), n = x.length, m = y.length;
    const L = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = x[i] === y[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    const out = [];
    let i = 0, j = 0;
    while (i < n || j < m) {
      if (i < n && j < m && x[i] === y[j]) { out.push(" " + x[i]); i++; j++; }
      else if (j < m && (i === n || L[i][j + 1] > L[i + 1][j])) out.push("+" + y[j++]);
      else out.push("-" + x[i++]);
    }
    // Two lines of context around each change.
    const keep = out.map((l, k) => out.slice(Math.max(0, k - 2), k + 3).some((c) => c[0] !== " "));
    const hunks = [];
    out.forEach((l, k) => { if (keep[k]) hunks.push(l); else if (hunks.length && hunks[hunks.length - 1] !== "@@") hunks.push("@@"); });
    if (hunks[hunks.length - 1] === "@@") hunks.pop();
    return hunks.join("\\n");
  };
  const raw = (repo, branch, path) => "https://raw.githubusercontent.com/" + repo + "/" + branch + "/" + path.split("/").map(encodeURIComponent).join("/");
  const sourceOf = (a) => {
    // From the link's parent: ready() gives a link with no facts of its own
    // (the ✍ link beside ✎ edit) a data-src adopted from its href, and the
    // block's label is the host's, not the link's.
    const h = a.parentElement && a.parentElement.closest("[data-src]");
    if (h && h.dataset.src) return { src: h.dataset.src, label: h.dataset.block || h.dataset.src, repo: h.dataset.repo, branch: h.dataset.branch, mode: h.dataset.suggestMode, text: h.dataset.suggestText };
    if (a.dataset.src || adopt(a)) return { src: a.dataset.src, label: a.dataset.block || a.dataset.src, repo: a.dataset.repo, branch: a.dataset.branch, mode: a.dataset.suggestMode, text: a.dataset.suggestText };
    return null;
  };
  const el = (tag, props, kids) => { const e = Object.assign(document.createElement(tag), props || {}); for (const k of kids || []) e.append(k); return e; };
  // A block's YAML front matter is not the reader's to edit: Crepe would turn
  // it into a thematic break and a setext heading. It is kept aside, unchanged.
  const FRONT_MATTER = /^---\\n[\\s\\S]*?\\n---\\n/;
  // The site root, from any same-origin URL under /assets/ the page already
  // loads (a page is served at several depths, and the runtime is often
  // inlined, so it cannot use its own script's URL); the editor bundle is under it.
  // The page's own site root: the longest root of a same-origin /assets/ URL
  // the page loads that also contains this page (a page can load another
  // site's chrome from the same origin, /folio-assistant/assets/…).
  const vendorBase = () => {
    // A site that loads its shared assets from a host names the bundle's
    // address in a meta (cat-harness-tools scripts/lib/shared-assets.ts).
    const shared = document.querySelector('meta[name="fa-shared-asset"][data-dir="assets/vendor/crepe/"]');
    if (shared && shared.getAttribute("content")) return shared.getAttribute("content");
    let best = null;
    for (const e of document.querySelectorAll("script[src], link[href]")) {
      let u;
      try { u = new URL(e.getAttribute("src") || e.getAttribute("href"), location.href); } catch { continue; }
      const i = u.pathname.indexOf("/assets/");
      if (u.origin !== location.origin || i < 0) continue;
      const root = u.pathname.slice(0, i + 1);
      if (location.pathname.indexOf(root) === 0 && (!best || root.length > best.length)) best = root;
    }
    return best === null ? null : location.origin + best + "assets/vendor/crepe/";
  };
  // The site's editor bundle (suggest-editor.ts), fetched once: on the first
  // hover or focus of a ✍ suggest link, so it is usually ready by the click.
  // A failed fetch is forgotten, so the next open tries again.
  let bundle = null;
  const editorBundle = () => {
    const sc = config().suggest || {};
    const vb = vendorBase();
    const moduleUrl = sc.module || (vb && vb + "crepe.js");
    if (!moduleUrl) return Promise.reject(new Error("this site has no editor bundle (assets/vendor/crepe/)"));
    const cssUrl = sc.css || (vb && !sc.module ? vb + "crepe.css" : null);
    if (cssUrl && !document.querySelector('link[href="' + cssUrl + '"]')) document.head.append(el("link", { rel: "stylesheet", href: cssUrl }));
    if (!bundle) bundle = import(moduleUrl).catch((e) => { bundle = null; throw e; });
    return bundle;
  };
  // How long the visual editor may take to open before the dialog falls back
  // to the raw Markdown: a slow link or a stalled import must not leave the
  // reader looking at an empty editor (smart-ra, 2026-10-26).
  const VISUAL_WAIT_MS = 20000;
  // The KG labels and bibliography keys a profile's checker warns against, read once from the page's graph.
  let kgRefs;
  const kgReferences = async (c) => {
    if (kgRefs !== undefined) return kgRefs;
    kgRefs = null;
    const g = c.graph ? await fetch(c.graph).then((r) => (r.ok ? r.json() : null)).catch(() => null) : null;
    const nodes = g && (g["@graph"] || g);
    if (!Array.isArray(nodes)) return kgRefs;
    const labels = [], keys = [];
    for (const n of nodes) {
      if (n && typeof n.label === "string" && n.label) labels.push(n.label);
      const m = n && typeof n["@id"] === "string" ? /(?:^|\\/)references\\/([^/#?]+)$/.exec(n["@id"]) : null;
      if (m) keys.push(decodeURIComponent(m[1]));
    }
    // A graph with no reference nodes says nothing about citations: that check is skipped, not failed.
    kgRefs = keys.length ? { labels: labels, citeKeys: keys } : { labels: labels };
    return kgRefs;
  };
  // A profile (an editor-checker node a content layer declares, bundled by the
  // site) for the block's kind: its checker, its tokens, and its Crepe settings.
  // Or a mode: a profile whose module opens its own editor (a Questionnaire
  // form builder, in the page or in another window) over a file it declares by
  // extension. A host names one with data-suggest-mode.
  const profilesOf = (c) => ((c.suggest && c.suggest.profiles) || []).filter((p) => p && p.module);
  const fileOk = (p, src) => (p.extensions && p.extensions.length ? p.extensions.some((x) => src.endsWith(x)) : /\\.md$/.test(src));
  // A host that names its mode is served by that profile whatever its file is
  // (a Questionnaire written in FSH); otherwise by file type.
  const suggestable = (c, s) => (s.mode ? profilesOf(c).some((p) => p.id === s.mode) : /\\.md$/.test(s.src) || profilesOf(c).some((p) => fileOk(p, s.src)));
  const profileFor = (c, kind, s) => s.mode
    ? profilesOf(c).find((p) => p.id === s.mode)
    : profilesOf(c).find((p) => fileOk(p, s.src) && (!p.kinds || p.kinds.indexOf(kind) >= 0));
  // The issue: prefilled by URL, or, past GitHub's URL limit, carried on the clipboard.
  // With a form (\u0060form\u0060: the suggestion form's field values), the
  // change goes in its \u0060change\u0060 field, and past the limit that field
  // alone moves to the clipboard.
  const openIssue = async (repo, title, body, template, status, form) => {
    const q = form ? Object.assign({ title: title }, form) : { title: title, body: body };
    if (template) q.template = template;
    let url = "https://github.com/" + repo + "/issues/new?" + new URLSearchParams(q);
    if (url.length > 7000) {
      const key = form ? "change" : "body";
      try { await navigator.clipboard.writeText(q[key]); } catch { status.textContent = "Too long for a link, and the clipboard is blocked."; return false; }
      q[key] = "The suggested change is on the clipboard: paste it here.";
      url = "https://github.com/" + repo + "/issues/new?" + new URLSearchParams(q);
    }
    window.open(url, "_blank", "noopener");
    return true;
  };
  const findingItem = (f) => el("li", { className: f.severity === "error" ? "bad" : "warn", textContent: (f.severity === "error" ? "Error" : "Warning") + (f.line ? " (line " + f.line + ")" : "") + ": " + f.message });
  // \\u2500\\u2500 The dialog: wireframe candidate A (cat-harness docs/wireframes/suggest-editor,
  // owner's choice 2026-10-14): one screen, a toolbar always shown, changes
  // marked as you type (new text green and underlined, removed text red and
  // struck through), a Why field that becomes the issue's reason, and a size
  // the reader chooses. Underline is not offered: Markdown has none, and
  // underlined means added.
  const SUGGEST_CSS = [
    "dialog.fa-suggest{width:min(60rem,95vw);height:min(44rem,90vh);max-width:100vw;max-height:100vh;padding:0;border:2px solid #1b1b1b;display:flex;flex-direction:column;overflow:hidden}",
    "dialog.fa-suggest:not([open]){display:none}",
    "dialog.fa-suggest.fa-sg-large{width:min(80rem,98vw);height:94vh}",
    "dialog.fa-suggest.fa-sg-full{width:100vw;height:100vh;margin:0}",
    ".fa-sg-hd{display:flex;align-items:center;gap:.5rem;padding:.5rem .75rem;border-bottom:1px solid #d6dde2}",
    ".fa-sg-hd h2{font-size:1.05rem;margin:0;flex:1;overflow-wrap:anywhere}",
    "dialog.fa-suggest button{min-height:44px;min-width:44px;padding:0 .7rem;border:1px solid #1b1b1b;background:#fff;color:#1b1b1b;font:inherit;cursor:pointer;border-radius:4px}",
    "dialog.fa-suggest button[aria-pressed=true]{background:#e8e8e8;font-weight:700}",
    "dialog.fa-suggest button:focus-visible{outline:3px solid #0b57d0;outline-offset:2px}",
    ".fa-sg-tb{display:flex;flex-wrap:wrap;gap:.25rem;align-items:center;padding:.4rem .75rem;border-bottom:1px solid #d6dde2}",
    ".fa-sg-tb .fa-sg-sep{width:1px;align-self:stretch;background:#d6dde2;margin:0 .2rem}",
    ".fa-sg-tb .fa-sg-note{font-size:.8rem;color:#5b6770;margin:0 .4rem}",
    ".fa-sg-tb .fa-sg-mode{margin-left:auto;display:inline-flex;gap:.25rem}",
    ".fa-suggest-status{color:#5b6770;font-size:.9rem;margin:.25rem .75rem}",
    ".fa-suggest-status:empty{display:none}",
    ".fa-suggest-editor{flex:1;min-height:8rem;overflow:auto;margin:0}",
    ".fa-suggest-editor textarea{width:100%;height:100%;min-height:12rem;box-sizing:border-box;font-family:var(--fa-font-mono,Menlo,Consolas,monospace);font-size:.9rem;border:0;padding:.75rem;resize:none}",
    "dialog.fa-suggest .milkdown .ProseMirror{padding:.75rem 1rem}",
    "dialog.fa-suggest .ProseMirror a{text-decoration-style:dotted}",
    "ins.fa-sg-ins,.fa-sg-ins-block{color:#0b6b2a;background:#e6f4ea;text-decoration:underline 3px;text-underline-offset:3px}",
    "del.fa-sg-del{color:#b3261e;text-decoration:line-through 2px;margin-right:.2em;user-select:none}",
    "ins.fa-sg-ins::before,del.fa-sg-del::before{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}",
    "ins.fa-sg-ins::before{content:' [added: '}del.fa-sg-del::before{content:' [removed: '}",
    ".fa-suggest-vars{font-size:.85rem;color:#5b6770;margin:.25rem .75rem;padding-left:1.2rem;max-height:6rem;overflow:auto}",
    ".fa-suggest-vars .bad{color:#b3261e}.fa-suggest-vars .warn{color:#8a5a00}",
    ".fa-sg-why{padding:.25rem .75rem}.fa-sg-why label{font-weight:700;display:block}",
    ".fa-sg-why textarea{width:100%;box-sizing:border-box;min-height:4rem;font:inherit;padding:.4rem;border:1px solid #1b1b1b;border-radius:4px}",
    ".fa-sg-ft{display:flex;gap:.5rem;align-items:center;padding:.5rem .75rem;border-top:1px solid #d6dde2}",
    ".fa-sg-ft .fa-sg-help{flex:1;font-size:.85rem;color:#5b6770}",
    ".fa-sg-ft button.fa-sg-send{font-weight:700}",
    "@media (max-width:700px){dialog.fa-suggest,dialog.fa-suggest.fa-sg-large{width:100vw;height:100vh;margin:0;border:0}.fa-sg-size{display:none}.fa-sg-tb .fa-sg-note{flex-basis:100%;order:9}.fa-sg-tb .fa-sg-mode{margin-left:0}.fa-sg-ft{flex-wrap:wrap}.fa-sg-ft .fa-sg-help{flex-basis:100%}.fa-sg-ft button{flex:1}}",
  ].join("");
  // A block's text as tokens (words, spaces, and a separator between paragraphs),
  // each with the document position it starts at: what the change marks diff.
  const tokensOf = (node, at0) => {
    const start = at0 + 1;
    const out = [];
    let word = null;
    const flush = () => { if (word) { out.push(word); word = null; } };
    node.descendants((child, pos) => {
      if (child.isTextblock && out.length + (word ? 1 : 0)) { flush(); out.push({ t: "\\n", pos: start + pos }); }
      if (child.isText) {
        const at = start + pos;
        for (let k = 0; k < child.text.length; k++) {
          const ch = child.text[k], sp = /\\s/.test(ch);
          if (word && word.sp === sp) word.t += ch;
          else { flush(); word = { t: ch, pos: at + k, sp: sp }; }
        }
      } else if (child.isLeaf && !child.isText) { flush(); out.push({ t: "\\ufffc" + child.type.name, pos: start + pos, size: child.nodeSize }); }
      return true;
    });
    flush();
    return out;
  };
  // Longest common subsequence of two arrays by key: the pairs that did not change.
  const lcs = (a, b, key) => {
    const n = a.length, m = b.length;
    if (n * m > 4e6) return [];
    const L = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = key(a[i]) === key(b[j]) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    const pairs = [];
    let i = 0, j = 0;
    while (i < n && j < m) {
      if (key(a[i]) === key(b[j])) { pairs.push([i, j]); i++; j++; }
      else if (L[i + 1][j] >= L[i][j + 1]) i++;
      else j++;
    }
    return pairs;
  };
  // The change marks: what differs between the source as the editor first
  // showed it and the document now, as ProseMirror decorations. Removed text is
  // a widget (it is not in the document); added text an inline <ins>.
  const changeMarks = (lib, baseOf) => {
    let count = 0;
    const key = new lib.PluginKey("fa-suggest-changes");
    const decorate = (doc) => {
      const base = baseOf();
      count = 0;
      if (!base) return lib.DecorationSet.empty;
      const blocks = [];
      doc.forEach((node, offset) => blocks.push({ node: node, pos: offset, text: node.type.name + ":" + node.textContent }));
      const decos = [];
      const del = (pos, text) => {
        if (!text.trim()) return;
        decos.push(lib.Decoration.widget(pos, () => { const d = document.createElement("del"); d.className = "fa-sg-del"; d.textContent = text; return d; }, { side: -1, key: "del" + pos + ":" + text }));
      };
      const tokenDiff = (was, now, blockEnd) => {
        const pairs = lcs(was, now, (x) => x.t);
        let wi = 0, ni = 0;
        const step = (toW, toN) => {
          const gone = was.slice(wi, toW).map((x) => (x.t === "\\n" ? " " : x.t.charAt(0) === "\\ufffc" ? "" : x.t)).join("");
          const added = now.slice(ni, toN).filter((x) => x.t !== "\\n");
          const hasAdd = added.length && added.some((x) => !/^\\s+$/.test(x.t));
          if (hasAdd || gone.trim()) count++;
          if (hasAdd) {
            const last = added[added.length - 1];
            decos.push(lib.Decoration.inline(added[0].pos, last.pos + (last.size || last.t.length), { nodeName: "ins", class: "fa-sg-ins" }));
          }
          const at = toN < now.length ? now[toN].pos : blockEnd;
          if (gone) del(added.length ? added[0].pos : at, gone);
          wi = toW; ni = toN;
        };
        // A shared space between two changed words does not split one replacement into two.
        for (const [w, n] of pairs) { if (/^\\s+$/.test(was[w].t)) continue; if (w > wi || n > ni) step(w, n); wi = w + 1; ni = n + 1; }
        if (wi < was.length || ni < now.length) step(was.length, now.length);
      };
      const pairs = lcs(base, blocks, (x) => x.text);
      let bi = 0, di = 0;
      const gap = (toB, toD) => {
        const goneB = base.slice(bi, toB), newB = blocks.slice(di, toD);
        const k = Math.min(goneB.length, newB.length);
        for (let x = 0; x < k; x++) tokenDiff(goneB[x].tokens, tokensOf(newB[x].node, newB[x].pos), newB[x].pos + newB[x].node.nodeSize - 1);
        for (let x = k; x < newB.length; x++) { count++; decos.push(lib.Decoration.node(newB[x].pos, newB[x].pos + newB[x].node.nodeSize, { class: "fa-sg-ins-block" })); }
        const at = toD < blocks.length ? blocks[toD].pos : doc.content.size;
        for (let x = k; x < goneB.length; x++) { count++; del(at, goneB[x].node.textContent); }
        bi = toB; di = toD;
      };
      for (const [b, d] of pairs) { if (b > bi || d > di) gap(b, d); bi = b + 1; di = d + 1; }
      if (bi < base.length || di < blocks.length) gap(base.length, blocks.length);
      return lib.DecorationSet.create(doc, decos);
    };
    const plugin = new lib.Plugin({
      key: key,
      state: { init: (_, state) => decorate(state.doc), apply: (tr, old, _, state) => (tr.docChanged || tr.getMeta(key) ? decorate(state.doc) : old) },
      props: { decorations: (state) => key.getState(state) },
    });
    return { plugin: plugin, key: key, count: () => count };
  };
  // The base blocks, with their tokens, from the document the editor first showed.
  const baseBlocksOf = (doc) => {
    const out = [];
    doc.forEach((node, offset) => out.push({ node: node, pos: offset, text: node.type.name + ":" + node.textContent, tokens: tokensOf(node, offset) }));
    return out;
  };
  // Markdown around the raw pane's selection, typed so the browser's own undo keeps it.
  const rawWrap = (ta, before, after, linePrefix) => {
    ta.focus();
    const a = ta.selectionStart, b = ta.selectionEnd, sel = ta.value.slice(a, b);
    let text;
    if (linePrefix) {
      const ls = ta.value.lastIndexOf("\\n", a - 1) + 1;
      ta.setSelectionRange(ls, b);
      text = ta.value.slice(ls, b).split("\\n").map((l) => linePrefix + l).join("\\n");
    } else text = before + (sel || "text") + after;
    if (!document.execCommand("insertText", false, text)) ta.setRangeText(text, ta.selectionStart, ta.selectionEnd, "end");
  };
  const suggest = async (a) => {
    const s = sourceOf(a), c = config();
    if (!s || !suggestable(c, s)) return;
    const repo = s.repo || c.repo, branch = s.branch || c.branch || "main";
    const btn = (label, title, extra) => { const b = el("button", Object.assign({ type: "button", textContent: label, title: title }, extra || {})); b.setAttribute("aria-label", title); return b; };
    const titleId = "fa-sg-title-" + Date.now();
    const status = el("p", { className: "fa-suggest-status", textContent: "Loading " + s.src + " …" });
    status.setAttribute("role", "status");
    const host = el("div", { className: "fa-suggest-editor" });
    const send = btn("Submit as an issue", "Submit as an issue", { className: "fa-sg-send", disabled: true });
    const close = btn("Cancel", "Cancel");
    const larger = btn("Larger", "Make the editor larger", { className: "fa-sg-size" });
    const full = btn("Full screen", "Fill the screen", { className: "fa-sg-size" });
    const x = btn("\\u2715", "Close");
    larger.setAttribute("aria-pressed", "false");
    full.setAttribute("aria-pressed", "false");
    const toolbar = el("div", { className: "fa-sg-tb" });
    toolbar.setAttribute("role", "toolbar");
    toolbar.setAttribute("aria-label", "Formatting");
    const visualBtn = btn("Visual", "Edit visually"), rawBtn = btn("Raw", "Edit the raw Markdown");
    const mode = el("span", { className: "fa-sg-mode" }, [visualBtn, rawBtn]);
    const vars = el("ul", { className: "fa-suggest-vars" });
    vars.setAttribute("aria-live", "polite");
    const why = el("textarea", { id: titleId + "-why", rows: 3, placeholder: "What should change, and why? This becomes the issue's reason." });
    const whyBox = el("div", { className: "fa-sg-why" }, [el("label", { htmlFor: why.id, textContent: "Why?" }), why]);
    const h2 = el("h2", { id: titleId, textContent: "Suggest a change: " + s.label });
    const dlg = el("dialog", { className: "fa-suggest" }, [
      el("div", { className: "fa-sg-hd" }, [h2, larger, full, x]),
      status, toolbar, host, vars, whyBox,
      el("div", { className: "fa-sg-ft" }, [el("span", { className: "fa-sg-help", textContent: "Opens a GitHub issue with your change and your reason." }), send, close]),
    ]);
    dlg.setAttribute("aria-labelledby", titleId);
    let surface = null, timer = null;
    const cleanup = () => { if (timer) clearInterval(timer); if (surface) surface.destroy(); surface = null; if (dlg.isConnected) dlg.remove(); };
    close.onclick = x.onclick = () => { if (dlg.open) dlg.close(); cleanup(); };
    // Esc closes it, as a modal dialog does; focus stays inside while it is open.
    dlg.addEventListener("close", cleanup);
    larger.onclick = () => { const on = dlg.classList.toggle("fa-sg-large"); larger.setAttribute("aria-pressed", String(on)); };
    full.onclick = () => { const on = dlg.classList.toggle("fa-sg-full"); full.setAttribute("aria-pressed", String(on)); };
    if (!document.getElementById("fa-suggest-css")) document.head.append(el("style", { id: "fa-suggest-css", textContent: SUGGEST_CSS }));
    document.body.append(dlg);
    dlg.showModal();
    let path = s.src, original, kind = String(s.label).split(":")[0];
    try {
      // The KG node names the block's text and its kind; a page without one falls back to the source.
      const node = await fetch(raw(repo, branch, s.src.replace(/\\.md$/, ".jsonld"))).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (node && typeof node.text === "string") path = s.src.replace(/[^/]*$/, "") + node.text;
      if (node && typeof node.kind === "string") kind = node.kind;
      const r = await fetch(raw(repo, branch, path));
      if (!r.ok) throw new Error(r.status + " reading " + path);
      original = await r.text();
    } catch (e) { status.textContent = "Could not load the block: " + e.message; return; }
    status.textContent = "Loaded " + path + ". Opening the editor \u2026";
    const fm = FRONT_MATTER.exec(original);
    const head = fm ? fm[0] : "", body = original.slice(head.length);
    // The site's variable values, as KG nodes (values.jsonld), when it publishes them.
    const values = c.values ? await fetch(c.values).then((r) => (r.ok ? r.json() : null)).catch(() => null) : null;
    const valueOf = (key) => {
      const nodes = values && (values["@graph"] || values);
      const n = Array.isArray(nodes) ? nodes.find((x) => x.key === key) : null;
      return n ? String(n.formatted !== undefined ? n.formatted : n.value) : undefined;
    };
    // The block's profile, when the site declares one for its kind. A profile
    // that fails to load leaves the generic editor and its generic checks.
    const prof = profileFor(c, kind, s);
    let mod = null;
    const notes = [];
    if (prof) {
      try { mod = await import(new URL(prof.module, location.href).href); }
      catch (e) { notes.push("The " + (prof.id || "profile") + " checks did not load (" + e.message + ")."); }
    }
    const facts = ["**Block:** \\u0060" + s.label + "\\u0060", "**Source:** https://github.com/" + repo + "/blob/" + branch + "/" + path, "**On the site:** " + location.href.split("#")[0] + "#" + encodeURIComponent(s.label)];
    const reason = () => (why.value.trim() ? why.value.trim() : "");
    // The folio's suggestion form, when it has one: the same facts, as its fields.
    const suggestForm = (diff) => c.suggestTemplate
      ? { block: s.label, source: "https://github.com/" + repo + "/blob/" + branch + "/" + path, url: location.href.split("#")[0] + "#" + encodeURIComponent(s.label), change: diff, why: reason() }
      : null;
    const fileChange = (title, body, diff) => openIssue(c.repo || repo, title, body, c.suggestTemplate, status, suggestForm(diff));
    // A mode: its own editor, the same issue flow over the text it hands back.
    // get() may be async (an editor in another window answers by postMessage);
    // it is read on submit, not polled.
    if (mod && typeof mod.open === "function") {
      toolbar.hidden = true;
      // The mode's text: the block's source, or, when the host names one
      // (data-suggest-text), what the site BUILT from it, e.g. a Questionnaire
      // compiled from FSH. The source stays the issue's subject either way.
      let text = original;
      if (s.text) {
        try {
          const r = await fetch(new URL(s.text, location.href).href);
          if (!r.ok) throw new Error(r.status + " reading " + s.text);
          text = await r.text();
        } catch (e) { status.textContent = "Could not load the built text: " + e.message; return; }
      }
      // ctx.why is live: the reader's reason as it stands when the mode reads it.
      const ctx = { text: text, sourceText: original, sourcePath: path, src: s.src, path: path, label: s.label, kind: kind, repo: repo, branch: branch, config: c, status: (m) => { status.textContent = String(m); }, get why() { return reason(); } };
      const formBox = el("div"), srcBox = el("div", { hidden: true });
      host.replaceChildren(formBox, srcBox);
      let handle;
      try { handle = await mod.open(formBox, ctx); }
      catch (e) { status.textContent = "The " + (prof.id || "editor") + " did not open: " + e.message; return; }
      surface = { name: "mode", get: () => handle.get(), base: text, destroy: () => { try { if (handle && handle.dispose) handle.dispose(); } catch {} } };
      // Both editors when the mode edits a built text (owner, 2026-10-14: "Both"):
      // the mode's own, and the source itself, raw. The issue carries whichever
      // the reader used; the mode stays open, so switching back loses nothing.
      let onSource = false, srcArea = null;
      if (s.text) {
        const ext = (path.match(/\\.([A-Za-z0-9]+)$/) || [])[1];
        const formBtn = btn("Form", "Edit in the form"), srcBtn = btn(ext ? ext.toUpperCase() : "Source", "Edit the source text");
        const sw = el("div", { className: "fa-sg-tb" }, [el("span", { className: "fa-sg-mode" }, [formBtn, srcBtn])]);
        sw.setAttribute("role", "group");
        sw.setAttribute("aria-label", "Editor");
        host.before(sw);
        const show = () => {
          formBtn.setAttribute("aria-pressed", String(!onSource));
          srcBtn.setAttribute("aria-pressed", String(onSource));
          formBox.hidden = onSource;
          srcBox.hidden = !onSource;
        };
        formBtn.onclick = () => { onSource = false; show(); };
        srcBtn.onclick = () => {
          if (!srcArea) { srcArea = el("textarea", { value: original }); srcArea.setAttribute("aria-label", "The source: " + path); srcBox.append(srcArea); }
          onSource = true; show(); srcArea.focus();
        };
        show();
      }
      status.textContent = notes.join(" ");
      const sourceIssue = async () => {
        const now = srcArea.value;
        if (now === original) { status.textContent = "Nothing has changed yet."; return; }
        const diff = lineDiff(original, now);
        const body = facts.concat(["", "**Suggested change**, made in the source (" + path + "):", "", "\\u0060\\u0060\\u0060diff", diff, "\\u0060\\u0060\\u0060", "", "**Why:**", reason(), ""]).join("\\n");
        if (await fileChange("Suggested edit: " + s.label, body, diff)) close.onclick();
      };
      send.disabled = false;
      send.onclick = async () => {
        if (onSource) return sourceIssue();
        let now;
        try { now = await surface.get(); } catch (e) { status.textContent = "Could not read the edit: " + e.message; return; }
        if (typeof now !== "string" || now === text) { status.textContent = "Nothing has changed yet."; return; }
        let found = [];
        if (typeof mod.check === "function") {
          try { found = (await mod.check(text, now, { kg: (await kgReferences(c)) || undefined })) || []; }
          catch (e) { found = [{ severity: "warning", message: "the checker failed: " + e.message }]; }
        }
        vars.replaceChildren(...found.map(findingItem));
        const errs = found.filter((f) => f.severity === "error");
        if (errs.length) { status.textContent = "Fix first: " + errs.map((f) => String(f.message).slice(0, 60)).join(" \\u00b7 "); return; }
        let custom = null;
        if (typeof mod.issue === "function") { try { custom = await mod.issue(text, now, ctx); } catch { custom = null; } }
        const title = (custom && custom.title) || "Suggested edit: " + s.label;
        // A mode's own body keeps the reader's reason: appended when the body does not already carry it.
        const why = reason();
        const own = custom && custom.body ? (why && custom.body.indexOf(why) < 0 ? custom.body + "\\n\\n**Why:**\\n" + why + "\\n" : custom.body) : null;
        const diff = lineDiff(text, now);
        const issueBody = own || facts.concat(["", "**Suggested change**, made in the " + (prof.id || "profile") + " editor:", "", "\\u0060\\u0060\\u0060diff", diff, "\\u0060\\u0060\\u0060", "", "**Why:**", reason(), ""]).join("\\n");
        // A mode's own form or body wins; otherwise the folio's suggestion form.
        const done = custom && (custom.template || custom.body)
          ? await openIssue(c.repo || repo, title, issueBody, custom.template, status)
          : await fileChange(title, issueBody, diff);
        if (done) close.onclick();
      };
      return;
    }
    const km = (c.suggest && c.suggest.katexMacros) || {};
    const macros = mod && typeof mod.macros === "function" ? mod.macros(km) : undefined;
    const kg = mod && typeof mod.check === "function" ? await kgReferences(c) : null;
    // The harness's tokens and the profile's. A profile whose module keeps its
    // own syntax verbatim (remarkFirst) must not have it wrapped in \\u27e6 \\u27e7
    // as well, and one whose module loaded checks its own syntax: its tokens
    // are shielded and checked here only when its module is not.
    const tokens = faSuggestTokens(prof && prof.tokens);
    const shield = (t) => tokens.wrap(t, !!(mod && mod.remarkFirst));
    const syntaxErrors = (t) => tokens.errors(t, !!mod);
    const wrapped = shield(body);
    let katex = null, lib = null, visualBase = null;
    // Each surface choice takes a ticket; a visual editor still opening when
    // a newer choice (a timeout, Raw, closing the dialog) is made is dropped.
    let ticket = 0;
    const abandoned = () => new Error("abandoned");
    // The visual surface: Crepe, with the profile's feature settings, node views
    // and first remark transformer, the toolbar's commands and the change
    // marks. Its base is Crepe's round-trip of the SOURCE, kept across a
    // switch to raw and back, so escapes Crepe adds are not counted as the
    // reader's change and the marks always compare with the source.
    const visual = async (text) => {
      // The site's own bundle (suggest-editor.ts): Crepe and KaTeX from one
      // copy of ProseMirror, its stylesheet with every import resolved.
      const sc = c.suggest || {};
      const mine = ++ticket;
      const live = () => mine === ticket && dlg.isConnected;
      lib = lib || (await editorBundle());
      const Crepe = lib.Crepe;
      if (mod && mod.nodeViews && !katex) katex = sc.katex ? (await import(sc.katex)).default : lib.default;
      if (!live()) throw abandoned();
      const box = el("div");
      host.replaceChildren(box);
      // The dialog's own toolbar replaces Crepe's selection toolbar, and
      // Crepe's block handle (the wide left gutter) is not used here.
      const opts = { root: box, defaultValue: text, features: { [Crepe.Feature.Toolbar]: false, [Crepe.Feature.BlockEdit]: false } };
      if (mod && typeof mod.featureConfigs === "function") opts.featureConfigs = mod.featureConfigs(Crepe.Feature, km);
      const crepe = new Crepe(opts);
      let baseBlocks = null;
      const marks = lib.Plugin && lib.DecorationSet ? changeMarks(lib, () => baseBlocks) : null;
      // Milkdown's own InitReady timer, found in the schema's wait list so no
      // second copy of @milkdown/core is imported: after it, before the schema
      // builds the parser, is when a remark plugin can still go first, and
      // before the editor state is made a ProseMirror plugin can still join.
      crepe.editor.use((ctx) => {
        const init = (ctx.get("schemaTimer") || []).find((t) => t && t.name === "InitReady");
        return async () => {
          if (init) await ctx.wait(init);
          if (mod && typeof mod.remarkFirst === "function") ctx.update("remarkPlugins", mod.remarkFirst(macros));
          if (mod && mod.nodeViews && katex) ctx.update("nodeView", (v) => v.concat(Object.keys(mod.nodeViews).map((n) => [n, mod.nodeViews[n](katex, km)])));
          if (marks) ctx.update("prosePlugins", (p) => p.concat([marks.plugin]));
        };
      });
      await crepe.create();
      if (!live()) { try { crepe.destroy(); } catch {} throw abandoned(); }
      const view = crepe.editor.action((ctx) => ctx.get("editorView"));
      const run = (cmd, payload) => { view.focus(); crepe.editor.action(lib.callCommand(cmd.key, payload)); };
      const get = () => unwrap(crepe.getMarkdown());
      // The base, and the marks, are the SOURCE as Crepe shows it: this
      // editor's first document when it opened on the source, else a probe
      // editor's (it opened on text carried over from the raw pane).
      if (text === wrapped) {
        if (visualBase === null) visualBase = get();
        if (marks) baseBlocks = baseBlocksOf(view.state.doc);
      } else if (marks || visualBase === null) {
        const probe = new Crepe({ root: el("div"), defaultValue: wrapped, features: { [Crepe.Feature.Toolbar]: false, [Crepe.Feature.BlockEdit]: false } });
        probe.editor.use((ctx) => { const init = (ctx.get("schemaTimer") || []).find((t) => t && t.name === "InitReady"); return async () => { if (init) await ctx.wait(init); if (mod && typeof mod.remarkFirst === "function") ctx.update("remarkPlugins", mod.remarkFirst(macros)); }; });
        await probe.create();
        if (visualBase === null) visualBase = unwrap(probe.getMarkdown());
        if (marks) baseBlocks = baseBlocksOf(probe.editor.action((ctx) => ctx.get("editorView")).state.doc);
        probe.destroy();
        if (!live()) { try { crepe.destroy(); } catch {} throw abandoned(); }
      }
      if (marks) view.dispatch(view.state.tr.setMeta(marks.key, true));
      return {
        name: "visual", get: get, base: visualBase, changes: () => (marks ? marks.count() : null),
        destroy: () => { try { crepe.destroy(); } catch {} },
        bold: () => run(lib.toggleStrongCommand), italic: () => run(lib.toggleEmphasisCommand), strike: () => run(lib.toggleStrikethroughCommand),
        heading: () => run(lib.wrapInHeadingCommand, 3), bullets: () => run(lib.wrapInBulletListCommand), numbers: () => run(lib.wrapInOrderedListCommand),
        code: () => run(lib.toggleInlineCodeCommand), undo: () => run(lib.undoCommand), redo: () => run(lib.redoCommand),
        link: () => { const href = window.prompt("Link address"); if (href) run(lib.toggleLinkCommand, { href: href }); },
      };
    };
    // The raw surface: the block's Markdown exactly as it is; the toolbar types Markdown.
    const rawSurface = (text) => {
      ticket++;
      const ta = el("textarea", { value: text });
      ta.setAttribute("aria-label", "The block's Markdown");
      host.replaceChildren(ta);
      const ex = (c2) => () => { ta.focus(); document.execCommand(c2); };
      return {
        name: "raw", get: () => ta.value, base: body, changes: () => null, destroy: () => {},
        bold: () => rawWrap(ta, "**", "**"), italic: () => rawWrap(ta, "_", "_"), strike: () => rawWrap(ta, "~~", "~~"),
        heading: () => rawWrap(ta, "", "", "### "), bullets: () => rawWrap(ta, "", "", "- "), numbers: () => rawWrap(ta, "", "", "1. "),
        code: () => rawWrap(ta, "\\u0060", "\\u0060"), undo: ex("undo"), redo: ex("redo"),
        link: () => { const href = window.prompt("Link address"); if (href) rawWrap(ta, "[", "](" + href + ")"); },
      };
    };
    // The toolbar: the same buttons on both surfaces.
    const tools = [["B", "Bold", "bold"], ["I", "Italic", "italic"], ["S", "Strikethrough", "strike"], null, ["H", "Heading", "heading"], ["\\u2022", "Bulleted list", "bullets"], ["1.", "Numbered list", "numbers"], null, ["\\ud83d\\udd17", "Link", "link"], ["</>", "Code", "code"], null, ["\\u21b6", "Undo", "undo"], ["\\u21b7", "Redo", "redo"]];
    for (const t of tools) {
      if (!t) { toolbar.append(el("span", { className: "fa-sg-sep" })); continue; }
      const b = btn(t[0], t[1]);
      if (t[2] === "bold") b.style.fontWeight = "700";
      if (t[2] === "italic") b.style.fontStyle = "italic";
      if (t[2] === "strike") b.style.textDecoration = "line-through";
      b.onmousedown = (e) => e.preventDefault();
      b.onclick = () => { if (surface && surface[t[2]]) surface[t[2]](); };
      toolbar.append(b);
    }
    toolbar.append(el("span", { className: "fa-sg-note", textContent: "No underline: underlined text means added." }), mode);
    const rawFirst = !!(prof && prof.rawFirstFor && prof.rawFirstFor.indexOf(kind) >= 0);
    const show = () => {
      visualBtn.setAttribute("aria-pressed", String(surface.name === "visual"));
      rawBtn.setAttribute("aria-pressed", String(surface.name === "raw"));
    };
    // The visual editor, unless it does not open in time: then the raw pane.
    const visualInTime = (text) => new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error("it did not open within " + VISUAL_WAIT_MS / 1000 + " seconds; press Visual to try again")), VISUAL_WAIT_MS);
      visual(text).then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
    });
    try {
      surface = rawFirst ? rawSurface(body) : await visualInTime(wrapped);
    } catch (e) {
      // No editor bundle, or it failed: the same flow over plain Markdown.
      surface = rawSurface(body);
      notes.push("The visual editor did not load (" + e.message + "); editing the Markdown directly.");
    }
    show();
    const describe = () => (surface.name === "raw" ? "Editing the raw Markdown." : wrapped === body ? "" : "Variables, glossary terms and references are shown in \\u27e6 \\u27e7: change, add or delete them freely; their syntax is checked when you submit.");
    status.textContent = notes.concat([describe()]).filter(Boolean).join(" ");
    const switchTo = async (next) => {
      if (surface.name === next) return;
      const text = surface.get();
      surface.destroy();
      status.textContent = next === "raw" ? "" : "Opening the visual editor \u2026";
      try { surface = next === "raw" ? rawSurface(text) : await visualInTime(shield(text)); }
      catch (e) { surface = rawSurface(text); notes.push("The visual editor did not load (" + e.message + ")."); }
      show();
      status.textContent = notes.concat([describe()]).filter(Boolean).join(" ");
    };
    visualBtn.onclick = () => switchTo("visual");
    rawBtn.onclick = () => switchTo("raw");
    // What the profile's checker says the edit introduces: errors block, warnings do not.
    const findings = (text) => {
      if (!mod || typeof mod.check !== "function" || text === surface.base) return [];
      try { return mod.check(surface.base, text, { macros: macros, kg: kg || undefined }) || []; }
      catch (e) { return [{ severity: "warning", message: "the checker failed: " + e.message, line: 0 }]; }
    };
    // Live: how many changes, each variable and its current value, any item
    // whose syntax is broken, and the profile's findings.
    const refresh = () => {
      if (!dlg.isConnected || !surface) return clearInterval(timer);
      const text = surface.get();
      const n = surface.changes();
      const items = [];
      if (n !== null) {
        const li = el("li", {}, [n ? n + (n === 1 ? " change: " : " changes: ") : "No changes yet. ", ...(n ? [Object.assign(document.createElement("ins"), { className: "fa-sg-ins", textContent: "added" }), " ", Object.assign(document.createElement("del"), { className: "fa-sg-del", textContent: "removed" })] : [])]);
        items.push(li);
      } else if (text !== surface.base) items.push(el("li", { textContent: "Changed. Switch to Visual to see the changes marked." }));
      for (const k of variablesIn(text)) { const v = valueOf(k); items.push(el("li", { textContent: k + (v === undefined ? (values ? " \\u2014 not a published variable" : " \\u2014 value not published") : " = " + v) })); }
      for (const b of syntaxErrors(text)) items.push(el("li", { className: "bad", textContent: "Not well-formed: " + b.slice(0, 80) }));
      for (const f of findings(text)) items.push(findingItem(f));
      vars.replaceChildren(...items);
    };
    timer = setInterval(refresh, 800);
    refresh();
    send.disabled = false;
    send.onclick = async () => {
      const now = surface.get();
      if (now === surface.base) { status.textContent = "Nothing has changed yet."; return; }
      const errs = syntaxErrors(now).concat(findings(now).filter((f) => f.severity === "error").map((f) => f.message));
      if (errs.length) { status.textContent = "Fix the syntax first: " + errs.map((e) => e.slice(0, 60)).join(" \\u00b7 "); return; }
      const how = surface.name === "raw" ? "in the raw editor" : "in the visual editor (the diff is against the editor's rendering of the source)";
      const diff = lineDiff(surface.base, now);
      const issue = facts.concat(["", "**Suggested change**, made " + how + ":", "", "\\u0060\\u0060\\u0060diff", diff, "\\u0060\\u0060\\u0060", "", "**Why:**", reason(), ""]).join("\\n");
      if (await fileChange("Suggested edit: " + s.label, issue, diff)) close.onclick();
    };
  };
  const SUGGEST_TITLE = "Suggest a change in a visual editor (opens a GitHub issue)";
  const addSuggest = (root) => {
    // Only over a real DOM: the runtime is also evaluated against stubs (a
    // viewer's own tests), where there is nothing to add a link to.
    const r = root || document;
    if (!r || typeof r.querySelectorAll !== "function") return;
    for (const a of r.querySelectorAll('a[data-fa-link="edit"], a.ba-edit')) {
      // Owner, 2026-12-11: "why two suggest a change?". The panel's ✎ pane
      // reorders a block's links (suggest, feedback, edit), so after the
      // first opening the ✍ is no longer the ✎'s next sibling: look for one
      // anywhere among the ✎'s siblings, or every reopening adds another.
      if (a.parentElement && Array.from(a.parentElement.children).some((n) => n.dataset && n.dataset.faLink === "suggest")) continue;
      const s = sourceOf(a);
      if (!s || !suggestable(config(), s)) continue;
      const b = el("a", { className: "ba-suggest", href: a.getAttribute("href") || "#", title: SUGGEST_TITLE, textContent: "✍ suggest", tabIndex: 0 });
      b.dataset.faLink = "suggest";
      a.after(b);
    }
  };
  // One link per feedback kind the folio declares, beside the block's 📣
  // feedback link, which they replace: each opens that kind's own issue
  // form. A block whose links already carry them is left alone, so a
  // reopened panel never adds a second set.
  const addKinds = (root) => {
    const r = root || document;
    if (!r || typeof r.querySelectorAll !== "function") return;
    const kinds = (config() || {}).feedbackKinds || [];
    if (!kinds.length) return;
    for (const a of r.querySelectorAll('a[data-fa-link="feedback"], a.ba-feedback')) {
      const sibs = a.parentElement ? Array.from(a.parentElement.children) : [];
      let at = a;
      for (const k of kinds) {
        const id = "kind:" + k.name;
        const had = sibs.find((n) => n.dataset && n.dataset.faLink === id);
        if (had) { at = had; continue; }
        const b = el("a", { className: "ba-kind", href: "#", title: k.heading + " (opens a GitHub issue form)", textContent: k.heading, tabIndex: 0 });
        b.dataset.faLink = id;
        at.after(b);
        at = b;
        // A host already filled fills again, so the new link gets its URL.
        const host = b.closest("[data-src]");
        if (host) delete host.dataset.ready;
      }
      a.hidden = true;
    }
  };
  // ── A feedback kind's form, in the panel ──
  //
  // Owner, 2026-12-11: "panel should have nice UI for (semi)structured input
  // that then gets sent to github issue w/ template". A kind whose config
  // carries its form opens it here, beside the text: the block's facts are
  // shown, not asked for; a choice is a row of large buttons, not a menu;
  // code is monospace. Send opens GitHub's form for the kind with every field
  // filled in (template=<form> and one parameter per field id), for the
  // reader to submit. A link too long for GitHub copies its longest fields to
  // the clipboard, to paste. Ctrl/⌘-click still opens GitHub's form directly.
  const KIND_CSS = [
    ".fa-kind-form{display:flex;flex-direction:column;gap:.85rem;margin:.25rem 0 1rem}",
    ".fa-kind-form h4{margin:0;font-size:1.05rem}",
    ".fa-kind-form .fk-facts{font-size:.85rem;opacity:.85;margin:0;overflow-wrap:anywhere}",
    ".fa-kind-form label{display:flex;flex-direction:column;gap:.3rem;font-weight:600}",
    ".fa-kind-form .fk-help{font-weight:400;font-size:.85rem;opacity:.8}",
    ".fa-kind-form input,.fa-kind-form textarea{font:inherit;font-weight:400;padding:.55rem .6rem;border:1px solid #8889;border-radius:6px;background:transparent;color:inherit}",
    ".fa-kind-form textarea{min-height:6rem;resize:vertical}",
    ".fa-kind-form .fk-mono{font-family:var(--fa-font-mono,Menlo,Consolas,monospace);font-size:.88rem;min-height:8rem}",
    ".fa-kind-form .fk-chips{display:flex;flex-wrap:wrap;gap:.4rem}",
    ".fa-kind-form button{min-height:44px;padding:0 .9rem;border:1px solid #8889;border-radius:22px;background:transparent;color:inherit;font:inherit;cursor:pointer}",
    ".fa-kind-form .fk-chips button[aria-checked=true]{background:var(--link,#0b5cad);border-color:var(--link,#0b5cad);color:#fff}",
    ".fa-kind-form .fk-row{display:flex;gap:.5rem;flex-wrap:wrap}",
    ".fa-kind-form .fk-send{background:var(--link,#0b5cad);border-color:var(--link,#0b5cad);color:#fff;font-weight:600}",
    ".fa-kind-form .fk-status{font-size:.9rem;margin:0}.fa-kind-form .fk-status:empty{display:none}",
    ".fa-kind-form .fk-bad{border-color:#b3261e}",
  ].join("");
  const kindUrlFor = (c, k, facts, vals) => {
    const q = new URLSearchParams();
    q.set("title", k.title + (c.content ? " [" + c.content + "]" : "") + ": " + (facts.section ? facts.section + " — " : "") + facts.block);
    q.set("template", k.template);
    for (const f of k.fields || []) { const v = facts[(k.prefill && k.prefill[f]) || f]; if (v) q.set(f, v); }
    for (const id of Object.keys(vals)) if (vals[id]) q.set(id, vals[id]);
    return "https://github.com/" + c.repo + "/issues/new?" + q;
  };
  const kindForm = (a) => {
    const c = config();
    const k = ((c && c.feedbackKinds) || []).find((x) => "kind:" + x.name === a.dataset.faLink);
    const host = a.closest("[data-src]");
    if (!k || !k.form || !k.form.length || !host || !c.repo) return false;
    if (!document.getElementById("fa-kind-css")) document.head.append(el("style", { id: "fa-kind-css", textContent: KIND_CSS }));
    const u = urlsOf(host, c);
    const facts = Object.assign({}, u.facts, { block: host.dataset.block || host.dataset.src });
    const prefilled = (id) => !!facts[(k.prefill && k.prefill[id]) || id] && (k.fields || []).includes(id);
    const form = el("form", { className: "fa-kind-form", noValidate: true });
    const back = el("button", { type: "button", textContent: "‹ Back" });
    form.append(el("div", { className: "fk-row" }, [back]), el("h4", { textContent: k.heading }));
    form.append(el("p", { className: "fk-facts", textContent: "About " + [facts.section, facts.block].filter(Boolean).join(" — ") + ". This is filled in for you." }));
    const get = {};
    for (const f of k.form) {
      if (f.type === "markdown" || prefilled(f.id)) continue;
      const help = f.description ? el("span", { className: "fk-help", textContent: f.description }) : null;
      const name = f.label + (f.required ? "" : " (optional)");
      if (f.type === "dropdown") {
        const box = el("div", { className: "fk-chips" });
        box.setAttribute("role", "radiogroup");
        box.setAttribute("aria-label", f.label);
        let chosen = "";
        for (const o of f.options || []) {
          const b = el("button", { type: "button", textContent: o });
          b.setAttribute("role", "radio");
          b.setAttribute("aria-checked", "false");
          b.onclick = () => { chosen = o; box.querySelectorAll("button").forEach((x) => x.setAttribute("aria-checked", x === b ? "true" : "false")); box.classList.remove("fk-bad"); };
          box.append(b);
        }
        const g = el("div", {}, [el("label", { textContent: name }, help ? [help] : []), box]);
        get[f.id] = { field: f, value: () => chosen, node: box };
        form.append(g);
        continue;
      }
      const input = f.type === "textarea" ? el("textarea", { className: f.mono ? "fk-mono" : "" }) : el("input", { type: "text" });
      if (f.placeholder) input.placeholder = f.placeholder;
      if (f.mono) input.spellcheck = false;
      input.oninput = () => input.classList.remove("fk-bad");
      form.append(el("label", {}, [document.createTextNode(name)].concat(help ? [help] : []).concat([input])));
      get[f.id] = { field: f, value: () => input.value.trim(), node: input };
    }
    const status = el("p", { className: "fk-status" });
    status.setAttribute("role", "status");
    const send = el("button", { type: "submit", className: "fk-send", textContent: "Continue on GitHub →" });
    form.append(el("div", { className: "fk-row" }, [send]), status,
      el("p", { className: "fk-help", textContent: "GitHub opens this form with everything filled in. Check it there and press Submit new issue. You need a GitHub account." }));
    const others = Array.from(a.parentElement.children).filter((n) => n !== form && !n.hidden);
    others.forEach((n) => { n.dataset.fkHid = "1"; n.hidden = true; });
    const done = () => { form.remove(); others.forEach((n) => { delete n.dataset.fkHid; n.hidden = false; }); a.focus(); };
    back.onclick = done;
    form.onsubmit = async (e) => {
      e.preventDefault();
      const vals = {}, missing = [];
      for (const id of Object.keys(get)) { const v = get[id].value(); vals[id] = v; if (get[id].field.required && !v) { missing.push(get[id].field.label); get[id].node.classList.add("fk-bad"); } }
      if (missing.length) { status.textContent = "Please fill in: " + missing.join(", ") + "."; return; }
      let url = kindUrlFor(c, k, facts, vals);
      if (url.length > 7000) {
        // Too long for a link: the longest fields go to the clipboard.
        const long = Object.keys(vals).sort((x, y) => vals[y].length - vals[x].length);
        const moved = [];
        while (url.length > 7000 && long.length) { const id = long.shift(); moved.push(id); vals[id] = ""; url = kindUrlFor(c, k, facts, vals); }
        const text = moved.map((id) => get[id].value()).join("\\n\\n");
        try { await navigator.clipboard.writeText(text); }
        catch { status.textContent = "Too long for a link, and the clipboard is blocked: copy your text, then use Ctrl-click on the button to open the form."; return; }
        status.textContent = "Your " + moved.map((id) => get[id].field.label).join(", ") + " is on the clipboard: paste it into that field on GitHub.";
      } else status.textContent = "Opened on GitHub. Press Submit new issue there.";
      window.open(url, "_blank", "noopener");
    };
    a.after(form);
    const first = form.querySelector("textarea, input, .fk-chips button");
    if (first) first.focus();
    return true;
  };
  document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest('a[data-fa-link^="kind:"]');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
    if (kindForm(a)) e.preventDefault();
  });
  document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest('a[data-fa-link="suggest"]');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    suggest(a);
  });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => addSuggest());
  else addSuggest();
  // ── The block panel: icons on each block, one slide-out pane per icon ──
  //
  // Owner, 2026-11-01 (Q-STY-2): only icons show beside a block; each opens
  // its own pane from the right edge. ✎ "Help improve this section" holds the
  // block's own links (moved in while open, so their facts and handlers stay
  // theirs) with a line on what each does. Another layer adds a pane with
  // window.faBlockPanel.pane(id, { icon, title, render(label, body) }) and
  // its icon with .icon(box, id, count).
  // Owner, 2026-11-02: one small icon per block, "use the feedback icon",
  // in the left gutter: a faint 📣 opens one panel with the block's link, its suggest, feedback
  // and edit, and its public comments. The other icons stay in the box, so
  // a layer can still add a pane, but only the trigger shows on the page.
  const panes = { edit: { icon: "📣", title: "Help improve this section", short: "Improve" } };
  // ✓ Quality checks (owner, 2026-12-03, qou#11022: "QA report reachable
  // from the menu"). A site that publishes per-block QA data names its folder
  // in <meta name="fa-block-qa" content="…/block-qa/">, optionally with
  // data-report="…" for its full report page. The folder holds index.json
  // ({ families: {id: title}, blocks: {label: {slug, status, verdicts}} })
  // and blocks/<slug>.json ({ criteria: {id: {family, result, fresh,
  // reviewer, reviewed_at, notes}} }). A verdict on an older version of the
  // block (fresh: false) is shown as stale, never as its old result. With no
  // such meta there is no QA pane.
  const QA_LABEL = { pass: "pass", warn: "warn", fail: "fail", stale: "stale", na: "n/a", unknown: "no verdict" };
  const qaMeta = () => (typeof document.querySelector === "function" && document.querySelector('meta[name="fa-block-qa"][content]')) || null;
  const qaBase = () => { const m = qaMeta(); return m ? new URL(m.getAttribute("content").replace(/\\/?$/, "/"), location.href).href : ""; };
  let qaIndex = null;
  const qaLoad = () => qaIndex || (qaIndex = fetch(qaBase() + "index.json").then((r) => (r.ok ? r.json() : null)).catch(() => null));
  const qaRes = (c) => (c.fresh === false ? "stale" : c.result === "n/a" ? "na" : c.result || "unknown");
  const qaStatus = (b) => (b && /^(pass|warn|fail)$/.test(b.status) ? b.status : "unknown");
  // The block's status on its one icon, once the index has loaded.
  const qaDots = (root) => {
    if (!qaBase()) return;
    qaLoad().then((ix) => {
      if (!ix || !ix.blocks) return;
      for (const box of (root || document).querySelectorAll(".block-actions[data-block]")) {
        const b = ix.blocks[box.dataset.block], t = box.querySelector(":scope > .ba-trigger");
        if (!b || !t || t.querySelector(".ba-qa")) continue;
        const s = qaStatus(b);
        t.append(el("span", { className: "ba-qa bp-s-" + s, title: "Quality checks: " + QA_LABEL[s] }));
        box.dataset.qa = s;
      }
    });
  };
  panes.qa = {
    icon: "✓",
    title: "Quality checks",
    short: "QA",
    has: () => !!qaBase(),
    dot: (box) => box.dataset.qa || "",
    page: (label) => { const m = qaMeta(), r = m && m.getAttribute("data-report"); return r ? new URL(r, location.href).href.replace(/#.*$/, "") + "#" + encodeURIComponent(label).replace(/%3A/g, ":") : ""; },
    render: (label, body) => {
      const m = qaMeta(), report = m && m.getAttribute("data-report");
      body.append(el("p", { className: "bp-sub", textContent: "Loading the quality checks…" }));
      qaLoad().then((ix) => {
        const b = ix && ix.blocks && ix.blocks[label];
        if (!b) { body.replaceChildren(el("p", { textContent: "No quality checks are recorded for this block." })); return null; }
        return fetch(qaBase() + "blocks/" + encodeURIComponent(b.slug) + ".json").then((r) => (r.ok ? r.json() : null)).then((d) => {
          body.replaceChildren();
          const crit = (d && d.criteria) || {};
          const n = {};
          for (const c of Object.values(crit)) { const r = qaRes(c); n[r] = (n[r] || 0) + 1; }
          const sum = el("div", { className: "bp-qa-sum" }, [el("b", { textContent: "QA: " + QA_LABEL[qaStatus(b)] })]);
          for (const r of ["pass", "warn", "fail", "stale", "na"]) if (n[r]) sum.append(el("span", { className: "bp-chip bp-s-" + r, textContent: n[r] + " " + QA_LABEL[r] }));
          body.append(sum);
          const rank = { fail: 0, warn: 1, stale: 2, unknown: 2, pass: 3, na: 4 };
          const fams = Object.assign({}, ix.families || {});
          for (const c of Object.values(crit)) if (!fams[c.family || "other"]) fams[c.family || "other"] = c.family || "Other";
          for (const [fid, ftitle] of Object.entries(fams)) {
            const rows = Object.entries(crit).filter(([, c]) => (c.family || "other") === fid).sort((x, y) => rank[qaRes(x[1])] - rank[qaRes(y[1])]);
            if (!rows.length) continue;
            const worst = qaRes(rows[0][1]);
            const det = el("details", { className: "bp-qa-fam" });
            if (worst === "fail" || worst === "warn") det.open = true;
            det.append(el("summary", {}, [el("span", { textContent: ftitle }), el("span", { className: "bp-chip bp-s-" + worst, textContent: rows.length + " checks · worst " + QA_LABEL[worst] })]));
            for (const [k, c] of rows) {
              const who = c.reviewer === "agent" ? "agent review" : c.reviewer || "";
              const meta = [who, c.reviewed_at, c.fresh === false ? "judged an older version" : "", c.notes].filter(Boolean).join(" · ");
              det.append(el("div", { className: "bp-qa-row" }, [el("code", { textContent: k }), el("span", { className: "bp-chip bp-s-" + qaRes(c), textContent: QA_LABEL[qaRes(c)] }), el("div", { className: "bp-sub", textContent: meta })]));
            }
            body.append(det);
          }
          const links = [el("a", { href: qaBase() + "blocks/" + encodeURIComponent(b.slug) + ".json", textContent: "This block's data" })];
          if (report) links.unshift(el("a", { href: new URL(report, location.href).href, textContent: "Full QA report" }));
          body.append(el("p", { className: "bp-qa-foot" }, links));
        });
      }).catch(() => body.replaceChildren(el("p", { textContent: "The quality checks could not be loaded from " + qaBase() + "." })));
    },
  };
  // 📚 References (owner, 2026-12-03, qou#11022): the block's bibliography
  // entries, browsable in the panel. Each \cite on the page is a
  // span.cite[data-keys] whose links go to the published bibliography's page
  // for that reference. The pane reads that page and shows its entry
  // (.fa-bib-detail), and, when the reference has a library copy, the cited
  // results it holds: each statement as printed (its fair-use snapshot),
  // with the folio blocks that cite or formalise it (library-realisation/v1,
  // drawn by the bibliography page's own view, library-realisation-view.ts).
  // The results THIS block relies on come first. A key with no published
  // page is listed as unresolved.
  const faReal = (() => {
    const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
${REALISATION_VIEW_JS}
    return { fetchRealisations, realisationsHtml, markRealisedRows, css: ${JSON.stringify(REALISATION_CSS)} };
  })();
  const blkOf = (box) => (box && (box.closest(".fa-block") || box.closest("[data-src]") || box.parentElement)) || null;
  const keyOfHref = (h) => { try { return decodeURIComponent(new URL(h, location.href).pathname.split("/").filter(Boolean).pop() || ""); } catch { return ""; } };
  const refsOf = (box) => {
    const b = blkOf(box), out = [], seen = {};
    if (!b) return out;
    for (const sp of b.querySelectorAll("span.cite[data-keys]")) {
      if (sp.closest(".fa-block-panel")) continue;
      const links = {};
      for (const a of sp.querySelectorAll("a[href]")) { const k = keyOfHref(a.getAttribute("href")); if (k) links[k] = a; }
      for (const k of sp.dataset.keys.split(/\\s+/).filter(Boolean)) {
        if (seen[k]) continue;
        seen[k] = 1;
        const a = links[k];
        out.push({ key: k, href: a ? a.href : "", text: a ? a.textContent.trim() : k });
      }
    }
    return out;
  };
  const refPages = {};
  const refPage = (href) => refPages[href] || (refPages[href] = fetch(href).then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); }));
  // The site root of a bibliography page, read off the route its own
  // realisation script declares (var route="/…/"), so the library data is
  // found at any depth.
  const bibRoot = (href, html) => {
    const i = html.indexOf("var route=");
    if (i < 0) return "";
    try {
      const route = JSON.parse(html.slice(i + 10, html.indexOf(";", i)));
      const u = new URL(href), at = u.pathname.indexOf(route);
      return at < 0 ? "" : u.origin + u.pathname.slice(0, at + 1);
    } catch { return ""; }
  };
  const usedHere = (s, label) => (s.usedBy || []).concat(...(s.realisations || []).map((f) => f.usedBy || [])).some((u) => u && u.label === label);
  const fillRef = (ref, holder, label) => {
    holder.replaceChildren(el("p", { className: "bp-sub", textContent: "Loading the entry…" }));
    refPage(ref.href).then((html) => {
      const doc = new DOMParser().parseFromString(html, "text/html");
      const sec = doc.querySelector(".fa-bib-detail");
      if (!sec) throw new Error("no entry on the page");
      const node = document.importNode(sec, true);
      for (const s of node.querySelectorAll("script")) s.remove();
      // The entry's links are relative to its own page.
      for (const e of node.querySelectorAll("[href],[src]")) for (const at of ["href", "src"]) {
        const v = e.getAttribute(at);
        if (v && !/^(data:|javascript:)/i.test(v)) try { e.setAttribute(at, new URL(v, ref.href).href); } catch {}
      }
      for (const h of node.querySelectorAll("h1,h2")) h.remove();
      holder.replaceChildren(node);
      const slot = node.querySelector(".fa-bib-real[data-fa-bib-library]"), root = bibRoot(ref.href, html);
      if (!slot || !root) return;
      faReal.fetchRealisations(root + "assets/library/", slot.getAttribute("data-fa-bib-library")).then((rd) => {
        const ss = (rd && rd.statements) || [];
        if (!ss.length) return;
        const mine = ss.filter((s) => usedHere(s, label)), rest = ss.filter((s) => !usedHere(s, label));
        let h = "";
        if (mine.length) h += "<h3>The results this block relies on</h3>" + faReal.realisationsHtml({ statements: mine }, root, null, false);
        if (rest.length) h += (mine.length ? '<details class="bp-ref-more"><summary>Other results the folio cites from this source (' + rest.length + ")</summary>" : "<h3>Results the folio cites from this source</h3>") +
          faReal.realisationsHtml({ statements: rest }, root, null, false) + (mine.length ? "</details>" : "");
        slot.innerHTML = h;
        slot.hidden = false;
      }).catch((e) => { slot.hidden = false; slot.textContent = "Could not read the cited results: " + (e && e.message || e); });
    }).catch((e) => {
      holder.replaceChildren(el("p", { textContent: "The entry could not be loaded (" + (e && e.message || e) + "). " }), el("a", { href: ref.href, textContent: "Open its page" }));
    });
  };
  panes.refs = {
    // An open book: the stack of books read as a blob at gutter size
    // (owner, 2026-12-15: "biblio does not look like a book").
    icon: "📖",
    title: "References",
    short: "Refs",
    // Every block has the pane when the document has a bibliography, cited
    // or not (owner, 2026-12-04: "missing other panel functions (translations,
    // bib)"): a block with no citation shows the link to the bibliography.
    has: (box) => refsOf(box).length > 0 || !!bibliographyHref(),
    page: (label, box) => {
      const rs = refsOf(box).filter((r) => r.href);
      if (!rs.length) return bibliographyHref();
      return rs.length === 1 ? rs[0].href : new URL("../../", rs[0].href).href;
    },
    render: (label, body, box) => {
      if (!document.getElementById("fa-bp-refs-css")) document.head.append(el("style", { id: "fa-bp-refs-css", textContent: faReal.css.split("\\n").map((l) => (l.startsWith(".") ? ".bp-ref " + l : l)).join("\\n") }));
      const rs = refsOf(box);
      const bib = bibliographyHref();
      const all = () => { if (bib) body.append(el("p", {}, [el("a", { className: "bp-ref-all", href: bib, textContent: "\ud83d\udcd6 Every work this document cites" })])); };
      if (!rs.length) { body.append(el("p", { className: "bp-sub", textContent: "This block cites no source." })); all(); return; }
      body.append(el("p", { className: "bp-sub", textContent: rs.length === 1 ? "The source this block cites." : "The " + rs.length + " sources this block cites. Open one to see its entry and the results the folio uses from it." }));
      for (const r of rs) {
        const det = el("details", { className: "bp-ref" }), holder = el("div", { className: "bp-ref-body" });
        const sum = el("summary", {}, [el("span", { className: "bp-ref-name", textContent: r.text })]);
        if (r.href) sum.append(el("a", { className: "bp-ref-own", href: r.href, textContent: "↗", title: "This reference's own page" }));
        else sum.append(el("span", { className: "bp-chip bp-s-unknown", textContent: "not in the bibliography" }));
        det.append(sum, holder);
        if (r.href) det.addEventListener("toggle", () => { if (det.open && !holder.dataset.done) { holder.dataset.done = "1"; fillRef(r, holder, label); } });
        body.append(det);
        if (rs.length === 1 && r.href) det.open = true;
      }
      all();
    },
  };
  // The block in the page's other languages, at the same anchor. A page whose
  // translation review mounts its own 🌐 pane on the block keeps that one.
  panes.languages = {
    icon: "\ud83c\udf10",
    title: "Translations",
    short: "Languages",
    has: (box) => !box.querySelector(':scope > .ba-ic[data-pane="translation"]') && (blockTranslations(box.dataset.block || "").length > 0 || !!pageBadges()),
    render: (label, body) => {
      const b = pageBadges();
      if (b) {
        badgesHome = el("span", { hidden: true });
        b.parentNode.insertBefore(badgesHome, b);
        badges = b;
        body.append(el("p", { className: "bp-sub", textContent: "This page: its languages and their translation QA." }), b);
      }
      if (!blockTranslations(label).length) return;
      const ul = el("ul", { className: "bp-translations" });
      for (const tr of blockTranslations(label)) {
        const a = el("a", { href: tr.href, textContent: tr.name });
        a.setAttribute("hreflang", tr.lang);
        a.setAttribute("lang", tr.lang);
        ul.append(el("li", {}, [a]));
      }
      body.append(el("p", { className: "bp-sub", textContent: "This block in the document's other languages." }), ul);
    },
  };
  // Owner, 2026-11-19: a ∀ beside the 📣 for a block a Lean declaration
  // formalises. It is NOT folded into the 📣 panel: it opens its own, with the
  // declaration, its status (the PDF ∀ mark's colours) and links to the
  // rendered Lean docs and the source. The facts are the box's data-lean-*
  // attributes (leanDataAttrs); a link the build could not resolve is absent.
  const LEAN_STATUS = {
    compiled: ["Compiled", "sorry-free: Lean checks the statement and its proof", "#2e7d32"],
    drafted: ["Drafted", "stated in Lean, not yet sorry-free", "#6a1b9a"],
    stubbed: ["Stub", "a placeholder, not yet a formalisation", "#c62828"],
  };
  const LEAN_DOT = { compiled: "pass", drafted: "warn", stubbed: "fail" };
  panes.lean = {
    icon: "\u2200",
    title: "Lean formalisation",
    short: "Lean",
    has: (box) => !!box.dataset.lean,
    dot: (box) => LEAN_DOT[box.dataset.leanStatus] || "",
    page: (label, box) => (box && box.dataset.leanDoc) || "",
    render: (label, body, box) => {
      const d = (box && box.dataset) || {};
      if (!d.lean) return;
      body.append(el("p", {}, [el("code", { className: "bp-lean-decl", textContent: d.lean })]));
      const st = LEAN_STATUS[d.leanStatus];
      if (st) {
        const dot = el("span", { className: "bp-lean-dot", textContent: "\u25cf " });
        dot.style.color = st[2];
        body.append(el("p", { className: "bp-lean-status" }, [dot, el("b", { textContent: st[0] }), document.createTextNode(": " + st[1])]));
      }
      // The rendered declaration, loaded from its KG node by the render's own
      // script (owner, 2026-11-28: "rendered lean in familiar rendering as well
      // as all the stats, links ... dynamically loaded from KG"). The links
      // below stay, so the pane is useful when the node cannot be loaded.
      if (d.leanNode && d.leanRender) {
        const holder = el("div", { className: "bp-lean-node" });
        body.append(holder);
        const abs = (u) => new URL(u, location.href).href;
        if (d.leanCss && !document.querySelector('link[data-lean-css="' + abs(d.leanCss) + '"]')) {
          const css = el("link", { rel: "stylesheet", href: abs(d.leanCss) });
          css.setAttribute("data-lean-css", abs(d.leanCss));
          document.head.append(css);
        }
        const draw = () => window.faLeanDecl.render(holder, { node: abs(d.leanNode), fallback: d.leanMod ? { module: abs(d.leanMod), name: d.lean } : undefined, compact: true });
        if (window.faLeanDecl) draw();
        else {
          holder.textContent = "Loading the rendered declaration\u2026";
          const s = document.createElement("script");
          s.src = abs(d.leanRender);
          s.onload = draw;
          s.onerror = () => { holder.textContent = "The Lean renderer could not be loaded from " + s.src + "."; };
          document.head.append(s);
        }
      }
      const links = [];
      if (d.leanDoc) links.push(el("a", { href: d.leanDoc, textContent: "\ud83d\udcd8 Open in the Lean viewer", title: "The declaration in the folio's rendered Lean (its Lean graph viewer)" }));
      if (d.leanSrc) links.push(el("a", { href: d.leanSrc, textContent: "\u2200 Lean source on GitHub", title: "The declaration in its .lean file" }));
      for (const a of links) { a.className = "bp-lean-link"; body.append(a); }
      if (!links.length) body.append(el("p", { className: "bp-sub", textContent: "No published page or source link for this declaration." }));
    },
  };
  // Owner, 2026-11-02 (18:16Z): "already anchor in lhs gutter ... needs to
  // be greyed out. we only need one. put feedback in left gutter. no right
  // gutter", and (18:17Z) "anchor hover should appear when over title AND
  // content". So the theme's own heading anchor stays, always shown but grey,
  // and coloured while the pointer is over its heading or that heading's
  // section (.fa-hot, set below); each block's 📣 sits in the same left
  // gutter, coloured while its block is hovered; the block's 🔗 lives only in
  // the panel, as its copy-link button.
  // Owner, 2026-11-06, SUPERSEDING the gutter side above: "get rid of left
  // gutter ... but display needs a bit of padding on both sides. right gutter
  // was already there". So the theme's 32px left gutter shrinks to padding,
  // and the 🔗, 📣 and 🔖 all hang in the right gutter. The 🔗 is placed
  // against .main-content, not its heading, so a heading inside a bordered box
  // (a harness section) still puts it in the page gutter, not inside the box.
  const ON = "{opacity:1;filter:none}";
  const LINK_CSS = "html.fa-bp .ba-moved{display:none!important}" +
    // A lazy page fills a block after its box: its own 🔗 is hidden by place.
    "html.fa-bp .ba-has+.fa-blk a.block-anchor{display:none}" +
    ".ba-ic.ba-copied{border-color:#2e7d32;background:#2e7d32;color:#fff}" +
    ".ba-ic{position:relative;width:28px;height:28px;padding:0;border:1px solid #8885;border-radius:7px;background:color-mix(in srgb,currentColor 5%,transparent);color:inherit;font-size:14px;line-height:1;cursor:pointer}" +
    "html.fa-bp .block-actions{opacity:1}" +
    // Owner, 2026-12-03 (qou#11022): ONE icon beside a block. The ∀ and 🔖
    // stay in the box (their facts and the bookmark state live there) but show
    // only as tray buttons in the panel.
    // Owner, 2026-12-15: "should also have badge when lean is there" and
    // "biblio does not look like a book": the ∀ (a Lean declaration) and the
    // 📖 (cited sources) show again under the ⋮, as badges of what the block has.
    "html.fa-bp .block-actions>.ba-ic:not(.ba-trigger):not(.ba-lean):not(.ba-refs),html.fa-bp .fa-block-panel .block-actions>.ba-ic{display:none}" +
    "html.fa-bp .block-actions>.ba-trigger{font-weight:700}" +
    ".ba-trigger .ba-qa{position:absolute;right:-3px;bottom:-3px;width:8px;height:8px;border-radius:50%;box-shadow:0 0 0 2px var(--body-background-color,#fff)}" +
    ".ba-qa.bp-s-pass,.bp-dot.bp-s-pass{background:#2e7d32}.ba-qa.bp-s-warn,.bp-dot.bp-s-warn{background:#b35900}.ba-qa.bp-s-fail,.bp-dot.bp-s-fail{background:#c62828}.ba-qa.bp-s-unknown,.bp-dot.bp-s-unknown{background:#8a8d99}" +
    // The panel: a third of the window (at least 380px), the whole window
    // with ⤢, and the whole width on a phone. Its top (title, tray, ‹ ›) stays
    // put while the pane under it scrolls.
    "html.fa-bp .fa-block-panel.bp-d{width:max(min(380px,100vw),33.333vw);padding:0;display:flex;flex-direction:column;overflow:hidden;transition:transform .16s ease,width .16s ease}" +
    "html.fa-bp .fa-block-panel.bp-d.bp-full{width:100vw}" +
    // Below a fixed DRAFT or staging banner, and in the page's own colours
    // where the theme sets no variables (a dark page keeps a dark panel),
    // and over the rail's menu button, which a phone-width panel covers.
    "html.fa-bp .fa-block-panel{z-index:2147483000;top:var(--fa-staging-offset,0px);background:var(--body-background-color,Canvas);color:var(--body-text-color,CanvasText)}" +
    "@media (max-width:49.99rem){html.fa-bp .fa-block-panel.bp-d{width:100vw}}" +
    "@media (min-width:72rem){html.fa-bp.fa-bp-docked body{padding-right:max(min(380px,100vw),33.333vw);box-sizing:border-box}html.fa-bp.fa-bp-docked .fa-block-panel.bp-d:not(.bp-full){box-shadow:none;border-left:1px solid var(--border-color,#e1e4e8)}html.fa-bp.fa-bp-docked .fa-translation-badges:not(.bp-body .fa-translation-badges){display:none}}" +
    ".bp-d .bp-body .fa-translation-badges{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 12px}" +
    ".bp-d .bp-top{flex:none;border-bottom:1px solid #8885}" +
    // The References pane: one closed row per cited source.
    ".bp-d .bp-ref{border:1px solid #8884;border-radius:8px;margin:8px 0}.bp-d .bp-ref>summary{display:flex;gap:8px;align-items:center;padding:8px 10px;cursor:pointer}.bp-d .bp-ref-name{flex:1;min-width:0;overflow-wrap:anywhere}.bp-d .bp-ref-own{text-decoration:none}.bp-d .bp-ref-body{padding:0 10px 10px;overflow-wrap:anywhere}.bp-d .bp-ref-body img{max-width:100%;height:auto}.bp-d .bp-ref-body h3{font-size:.95rem}" +
    ".bp-d .bp-head{display:flex;gap:6px;align-items:flex-start;padding:12px 14px 4px}.bp-d .bp-tt{flex:1;min-width:0}.bp-d .bp-tt h3{margin:0;font-size:1rem;line-height:1.3}.bp-d .bp-tt .bp-sub{margin:0;overflow-wrap:anywhere}" +
    ".bp-d .bp-ib{flex:none;min-width:32px;height:32px;padding:0 6px;border:1px solid #8886;border-radius:7px;background:none;color:inherit;font:inherit;font-size:16px;line-height:1;cursor:pointer}.bp-d .bp-ib:hover,.bp-d .bp-ib:focus-visible{border-color:var(--link,#0b5cad)}" +
    ".bp-d .bp-tray{display:flex;gap:2px;padding:4px 8px 8px;overflow-x:auto;scroll-snap-type:x proximity}" +
    ".bp-d .bp-tab{position:relative;flex:1 0 62px;scroll-snap-align:start;display:flex;flex-direction:column;align-items:center;gap:3px;padding:7px 4px 5px;border:1px solid transparent;border-radius:9px;background:none;color:inherit;font:inherit;font-size:.72rem;font-weight:600;opacity:.8;cursor:pointer}" +
    ".bp-d .bp-tab:hover,.bp-d .bp-tab:focus-visible{opacity:1;background:color-mix(in srgb,var(--link,#0b5cad) 10%,transparent)}" +
    ".bp-d .bp-tab[aria-selected=true]{opacity:1;border-color:var(--link,#0b5cad);background:color-mix(in srgb,var(--link,#0b5cad) 12%,transparent)}" +
    ".bp-d .bp-tab.bp-act{opacity:.65}.bp-d .bp-tab.bp-act:first-of-type{margin-left:6px}.bp-d .bp-gi{font-size:1.2rem;line-height:1}.bp-d .bp-tl{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}" +
    ".bp-d .bp-dot{position:absolute;top:6px;right:calc(50% - 16px);width:7px;height:7px;border-radius:50%}" +
    ".bp-d .bp-tab.ba-copied,.bp-d .bp-tab.bp-bookmark[aria-pressed=true]{opacity:1;border-color:#2e7d32;background:#2e7d32;color:#fff}" +
    ".bp-d .bp-page{flex:none;font-size:.78rem;white-space:nowrap}.bp-d .bp-page[hidden],.bp-d .bp-ib[hidden]{display:none}" +
    ".bp-d .bp-nav{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:4px 14px 8px;font-size:.82rem}.bp-d .bp-nav[hidden]{display:none}.bp-d .bp-where{flex:1;min-width:0;text-align:center;opacity:.85}" +
    ".bp-d .bp-body{flex:1;min-height:0;overflow-y:auto;padding:12px 18px 24px}.bp-d.bp-full .bp-body>*{max-width:60rem;margin-left:auto;margin-right:auto}" +
    ".bp-chip{display:inline-block;font-size:.72rem;font-weight:600;line-height:1.5;padding:0 6px;border:1px solid currentColor;border-radius:9px;white-space:nowrap}" +
    ".bp-chip.bp-s-pass{color:#2e7d32}.bp-chip.bp-s-warn{color:#b35900}.bp-chip.bp-s-fail{color:#c62828}.bp-chip.bp-s-stale,.bp-chip.bp-s-unknown,.bp-chip.bp-s-na{color:#6b6f80}" +
    ".bp-qa-sum{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:.5rem}" +
    ".bp-qa-fam{border-top:1px solid #8885;padding:.35rem 0}.bp-qa-fam>summary{display:flex;gap:8px;align-items:center;justify-content:space-between;cursor:pointer;font-weight:600}" +
    ".bp-qa-row{display:grid;grid-template-columns:1fr auto;gap:2px 8px;padding:.3rem 0 .3rem .8rem;border-bottom:1px dashed #8884}.bp-qa-row code{font-size:.78rem;overflow-wrap:anywhere}.bp-qa-row .bp-sub{grid-column:1/-1;margin:0}" +
    ".bp-qa-foot{display:flex;flex-wrap:wrap;gap:12px;margin-top:.8rem}" +
    // Owner, 2026-11-02 (dth-pc): "need a bit of padding between content and
    // grill", kept: .75rem of backdrop either side of the white panel, 1rem
    // inside it (owner, 2026-11-06: "need bit padding to left of text and
    // buttons"), then the right gutter the icons sit in. The 📣's margin is
    // the panel's 1rem padding plus the anchor's 2.25rem, so both line up.
    // Owner, 2026-11-08: "i dont wnat the left grill between LHS navbar and
    // dsiplay content" — the .75rem of backdrop on the LEFT showed as a grey
    // strip under the blue bar. It is gone: the white panel now meets the
    // navbar, and its own 1rem keeps the text off the edge.
    "@media (min-width:50rem){html.fa-bp .main-content-wrap{padding-left:0;padding-right:2.5rem}" +
    "html.fa-bp .main-content{position:relative;padding-left:1rem;padding-right:1rem}" +
    "html.fa-bp .main-content :is(h1,h2,h3,h4,h5,h6):has(>.anchor-heading){position:static}" +
    "html.fa-bp .main-content .anchor-heading{left:auto;right:-2.25rem;top:auto;height:auto;width:1.5rem}" +
    "html.fa-bp .main-content .block-actions{float:right;clear:right;width:1.5rem;margin:0 -3.25rem 6px 0;text-align:center}" +
    // A section's box hangs under its heading's 🔗, placed like the 🔗 against
    // .main-content so a heading inside a bordered box still uses the gutter.
    "html.fa-bp .main-content .fa-sec-actions{position:absolute;float:none;right:-2.25rem;margin:0}" +
    // A standalone page (an IG's thin layout) has no .main-content-wrap to
    // pad, so its column leaves the same gutter itself.
    "html.fa-bp .fa-page-main.main-content:has(>.fa-sec-actions){margin-right:2.5rem}}" +
    // Below 50rem there is no gutter, so a section's box sits in the text
    // column under its heading. Owner, 2026-11-13 ("phone first"): there it is
    // ONE row, right-aligned, not the gutter's column, which left two icon
    // heights of empty space under every heading on a phone.
    "@media (max-width:49.99rem){html.fa-bp .main-content .fa-sec-actions{flex-direction:row;justify-content:flex-end;align-items:center;gap:8px}}" +
    // A section's QA / TR chips, under its 📣 and 🔖 in the gutter; pressed,
    // they open the section's panel, where each badge says what it found.
    "html.fa-bp .main-content .fa-sec-actions>.fa-sec-qa{order:9;margin:0;display:flex;flex-direction:column;align-items:center;gap:2px}" +
    "html.fa-bp .main-content .fa-sec-actions>.fa-sec-qa .fa-qa-badges{display:flex;flex-direction:column;gap:2px;margin:0}" +
    "html.fa-bp .main-content .fa-sec-actions>.fa-sec-qa .fa-qa-badge{min-height:0;padding:1px 2px;font-size:9px;cursor:pointer}" +
    "html.fa-bp .main-content .fa-sec-actions>.fa-sec-qa .fa-qa-panel{display:none}" +
    "html.fa-bp .fa-block-panel .fa-sec-qa{display:block;margin:1rem 0 0;text-align:left}" +
    "html.fa-bp .fa-block-panel .fa-sec-qa::before{content:'Quality checks';display:block;font-weight:600;font-size:.9rem;margin-bottom:.3rem}" +
    "html.fa-bp .fa-block-panel .fa-sec-qa .fa-qa-badges{display:flex;flex-direction:column;align-items:stretch;gap:.3rem;margin:0}" +
    "html.fa-bp .fa-block-panel .fa-sec-qa .fa-qa-badge{display:flex;width:100%;box-sizing:border-box;text-align:left;font-size:.8rem}" +
    "html.fa-bp .fa-block-panel .fa-sec-qa span.fa-qa-badge{cursor:default;opacity:.85}" +
    "html.fa-bp .fa-block-panel .fa-sec-qa span.fa-qa-badge::after{content:attr(title);margin-left:.5em}" +
    "html.fa-bp .fa-hot+.fa-sec-actions>.ba-ic" + ON +
    // Its feedback link is the panel's content, not a second icon on the page.
    "html.fa-bp .fa-sec-actions>a{display:none}html.fa-bp .fa-block-panel .fa-sec-actions>a{display:block;margin:.5rem 0;padding:.55rem .7rem;border:1px solid #8885;border-radius:8px;text-decoration:none}" +
    "html.fa-bp .block-actions>.ba-trigger,html.fa-bp .block-actions>.ba-bookmark,html.fa-bp .block-actions>.ba-lean,html.fa-bp .block-actions>.ba-refs{width:20px;height:20px;border:0;background:none;font-size:13px;opacity:.75;filter:none}" +
    "html.fa-bp .block-actions>.ba-trigger .ba-n{top:-4px;right:-6px;font-size:9px;padding:0 3px}" +
    // The ∀ and 📖 badges under the ⋮ are shorter than it, so a short block's
    // column stays about as tall as the block (owner, 2026-12-15).
    "html.fa-bp .main-content .block-actions>.ba-lean,html.fa-bp .main-content .block-actions>.ba-refs{height:16px;line-height:16px;font-size:12px}" +
    "html.fa-bp .block-actions:hover>.ba-trigger,html.fa-bp .ba-trigger:focus-visible,html.fa-bp .ba-trigger[aria-expanded=true],html.fa-bp :not(.main-content,.fa-doc,main):hover>.block-actions>.ba-trigger,html.fa-bp p:has(+.fa-blk:hover)>.block-actions>.ba-trigger" + ON +
    // Owner, 2026-11-09: "anchor is only highlighted on the content block it
    // is in, but not feedback and bookmark ... always highlighted on any
    // content block". A section's box hangs straight off .main-content, so
    // ":hover>" matched the whole page and lit every box at once. The page
    // column is not a block: a section's box lights from its .fa-hot heading.
    // The ∀ lights with its block like the 📣, in its status colour.
    "html.fa-bp .block-actions:hover>.ba-lean,html.fa-bp .ba-lean:focus-visible,html.fa-bp .ba-lean[aria-expanded=true],html.fa-bp :not(.main-content,.fa-doc,main):hover>.block-actions>.ba-lean,html.fa-bp p:has(+.fa-blk:hover)>.block-actions>.ba-lean" + ON +
    "html.fa-bp .block-actions>.ba-lean{font-weight:700;font-family:serif}html.fa-bp .ba-lean[data-status=compiled]{color:#2e7d32}html.fa-bp .ba-lean[data-status=drafted]{color:#6a1b9a}html.fa-bp .ba-lean[data-status=stubbed]{color:#c62828}" +
    ":root[data-fa-scheme=dark] .ba-lean[data-status=compiled]{color:#81c784}:root[data-fa-scheme=dark] .ba-lean[data-status=drafted]{color:#ce93d8}:root[data-fa-scheme=dark] .ba-lean[data-status=stubbed]{color:#ef9a9a}" +
    // The 📖 badge lights with its block like the ∀.
    "html.fa-bp .block-actions:hover>.ba-refs,html.fa-bp .ba-refs:focus-visible,html.fa-bp .ba-refs[aria-expanded=true],html.fa-bp :not(.main-content,.fa-doc,main):hover>.block-actions>.ba-refs,html.fa-bp p:has(+.fa-blk:hover)>.block-actions>.ba-refs" + ON +
    ".ba-refs svg{width:1em;height:1em;vertical-align:-.12em}" +
    "html.fa-bp .block-actions:hover>.ba-bookmark,html.fa-bp .ba-bookmark:focus-visible,html.fa-bp .ba-bookmark[aria-pressed=true],html.fa-bp :not(.main-content,.fa-doc,main):hover>.block-actions>.ba-bookmark,html.fa-bp p:has(+.fa-blk:hover)>.block-actions>.ba-bookmark" + ON +
    // Owner, 2026-11-08: "pin icon does not get highlighted on hover". A
    // pressed 🔖 is always in full colour, so hovering it changed nothing.
    // Every gutter icon now lights a tinted tile under the pointer, pressed
    // or not, so the one you are about to press is always the one that shows.
    "html.fa-bp .block-actions>.ba-trigger,html.fa-bp .block-actions>.ba-bookmark,html.fa-bp .block-actions>.ba-lean,html.fa-bp .block-actions>.ba-refs,html.fa-bp .main-content .anchor-heading{border-radius:5px;transition:background-color .12s}" +
    "html.fa-bp .block-actions>.ba-trigger:hover,html.fa-bp .block-actions>.ba-bookmark:hover,html.fa-bp .block-actions>.ba-lean:hover,html.fa-bp .block-actions>.ba-refs:hover,html.fa-bp .main-content .anchor-heading:hover{opacity:1;filter:none;background:color-mix(in srgb,var(--link,#0b5cad) 18%,transparent)}" +
    // Owner, 2026-11-09: "no indication if a bookmark has been selected or
    // not". Hovering a block lights every gutter icon in full colour, so a
    // pressed 🔖 looked the same as one that was not. A pressed 🔖 now keeps
    // a tinted tile with an accent ring at all times, hovered or not.
    "html.fa-bp .block-actions>.ba-bookmark[aria-pressed=true]{opacity:1;filter:none;background:color-mix(in srgb,var(--link,#0b5cad) 24%,transparent);box-shadow:inset 0 0 0 1.5px var(--link,#0b5cad)}" +
    "html.fa-bp .block-actions>.ba-bookmark[aria-pressed=true]:hover{background:color-mix(in srgb,var(--link,#0b5cad) 34%,transparent)}" +
    // Owner, 2026-11-29: "lost anchors on RHS" and "dont make the icons so
    // opaqye whn not fovered". At .35 and in grey the 🔗 and 📣 all but
    // vanished on the dark scheme's backdrop. At rest they are now in their
    // own colour at .75, and full strength under the pointer as before.
    "html.fa-bp .main-content .anchor-heading svg{visibility:visible;opacity:.75;filter:none}" +
    // Pressing a 🔗 copies its address (owner, same day: "need to be able to
    // copy ancor value"); the tile turns green for two seconds, as the
    // panel's copy-link button does.
    "html.fa-bp .main-content .anchor-heading.ba-copied{background:#2e7d32}html.fa-bp .main-content .anchor-heading.ba-copied svg{opacity:1;color:#fff}" +
    // Owner, 2026-11-10: "make RHS grill icons 50% bigger on laptop". From
    // laptop width up, the 🔗, 📣 and 🔖 are half again as big (20px -> 30px
    // tiles, 1rem -> 1.5rem link icon) and the right gutter widens to fit,
    // keeping the same spacing to the text. Tablets and phones are unchanged.
    "@media (min-width:64rem){html.fa-bp .main-content-wrap{padding-right:3.25rem}" +
    "html.fa-bp .main-content .anchor-heading{right:-3rem;width:2.25rem;padding:0 .375rem}" +
    "html.fa-bp .main-content .anchor-heading svg{width:1.5rem;height:1.5rem}" +
    "html.fa-bp .main-content .block-actions{width:2.25rem;margin-right:-4rem}" +
    // A section box is placed by its right offset, not by the margin above, so it
    // must not pick up that -4rem margin too: with both, it sat 7rem past the
    // text and off the right edge of the window (smart-trust-demo, 11-11).
    "html.fa-bp .main-content .fa-sec-actions{right:-3rem;margin:0}" +
    "html.fa-bp .fa-page-main.main-content:has(>.fa-sec-actions){margin-right:3.25rem}" +
    "html.fa-bp .block-actions>.ba-trigger,html.fa-bp .block-actions>.ba-bookmark,html.fa-bp .block-actions>.ba-lean,html.fa-bp .block-actions>.ba-refs{width:30px;height:30px;font-size:20px}" +
    "html.fa-bp .block-actions>.ba-trigger .ba-n{top:-5px;right:-8px;font-size:12px;padding:0 4px}html.fa-bp .main-content .block-actions>.ba-lean,html.fa-bp .main-content .block-actions>.ba-refs{height:22px;line-height:22px;font-size:16px}}" +
    "html.fa-bp .main-content .fa-hot>.anchor-heading svg,html.fa-bp .main-content :hover>.anchor-heading svg,html.fa-bp .main-content .anchor-heading:focus svg" + ON +
    ".fa-block-panel a[data-fa-link][hidden]{display:none}" +
    ".fa-block-panel .bp-copy{font:inherit;font-size:.82rem;margin:.1rem .35rem .3rem 0;padding:.3rem .6rem;border:1px solid #8886;border-radius:6px;background:none;color:inherit;cursor:pointer}" +
    ".fa-block-panel .bp-copy.ba-copied,.fa-block-panel .bp-bookmark[aria-pressed=true]{border-color:#2e7d32;background:#2e7d32;color:#fff}" +
    ".fa-block-panel .bp-pane{margin-top:1rem}.fa-block-panel .bp-pane>h4{margin:0 0 .3rem;font-size:.9rem}" +
    ".fa-block-panel .bp-lean-node{margin:.5rem 0;padding:.5rem .6rem;border:1px solid #8885;border-radius:8px;font-size:.92em;overflow-wrap:anywhere}.fa-block-panel .bp-lean-node .lkg-sig{overflow-x:auto}" +
    ".fa-block-panel .bp-lean-decl{word-break:break-all}.fa-block-panel .bp-lean-link{display:block;margin:.5rem 0;padding:.55rem .7rem;border:1px solid #8885;border-radius:8px;text-decoration:none}.fa-block-panel .bp-lean-link:hover{border-color:var(--link,#0b5cad)}";
  const EXPLAIN = {
    suggest: ["\u270d Suggest a change", "Propose new wording in an editor. It is sent as a GitHub issue with your change, and the editors decide on it."],
    feedback: ["\ud83d\udce3 Give feedback", "Raise a question, concern or error without proposing text. Opens a GitHub issue that names this section."],
    edit: ["\u270e Edit the source", "For editors: change the text yourself on GitHub. The edit becomes a pull request, reviewed before it is published."],
  };
  const ORDER = ["suggest", "feedback", "edit"];
  // Owner, 2026-12-03 (qou#11022, variant D): ONE icon per block. It opens a
  // panel a third of the window wide, with a tray of every action on the
  // block across its top: each pane (improve, quality checks, Lean, and any a
  // layer adds) and the link and bookmark buttons. The tray, the ‹ › buttons
  // and the left and right arrow keys flip between panes; ⤢ widens the panel
  // to the whole window and ⤡ brings it back. The ∀ no longer opens its own
  // panel: it is the Lean pane, and the 🔖 and 🔗 are tray buttons.
  // Panes after "edit", in this order, when the block has them.
  const TAIL = ["refs", "languages", "qa", "lean"];
  let panel = null, home = null, moved = null, state = null, full = false;
  const titleOf = (box) => {
    if (box.dataset.sec) return box.dataset.sec;
    for (let n = box; n && n !== document.body; n = n.previousElementSibling || n.parentElement)
      if (/^H[1-6]$/.test(n.tagName)) return n.textContent.trim();
    return box.dataset.block || "";
  };
  const restore = () => {
    if (moved && home) home.parentNode.insertBefore(moved, home);
    if (home) home.remove();
    moved = home = null;
    if (badges && badgesHome) badgesHome.parentNode.insertBefore(badges, badgesHome);
    if (badgesHome) badgesHome.remove();
    badges = badgesHome = null;
  };
  // Owner, 2026-12-04: "missing feedback on RHS ... that would have trnaslation
  // QA info so dont need transation QA at top of every page", and "where is
  // complex integrated feedback panel... always at least one". On a wide
  // window the panel is DOCKED: it opens on the page's first block when the
  // page loads, without taking focus, and the page leaves room for it. The
  // page's translation badges (docs-ui.js) move into its Languages pane, so
  // the coverage, the translation QA verdict and the details are said once,
  // in the panel. ✕ undocks it for the rest of the visit; a narrow window
  // keeps the badges under the title and opens the panel only on demand.
  const DOCK_MIN = "(min-width: 72rem)";
  const DOCK_OFF = "fa-bp-undocked";
  const pageBadges = () => document.querySelector(".fa-translation-badges");
  let badges = null, badgesHome = null;
  const close = () => {
    if (!panel) return;
    if (document.documentElement.classList.contains("fa-bp-docked")) {
      document.documentElement.classList.remove("fa-bp-docked");
      try { sessionStorage.setItem(DOCK_OFF, "1"); } catch {}
    }
    restore();
    panel.classList.remove("open");
    document.querySelectorAll('.ba-ic[aria-expanded="true"]').forEach((b) => b.setAttribute("aria-expanded", "false"));
    if (state && state.from && state.from.isConnected) state.from.focus();
    state = null;
  };
  // The panes this block has, in tray order.
  const tabsOf = (box) => {
    const t = [];
    if (box.querySelector(":scope > a[data-fa-link]")) t.push("edit");
    for (const k of TAIL) if (panes[k] && panes[k].render && (!panes[k].has || panes[k].has(box))) t.push(k);
    for (const b of box.querySelectorAll(":scope > .ba-ic:not(.ba-link):not(.ba-bookmark):not(.ba-lean):not(.ba-refs)")) {
      const k = b.dataset.pane;
      if (k && k !== "edit" && panes[k] && panes[k].render && !t.includes(k)) t.push(k);
    }
    return t;
  };
  // The ✎ pane: the block's own links, moved in while it shows, so their
  // facts and handlers stay theirs.
  const renderEdit = (box, body) => {
    fill(box);
    ready(box);
    const kinds = (config() || {}).feedbackKinds || [];
    const kindOf = (id) => kinds.find((k) => "kind:" + k.name === id);
    for (const a of box.querySelectorAll(":scope > a[data-fa-link]")) {
      const k = kindOf(a.dataset.faLink);
      const e = k ? [k.heading, k.explain] : EXPLAIN[a.dataset.faLink];
      if (!e || a.dataset.bpDone) continue;
      a.dataset.bpDone = "1";
      a.replaceChildren(el("b", { textContent: e[0] }), el("small", { textContent: e[1] }));
    }
    const links = Array.from(box.querySelectorAll(":scope > a[data-fa-link]"));
    // The ✍ editor first, then each feedback kind in the folio's order, then
    // the generic 📣 (hidden when there are kinds), then ✎ edit for editors.
    const rank = (a) => { const i = kinds.findIndex((k) => "kind:" + k.name === a.dataset.faLink); return i >= 0 ? 1 + i / 100 : ORDER.indexOf(a.dataset.faLink); };
    links.sort((a, b) => rank(a) - rank(b)).forEach((a) => box.append(a));
    box.querySelectorAll(":scope > .ba-existing, :scope > .fa-sec-qa").forEach((s) => box.append(s));
    home = el("span", { hidden: true });
    box.parentNode.insertBefore(home, box);
    moved = box;
    body.append(box);
  };
  const open = (box, id, from, quiet) => {
    if (!panel) {
      panel = el("aside", { className: "fa-block-panel bp-d", tabIndex: -1 });
      panel.setAttribute("aria-label", "Block panel");
      document.body.append(panel);
    }
    restore();
    const label = box.dataset.block || "";
    const tabs = tabsOf(box);
    if (!tabs.length) return;
    if (!tabs.includes(id)) id = tabs[0];
    state = { box: box, id: id, from: from || box.querySelector(":scope > .ba-trigger"), tabs: tabs, show: null };
    document.querySelectorAll('.ba-ic[aria-expanded="true"]').forEach((b) => b.setAttribute("aria-expanded", "false"));
    const trigger = box.querySelector(":scope > .ba-trigger");
    if (trigger) trigger.setAttribute("aria-expanded", "true");
    panel.classList.toggle("bp-full", full);
    const exp = el("button", { className: "bp-ib bp-exp", type: "button" });
    const setExp = () => { exp.textContent = full ? "⤡" : "⤢"; exp.title = full ? "Back to a third of the window" : "Expand to the whole window"; exp.setAttribute("aria-label", exp.title); };
    setExp();
    exp.onclick = (e) => { e.stopPropagation(); full = !full; panel.classList.toggle("bp-full", full); setExp(); };
    const x = el("button", { className: "bp-ib", type: "button", textContent: "✕", title: "Close (Esc)" });
    x.setAttribute("aria-label", "Close");
    x.onclick = close;
    const head = el("div", { className: "bp-head" }, [
      el("div", { className: "bp-tt" }, [el("h3", { textContent: titleOf(box) || label }), el("div", { className: "bp-sub", textContent: label })]), exp, x]);
    const tray = el("div", { className: "bp-tray", role: "tablist" });
    tray.setAttribute("aria-label", "Actions on this block");
    for (const k of tabs) {
      const p = panes[k];
      const b = el("button", { className: "bp-tab", type: "button", title: p.title }, [el("span", { className: "bp-gi", textContent: p.icon || "•" }), el("span", { className: "bp-tl", textContent: p.short || p.title })]);
      b.dataset.pane = k;
      b.setAttribute("role", "tab");
      const dot = p.dot && p.dot(box);
      if (dot) b.append(el("span", { className: "bp-dot bp-s-" + dot }));
      b.onclick = (e) => { e.stopPropagation(); show(k); };
      tray.append(b);
    }
    // The actions that do something at once rather than show a pane.
    const lk = box.querySelector(":scope > .ba-link");
    if (lk) {
      const c = el("button", { className: "bp-tab bp-act bp-copy", type: "button", title: lk.title }, [el("span", { className: "bp-gi", textContent: "🔗" }), el("span", { className: "bp-tl", textContent: "Link" })]);
      c.dataset.anchor = lk.dataset.anchor;
      c.onclick = (e) => { e.stopPropagation(); copyLink(c); };
      tray.append(c);
    }
    if (box.hasAttribute("data-fa-pin")) {
      for (const k of ["data-fa-pin", "data-fa-pin-kind", "data-fa-pin-node-kind", "data-fa-pin-title", "data-fa-pin-href", "data-fa-pin-avatar", "data-fa-pin-source"]) {
        const v = box.getAttribute(k);
        if (v !== null) panel.setAttribute(k, v);
        else panel.removeAttribute(k);
      }
      const bm = el("button", { className: "bp-tab bp-act bp-bookmark", type: "button", title: "Bookmark on your folio" }, [el("span", { className: "bp-gi", textContent: "🔖" }), el("span", { className: "bp-tl", textContent: "Bookmark" })]);
      bm.setAttribute("data-fa-pin-control", "");
      bm.setAttribute("aria-pressed", "false");
      bm.setAttribute("aria-label", "Bookmark " + (titleOf(box) || label) + " to your folio glass");
      tray.append(bm);
    }
    const prev = el("button", { className: "bp-ib", type: "button", textContent: "‹", title: "Previous (←)" });
    const next = el("button", { className: "bp-ib", type: "button", textContent: "›", title: "Next (→)" });
    prev.setAttribute("aria-label", "Previous");
    next.setAttribute("aria-label", "Next");
    const where = el("span", { className: "bp-where" });
    // A pane that has a page of its own (the Lean viewer, the QA report, a
    // layer's dashboard) links to it, so the panel never strands its reader
    // (owner, 2026-12-03: "link back to their visualizer pages").
    const page = el("a", { className: "bp-page", target: "_blank", rel: "noopener", textContent: "Open full page ↗" });
    const nav = el("div", { className: "bp-nav" }, [prev, where, page, next]);
    const body = el("div", { className: "bp-body" });
    const show = (k) => {
      restore();
      state.id = k;
      const i = tabs.indexOf(k), p = panes[k];
      for (const b of tray.querySelectorAll(".bp-tab[data-pane]")) b.setAttribute("aria-selected", String(b.dataset.pane === k));
      const cur = tray.querySelector('.bp-tab[data-pane="' + k + '"]');
      if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: "nearest", inline: "nearest" });
      where.replaceChildren(el("b", { textContent: (p.icon ? p.icon + " " : "") + p.title }), document.createTextNode(tabs.length > 1 ? "  " + (i + 1) + " of " + tabs.length : ""));
      const u = typeof p.page === "function" ? p.page(label, box) : "";
      if (u) { page.href = u; page.hidden = false; } else { page.removeAttribute("href"); page.hidden = true; }
      prev.hidden = next.hidden = tabs.length < 2;
      body.replaceChildren();
      if (k === "edit") renderEdit(box, body);
      else p.render(label, body, box);
      if (window.faFolio && typeof window.faFolio.paint === "function") window.faFolio.paint(panel);
    };
    const step = (d) => show(tabs[(tabs.indexOf(state.id) + d + tabs.length) % tabs.length]);
    prev.onclick = (e) => { e.stopPropagation(); step(-1); };
    next.onclick = (e) => { e.stopPropagation(); step(1); };
    state.step = step;
    panel.replaceChildren(el("div", { className: "bp-top" }, [head, tray, nav]), body);
    show(id);
    panel.classList.add("open");
    if (!quiet) panel.focus({ preventScroll: true });
  };
  // The block in each other language the page declares (link rel=alternate
  // hreflang), at the same anchor. The page's own language is left out.
  const blockTranslations = (label) => {
    const here = (document.documentElement.getAttribute("lang") || "").toLowerCase();
    const names = typeof Intl === "object" && Intl.DisplayNames ? new Intl.DisplayNames([here || "en"], { type: "language" }) : null;
    const out = [], seen = new Set();
    for (const l of document.querySelectorAll('link[rel="alternate"][hreflang]')) {
      const lang = (l.getAttribute("hreflang") || "").toLowerCase();
      if (!lang || lang === "x-default" || lang === here || seen.has(lang) || !l.href) continue;
      seen.add(lang);
      let name = lang;
      try { name = (names && names.of(lang)) || lang; } catch {}
      out.push({ lang: lang, name: name, href: l.href.split("#")[0] + (label ? "#" + encodeURIComponent(label) : "") });
    }
    return out;
  };
  // The document's bibliography: the directory above the references/ entry
  // any citation on the page links to. A page that cites nothing has none.
  const bibliographyHref = () => {
    for (const a of document.querySelectorAll("span.cite a[href]")) {
      const h = a.href || "", i = h.lastIndexOf("/references/");
      if (i > 0) return h.slice(0, i + 1);
    }
    return "";
  };
  const icon = (box, id, count) => {
    if (box.querySelector('.ba-ic[data-pane="' + id + '"]')) return;
    const p = panes[id] || {};
    const b = el("button", { className: "ba-ic", type: "button", title: (p.title || id) + (count ? " (" + count + ")" : "") });
    b.dataset.pane = id;
    b.setAttribute("aria-expanded", "false");
    b.append(el("span", { textContent: p.icon || "\u2022" }));
    if (count) b.append(el("b", { className: "ba-n", textContent: String(count) }));
    // 🔗 first, ✎ last; every other pane's icon between them.
    if (id === "edit") box.append(b);
    else box.insertBefore(b, box.querySelector('.ba-ic[data-pane="edit"]') || null);
    retrigger(box);
  };
  // The one icon a block shows: 📣 when it has links, else the first pane's
  // own icon. The 📣 carries the count of the other panes (public comments).
  const retrigger = (box) => {
    const ics = Array.from(box.querySelectorAll(":scope > .ba-ic:not(.ba-link):not(.ba-bookmark):not(.ba-lean):not(.ba-refs)"));
    // Owner, 2026-12-04: "all RHS icons going into single icon w/ complex
    // panel ... should be condensed". The ∀ and 🔖 no longer show beside the
    // block; the one trigger opens a panel holding them. A block with a Lean
    // declaration and nothing else keeps its ∀ as that one trigger.
    if (!ics.length) {
      const lean = box.querySelector(":scope > .ba-lean");
      if (lean) lean.classList.add("ba-trigger");
      return;
    }
    const lone = box.querySelector(":scope > .ba-lean.ba-trigger");
    if (lone) lone.classList.remove("ba-trigger");
    const t = box.querySelector(':scope > .ba-ic[data-pane="edit"]') || ics[0];
    for (const b of ics) b.classList.toggle("ba-trigger", b === t);
    // The one icon shows ⋮ whatever pane it opens first (qou#11022).
    const g = t.querySelector(":scope > span:not(.ba-qa)");
    if (g && g.textContent !== "⋮") { g.textContent = "⋮"; t.title = "Actions on this block: feedback, quality checks, Lean, link, bookmark"; t.setAttribute("aria-label", t.title); }
    if (t.dataset.pane !== "edit") return;
    let n = 0;
    for (const b of ics) { const c = b !== t && b.querySelector(".ba-n"); if (c) n += Number(c.textContent) || 0; }
    let bn = t.querySelector(".ba-n");
    if (n) {
      if (!bn) { bn = el("b", { className: "ba-n" }); t.append(bn); }
      bn.textContent = String(n);
      t.title = panes.edit.title + " (" + n + " comment" + (n === 1 ? "" : "s") + ")";
      bn.title = n + " public comment" + (n === 1 ? "" : "s") + " on this block";
    } else if (bn) bn.remove();
  };
  // 🔗 Link (owner, 2026-11-02: "should be an anchor link (on right icon
  // for the content block that has feedback edit etc)", and the heading
  // anchors move there too). First in every group; it copies the block's or
  // heading's address and puts it in the address bar instead of opening a pane.
  const linkIcon = (box, id, what) => {
    if (!id || box.querySelector('.ba-ic[data-pane="link"]')) return;
    const b = el("button", { className: "ba-ic ba-link", type: "button", title: "Copy link to this " + what });
    b.dataset.pane = "link";
    b.dataset.anchor = id;
    b.setAttribute("aria-label", "Copy link to this " + what);
    b.append(el("span", { textContent: "\ud83d\udd17" }));
    box.insertBefore(b, box.firstChild);
  };
  // ∀ Lean: one per box whose build gave it a declaration, beside the 📣
  // and before the 🔖.
  const leanIcon = (box) => {
    const d = box.dataset.lean;
    if (!d || box.querySelector(":scope > .ba-lean")) return;
    const st = LEAN_STATUS[box.dataset.leanStatus];
    const t = "Lean: " + d + (st ? " (" + st[0].toLowerCase() + ")" : "");
    const b = el("button", { className: "ba-ic ba-lean", type: "button", title: t });
    b.dataset.pane = "lean";
    if (box.dataset.leanStatus) b.dataset.status = box.dataset.leanStatus;
    b.setAttribute("aria-expanded", "false");
    b.setAttribute("aria-label", t);
    b.append(el("span", { textContent: "\u2200" }));
    box.insertBefore(b, box.querySelector(":scope > .ba-bookmark"));
    retrigger(box);
  };
  // 📖 References badge (owner, 2026-12-15: "biblio does not look like a
  // book"): under the ⋮ for a block that cites a source, drawn as a book
  // outline in the text colour so it reads at gutter size in either scheme.
  // It opens the References pane, as the tab of that name does.
  const BOOK_SVG = '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M8 3.6C6.6 2.6 4.6 2.3 2 2.5v10c2.6-.2 4.6.1 6 1.1 1.4-1 3.4-1.3 6-1.1v-10c-2.6-.2-4.6.1-6 1.1zM8 3.6v10" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>';
  const refsIcon = (box) => {
    if (box.querySelector(":scope > .ba-refs")) return;
    const n = refsOf(box).length;
    if (!n) return;
    const t = n === 1 ? "References: the source this block cites" : "References: the " + n + " sources this block cites";
    const b = el("button", { className: "ba-ic ba-refs", type: "button", title: t });
    b.dataset.pane = "refs";
    b.setAttribute("aria-expanded", "false");
    b.setAttribute("aria-label", t);
    const g = el("span", {});
    g.innerHTML = BOOK_SVG;
    b.append(g);
    box.insertBefore(b, box.querySelector(":scope > .ba-bookmark"));
  };
  const copyLink = (b) => {
    const url = location.href.replace(/#.*$/, "") + "#" + encodeURIComponent(b.dataset.anchor).replace(/%3A/g, ":").replace(/%2F/g, "/");
    try { history.replaceState(null, "", url); } catch { /* the copy still works */ }
    const done = (t) => { b.title = t; b.classList.add("ba-copied"); setTimeout(() => { b.classList.remove("ba-copied"); b.title = "Copy link"; }, 2000); };
    try { navigator.clipboard.writeText(url).then(() => done("Link copied"), () => done(url)); } catch { done(url); }
  };
  // 🔖 Bookmark (cat-harness#982): every anchored block carries a bookmark
  // control in the right gutter and in the block panel header, wired to the
  // folio glass via data-fa-pin / data-fa-pin-control.
  const pageCover = () => {
    if (!document || typeof document.querySelector !== "function") return "";
    const img = document.querySelector(".main-content .page-cover img[src], .main-content .page-title-row img.page-cover[src], .main-content .fa-doc > p:first-child > img[src]");
    return img ? img.getAttribute("src") || "" : "";
  };
  const pageSource = () => {
    if (!document || typeof document.querySelector !== "function") return "";
    const m = document.querySelector('meta[name="fa-instance"], [data-fa-instance]');
    if (!m) return "";
    return m.getAttribute("content") || m.getAttribute("data-fa-instance") || "";
  };
  const bookmarkIcon = (box, label) => {
    if (!label || box.querySelector(":scope > .ba-bookmark")) return;
    const base = location.pathname || "/"; // a page is addressed by its path, never a query string (#1881)
    const href = base + "#" + encodeURIComponent(label).replace(/%3A/g, ":").replace(/%2F/g, "/");
    const title = titleOf(box) || label;
    if (!box.hasAttribute("data-fa-pin")) {
      box.setAttribute("data-fa-pin", href);
      box.setAttribute("data-fa-pin-kind", "bookmark");
      box.setAttribute("data-fa-pin-title", title);
      box.setAttribute("data-fa-pin-href", href);
      const cov = pageCover();
      if (cov) box.setAttribute("data-fa-pin-avatar", cov);
      const src = pageSource();
      if (src) box.setAttribute("data-fa-pin-source", src);
    }
    const b = el("button", { className: "ba-ic ba-bookmark", type: "button", title: "Bookmark on your folio" });
    b.setAttribute("data-fa-pin-control", "");
    b.setAttribute("aria-pressed", "false");
    b.setAttribute("aria-label", "Bookmark " + title + " to your folio glass");
    b.append(el("span", { textContent: "\ud83d\udd16" }));
    box.append(b);
    if (window.faFolio && typeof window.faFolio.paint === "function") window.faFolio.paint(box);
  };
  // Owner, 2026-11-06: a page with no content blocks (the landing page, any
  // plain Jekyll page) still gets 📣 feedback and [+] bookmark-to-folio per
  // section, in the right gutter. One box per anchored heading, placed after
  // it; none on a page whose build drew block boxes (.fa-doc or any
  // .block-actions), so a block page never shows both. The 📣 names the page
  // and section, not a source file, which a plain page does not declare. Its
  // repository is the configured one (<meta name="fa-repo">), else a GitHub
  // Pages project site's own (<owner>.github.io/<repo>/); with neither there
  // is no 📣, only the 🔖.
  const siteRepo = () => {
    const c = config();
    if (c && c.repo) return c.repo;
    // Only GitHub's own name characters pass: the result is spliced into a
    // github.com URL, and the page address is not ours to trust.
    const h = /^([A-Za-z0-9-]+)\\.github\\.io$/.exec(location.hostname || "");
    const seg = /^\\/([A-Za-z0-9._-]+)\\//.exec(location.pathname || "");
    return h && seg && seg[1] !== "." && seg[1] !== ".." ? h[1] + "/" + seg[1] : "";
  };
  // An IG page (the FHIR layer's thin layout) says where each heading's text
  // is in its markdown source: <script id="ig-source-lines">, the IG's own
  // repository and, per heading, its line and, for an included file, that
  // file. Its sections take the same right-gutter box as any plain page's
  // (owner, 2026-11-08: "edit feedback on IGs like rest of documents should
  // be on right grill not touching section title ... consolidate
  // infrastructure"), with the ✎ to the section's own source line beside the
  // 📣, both in the panel. Its headings carry no theme anchor, so each is
  // matched by its id instead, and its 📣 goes to the IG's repository, not
  // the site's.
  const igLines = () => {
    const d = document.getElementById("ig-source-lines");
    if (!d) return null;
    try { const m = JSON.parse(d.textContent); return m && m.blob ? m : null; } catch { return null; }
  };
  // A docs page says the same of ITSELF in <script id="fa-page-source">,
  // written by head_custom.html from compose-docs' _data/page_sources.json
  // (owner, 2026-11-13). Only the headings its own Markdown writes are listed,
  // so a section an include draws keeps its 📣 alone: "own-text sections only".
  const pageLines = () => {
    const d = document.getElementById("fa-page-source");
    if (!d) return null;
    try { const m = JSON.parse(d.textContent); return m && m.blob ? m : null; } catch { return null; }
  };
  const norm = (s) => String(s).toLowerCase().replace(/&[a-z]+;/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
  const sectionBoxes = () => {
    const main = document.querySelector(".main-content");
    if (!main || main.querySelector(".fa-doc, .block-actions")) return;
    const ig = igLines();
    const own = ig ? null : pageLines();
    const ghRepo = ig ? (/^https:\\/\\/github\\.com\\/([^/]+\\/[^/]+)/.exec(ig.blob) || [])[1] || "" : "";
    const site = ig ? (ig.repo || ghRepo) : siteRepo();
    const used = {};
    let made = false;
    for (const h of main.querySelectorAll("h1[id], h2[id], h3[id], h4[id], h5[id], h6[id]")) {
      if (h.closest(".fa-block-panel, nav")) continue;
      if (ig ? !/^H[1-6]$/.test(h.tagName) : (!h.querySelector(":scope > .anchor-heading") || /^H[56]$/.test(h.tagName))) continue;
      const sec = h.textContent.trim();
      const box = el("span", { className: "block-actions fa-sec-actions" });
      box.dataset.block = h.id;
      box.dataset.sec = sec;
      let src = "", from = null;
      // A generated docs page writes each section's own ✎ Edit and its QA /
      // TR badges in a paragraph under the heading (cat-harness-tools
      // gen-docs-pages). Owner, 2026-11-08: "Suggest is now redundant with
      // right grill icons. QA and TR should be in right grill." So that
      // paragraph moves into the box: its ✎ (and the ✍ beside it) become the
      // panel's links, its badges the box's chips, and the empty line goes.
      const nx = h.nextElementSibling;
      if (!ig && nx && nx.tagName === "P" && nx.children.length && Array.from(nx.children).every((c) => c.matches("a.fa-node-edit, a.ba-suggest, .fa-qa-badges"))
        && nx.textContent.replace(/\\s/g, "") === Array.from(nx.children, (c) => c.textContent).join("").replace(/\\s/g, "")) {
        from = nx.querySelector("a.fa-node-edit[data-fa-link]");
        if (from) {
          for (const a of nx.querySelectorAll("a.fa-node-edit, a.ba-suggest")) box.append(a);
          if (from.dataset.src) {
            const r = from.dataset.repo || siteRepo();
            src = r ? "https://github.com/" + r + "/blob/" + (from.dataset.branch || config().branch || "main") + "/" + from.dataset.src : "";
          }
        }
        const qa = nx.querySelector(".fa-qa-badges");
        if (qa) box.append(el("p", { className: "fa-sec-qa" }, [qa]));
        nx.remove();
      }
      const lm = ig || (from ? null : own);
      if (lm) {
        const k = norm(sec);
        const lines = Array.isArray(lm.lines) ? lm.lines : [];
        for (let i = 0; i < lines.length; i++) if (!used[i] && norm(lines[i].t) === k) {
          used[i] = 1;
          src = (lines[i].b || lm.blob) + "#L" + lines[i].l;
          break;
        }
        if (src) {
          const e = el("a", { className: "ba-edit", href: src, textContent: "\\u270e edit", title: "Edit this section's source on GitHub" });
          e.dataset.faLink = "edit";
          box.append(e);
          if (!ig) addSuggest(box);
        }
      }
      const repo = (from && from.dataset.repo) || site;
      if (repo) {
        const here = location.href.split("#")[0] + "#" + encodeURIComponent(h.id);
        const q = new URLSearchParams();
        if (ig) {
          const pt = document.title.split(/ [|\\u2014] /)[0].trim();
          q.set("title", "Feedback on \\u201c" + sec + "\\u201d" + (pt && norm(pt) !== norm(sec) ? " (page: " + pt + ")" : ""));
          q.set("body", ["**Page:** " + here, "**Section:** " + sec + " (#" + h.id + ")", "**Source:** " + (src || ig.blob), "", "**Feedback:**", "", ""].join("\\n"));
        } else {
          q.set("title", "Feedback: " + (document.title ? document.title + " \\u2014 " : "") + sec);
          q.set("body", ["**Section:** " + sec, "**On the site:** " + here].concat(src ? ["**Source:** " + src] : []).concat([
            "", "**Type:** general | technical | editorial", "", "**Comment:**", "", ""]).join("\\n"));
        }
        const a = el("a", { className: "ba-feedback", href: "https://github.com/" + repo + "/issues/new?" + q, textContent: "\\ud83d\\udce3 feedback", title: "Give feedback on this section (opens a GitHub issue)" });
        a.dataset.faLink = "feedback";
        box.append(a);
      }
      h.classList.add("fa-sec-h");
      h.after(box);
      made = true;
    }
    // A block page brings the panel's styles with its blocks; a plain page
    // brings none, so the panel would render unstyled at the page's foot.
    if (made && !document.getElementById("fa-bp-panel-css"))
      // Before this runtime's own rules, which refine these and must win.
      (document.head || document.documentElement).insertBefore(el("style", { id: "fa-bp-panel-css", textContent: ${JSON.stringify(BLOCK_PANEL_CSS)} }), document.getElementById("fa-bp-link-css"));
  };
  const icons = (root) => {
    const r = root || document;
    if (!r || typeof r.querySelectorAll !== "function") return;
    for (const box of r.querySelectorAll(".block-actions")) {
      if (box.querySelector("a[data-fa-link]")) icon(box, "edit");
      if (box.closest(".fa-block-panel")) continue;
      const label = box.dataset.block || "";
      if (label && document.getElementById(label)) {
        linkIcon(box, label, "block");
        // Marks the block's place, which stays when the panel borrows the box.
        (box.parentElement && box.parentElement.tagName === "P" ? box.parentElement : box).classList.add("ba-has");
        // The block's own anchor link, if the build drew one, now lives in the group.
        for (const a of document.querySelectorAll("a.block-anchor")) if (a.getAttribute("href") === "#" + label) a.classList.add("ba-moved");
      }
      if (label) bookmarkIcon(box, label);
      leanIcon(box);
      refsIcon(box);
      // A block with no links and no layer pane still gets its one icon when
      // it has a Lean declaration or quality checks to show.
      if (!box.querySelector(":scope > .ba-trigger") && (box.dataset.lean || (label && qaBase()))) icon(box, "menu");
    }
    qaDots(r);
  };
  // The heading whose section the pointer is in: walk up to the document's
  // top level, then back to the nearest heading before it.
  let hot = null;
  document.addEventListener("mouseover", (e) => {
    let n = e.target && e.target.closest ? e.target.closest(".main-content *") : null;
    let h = null;
    if (n && !n.closest(".fa-block-panel, nav, .side-bar")) {
      while (n.parentElement && !n.parentElement.matches(".fa-doc, .main-content, main")) n = n.parentElement;
      for (let x = n; x && !h; x = x.previousElementSibling) if (/^H[1-6]$/.test(x.tagName) && (x.classList.contains("fa-sec-h") || x.querySelector(":scope > .anchor-heading"))) h = x;
    }
    if (h === hot) return;
    if (hot) hot.classList.remove("fa-hot");
    hot = h;
    if (hot) hot.classList.add("fa-hot");
  });
  // ── A TITLE IS ITS OWN ANCHOR ───────────────────────────────────────────
  // Owner, 2026-11-29: a title like "Conjecture Topological mass formula
  // (Archimedean)", clicked, scrolls its block to just below the top of the
  // window, clear of the DRAFT band and the top bar, and the address bar
  // takes the anchored link; "general rule", so for every content block and
  // node kind, and for section headings too.
  //
  // A block is \`<p><a id="X"></a><a class="fa-block-kind">Kind</a>
  // <strong>Title.</strong> …\`: its title is the first <strong> of a
  // paragraph that opens with an empty \`a[id]\`. The kind keeps its own link
  // (every block of that kind). A heading is any h2–h6 with an id.
  const TITLE_CSS = "html.fa-bp .main-content :is(h2,h3,h4,h5,h6)[id],html.fa-bp .main-content p>a[id]:first-child~strong:first-of-type{cursor:pointer}";
  const titleTarget = (t) => {
    if (!t || !t.closest || t.closest("a, button, input, textarea, select, .fa-block-panel, nav, .side-bar")) return null;
    const h = t.closest(".main-content :is(h2,h3,h4,h5,h6)[id]");
    if (h) return { id: h.id, el: h };
    const st = t.closest(".main-content p > strong");
    if (!st) return null;
    const p = st.parentElement, a = p.firstElementChild;
    if (!a || a.tagName !== "A" || !a.id || a.textContent.trim() || p.querySelector(":scope > strong") !== st) return null;
    return { id: a.id, el: p };
  };
  // The bars fixed or stuck to the top of the window, stacked: the DRAFT
  // band at 0, the site bar under it, and so on down while each starts where
  // the last ends. A band is wide and is not a full-height layer.
  const topChrome = () => {
    const bars = [];
    for (const e of document.body ? document.body.querySelectorAll("*") : []) {
      const pos = getComputedStyle(e).position;
      if (pos !== "fixed" && pos !== "sticky") continue;
      if (e.closest(".main-content")) continue;
      const r = e.getBoundingClientRect();
      if (r.bottom <= 0 || r.height > window.innerHeight * 0.4 || r.width < window.innerWidth * 0.5) continue;
      bars.push(r);
    }
    bars.sort((a, b) => a.top - b.top);
    let bottom = 0;
    for (const r of bars) if (r.top <= bottom + 1) bottom = Math.max(bottom, r.bottom);
    return bottom;
  };
  document.addEventListener("click", (e) => {
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    if (window.getSelection && String(window.getSelection()).length) return; // selecting text, not navigating
    const hit = titleTarget(e.target);
    if (!hit) return;
    const url = location.href.replace(/#.*$/, "") + "#" + encodeURIComponent(hit.id).replace(/%3A/g, ":").replace(/%2F/g, "/");
    try { history.pushState(null, "", url); } catch { /* the scroll still happens */ }
    const top = window.scrollY + hit.el.getBoundingClientRect().top - topChrome() - 8;
    // Instant: a smooth scroll down a long document stops short while lazy
    // content above it still settles (page-layout.js, dth-hrh).
    window.scrollTo({ top: Math.max(0, top), behavior: "instant" });
  });
  // Named on first approach, so a lazily filled page's 🔗 is named too.
  document.addEventListener("pointerover", (e) => {
    const a = e.target.closest && e.target.closest(".main-content a.anchor-heading");
    if (a && !a.title) a.title = "Copy link to this section";
  });
  // A heading's 🔗 still jumps to its section, and now also puts the full
  // address on the clipboard. Its title says which happened.
  document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest(".main-content a.anchor-heading[href^='#']");
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const url = location.href.replace(/#.*$/, "") + a.getAttribute("href");
    const done = (t) => {
      a.title = t;
      a.classList.add("ba-copied");
      setTimeout(() => { a.classList.remove("ba-copied"); a.title = "Copy link to this section"; }, 2000);
    };
    try { navigator.clipboard.writeText(url).then(() => done("Link copied"), () => done(url)); } catch { done(url); }
  });
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest(".ba-ic");
    if (b && b.hasAttribute("data-fa-pin-control")) return;
    if (b && b.dataset.pane === "link") { e.preventDefault(); e.stopPropagation(); copyLink(b); return; }
    if (b && !(panel && panel.contains(b))) {
      e.preventDefault();
      const box = b.closest(".block-actions");
      if (state && state.box === box) close();
      else if (box) open(box, b.dataset.pane, b);
      return;
    }
    if (panel && panel.classList.contains("open") && !panel.contains(e.target) && !e.target.closest(".fa-suggest, dialog")) close();
  });
  // A QA chip in the gutter opens its section's panel; docs-ui opens a
  // badge's own detail only once it is in the panel, with room for it.
  document.addEventListener("click", (e) => {
    const q = e.target.closest && e.target.closest(".fa-sec-qa");
    if (!q || (panel && panel.contains(q))) return;
    const box = q.closest(".block-actions");
    if (!box) return;
    e.preventDefault();
    e.stopPropagation();
    open(box, "edit", box.querySelector(":scope > .ba-trigger"));
  }, true);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && panel && panel.classList.contains("open") && !document.querySelector("dialog[open]")) close(); });
  // ← and → flip between the panel's panes, unless focus is in a field.
  document.addEventListener("keydown", (e) => {
    if ((e.key !== "ArrowLeft" && e.key !== "ArrowRight") || e.altKey || e.ctrlKey || e.metaKey || !panel || !panel.classList.contains("open") || !state || !state.step) return;
    const t = e.target;
    if (document.querySelector("dialog[open]") || (t && t.closest && t.closest("input, textarea, select, [contenteditable], dialog, details > summary:focus"))) return;
    e.preventDefault();
    state.step(e.key === "ArrowLeft" ? -1 : 1);
  });
  // ── THE PAGE'S OWN ⋮, AT ITS TITLE ────────────────────────────────────
  // Owner, 2026-12-15: "triple dots to hard to see. also not on the top of
  // the paper. I also don't want this translation detail in paper title area
  // b/c should be under [...]". Every ⋮ is drawn at full strength in the text
  // colour, heavier and larger; the document's title gets a ⋮ of its own,
  // which opens the panel on the page's languages and translation QA; and
  // once that ⋮ is there the page's translation badges are no longer drawn
  // under the title: the Languages pane is where they are read (it moves them
  // in, \`panes.languages\`).
  const PAGE_MENU_CSS =
    "html.fa-bp .block-actions>.ba-trigger{opacity:1;font-weight:900;font-size:17px;color:var(--body-heading-color,currentColor)}" +
    "html.fa-bp .fa-title-menu{float:right;margin:.1em 0 0 .5rem;width:32px;height:32px;padding:0;border:0;border-radius:5px;background:none;color:inherit;font:900 22px/1 system-ui,sans-serif;cursor:pointer}" +
    "html.fa-bp .fa-title-menu:hover{background:color-mix(in srgb,var(--link,#0b5cad) 18%,transparent)}" +
    "html.fa-bp .fa-title-menu:focus-visible{outline:2px solid var(--link,#0b5cad);outline-offset:1px}" +
    "html.fa-bp.fa-bp-title-menu .fa-translation-badges:not(.bp-body .fa-translation-badges){display:none}";
  const firstBox = () => Array.from(document.querySelectorAll(".block-actions[data-block]")).find((b) => !b.closest(".fa-block-panel, nav, .side-bar") && tabsOf(b).length);
  const titleMenu = () => {
    const h = document.querySelector(".main-content h1, .fa-doc h1, main h1");
    if (!h || h.querySelector(".fa-title-menu") || h.closest(".fa-block-panel, nav, .side-bar") || !firstBox()) return;
    const name = (h.textContent || "").replace(/\\s+/g, " ").trim();
    const b = el("button", { className: "fa-title-menu", type: "button", textContent: "⋮", title: "This page: its languages and translation QA" });
    b.setAttribute("aria-label", "Actions on this page: languages and translation QA");
    b.setAttribute("aria-haspopup", "dialog");
    b.onclick = (e) => {
      e.stopPropagation();
      const box = firstBox();
      if (!box) return;
      open(box, tabsOf(box).includes("languages") ? "languages" : "edit", b);
      if (!panel) return;
      // The panel speaks for the page here, not for the block it borrowed.
      const t = panel.querySelector(".bp-head h3"), sub = panel.querySelector(".bp-head .bp-sub");
      if (t && name) t.textContent = name;
      if (sub) sub.textContent = "This page";
    };
    h.prepend(b);
    document.documentElement.classList.add("fa-bp-title-menu");
  };
  if (typeof document.documentElement === "object" && document.documentElement && document.documentElement.classList) {
    document.documentElement.classList.add("fa-bp");
    if (!document.getElementById("fa-bp-link-css")) {
      const st = el("style", { id: "fa-bp-link-css", textContent: LINK_CSS + TITLE_CSS + PAGE_MENU_CSS });
      (document.head || document.documentElement).append(st);
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => { sectionBoxes(); icons(); titleMenu(); });
    else { sectionBoxes(); icons(); titleMenu(); }
    // A lazy page fills its blocks after load, so a page with none yet looks again.
    let dockTries = 0;
    const dock = () => {
      if (panel && panel.classList.contains("open")) return;
      try { if (sessionStorage.getItem(DOCK_OFF)) return; } catch {}
      if (!window.matchMedia || !window.matchMedia(DOCK_MIN).matches) return;
      const box = Array.from(document.querySelectorAll(".block-actions[data-block]")).find((b) => !b.closest(".fa-block-panel, nav, .side-bar") && tabsOf(b).length);
      if (!box) { if (++dockTries < 4) setTimeout(dock, 1500); return; }
      document.documentElement.classList.add("fa-bp-docked");
      open(box, tabsOf(box).includes("languages") && pageBadges() ? "languages" : "edit", null, true);
    };
    // After the badges (docs-ui.js) and the boxes are drawn.
    if (document.readyState === "complete") setTimeout(dock, 0);
    else window.addEventListener("load", () => setTimeout(dock, 0));
  }
  window.faBlockPanel = {
    pane: (id, p) => { panes[id] = p; },
    icon: icon,
    icons: icons,
    open: (label, id) => { const box = document.querySelector('.block-actions[data-block="' + CSS.escape(label) + '"]'); if (box) open(box, id || "edit"); },
    close: close,
  };
  window.faEditLinks = { urls: faBlockUrls, fill: fill, configure: configure };
  // Both the link reached and the host it sits in: a pointer that lands
  // straight on a compact host's link (no gap crossed) or keyboard focus on it
  // matches the bare link first, which carries no facts of its own.
  for (const ev of ["pointerover", "focusin", "touchstart"])
    document.addEventListener(ev, (e) => {
      if (!e.target.closest) return;
      const a = e.target.closest("a[data-fa-link]"), h = e.target.closest("[data-src]");
      if (a) ready(a);
      if (h && h !== a) ready(h);
      if (a && a.dataset.faLink === "suggest") editorBundle().catch(() => {});
    }, { passive: true });
})();`;

/** The published asset, `cat-harness/site-chrome/assets/js/edit-links.js`: the runtime, as a file. A test holds them equal. */
export function editLinksAsset(): string {
  return `/*
 * edit-links.js: the "edit on GitHub" and "feedback" links of every page,
 * built in the browser from one recipe. GENERATED from
 * cat-harness/src/core/edit-links.ts (EDIT_LINKS_RUNTIME); do not edit here.
 * cat-harness/src/core/tests/edit-links.test.ts fails if the two differ.
 */
${EDIT_LINKS_RUNTIME}
`;
}

/** One block's links in the compact form: facts as data, hrefs filled by the runtime. */
export function compactActionsHtml(b: BlockContext): string {
  return (
    `<span class="block-actions" data-block="${esc(b.label)}" data-src="${esc(b.source)}"${b.section ? ` data-sec="${esc(b.section)}"` : ""}${b.repo ? ` data-repo="${esc(b.repo)}"` : ""}${leanDataAttrs(b.lean)}>` +
    // tabindex: an <a> without href takes no keyboard focus, and focus is
    // one of the events that fills it.
    `<a class="ba-edit" data-fa-link="edit" tabindex="0" title="Edit this block's source on GitHub">✎ edit</a>` +
    `<a class="ba-feedback" data-fa-link="feedback" tabindex="0" title="Give feedback on this block (opens a GitHub issue)">📣 feedback</a>` +
    `</span>`
  );
}

/**
 * One link, for a generator that shows a single "✎ Edit" (or source, or
 * feedback) beside an item. Edit and source keep a plain href as the
 * no-JavaScript fallback; the runtime replaces it from the shared recipe.
 */
export function editLinkHtml(
  cfg: BlockActionsConfig,
  o: { source: string; kind?: "edit" | "source" | "feedback"; text?: string; label?: string; line?: number; repo?: string; className?: string },
): string {
  const kind = o.kind ?? "edit";
  const fallback = kind === "edit" ? editUrl(cfg, o.source, o.repo) : kind === "source" ? sourceUrl(cfg, o.source, o.line, o.repo) : undefined;
  const text = o.text ?? (kind === "edit" ? "✎ Edit" : kind === "source" ? "Source" : "📣 Feedback");
  return (
    `<a class="${o.className ?? "fa-edit-link"}" data-fa-link="${kind}" data-src="${esc(o.source)}"` +
    `${o.label ? ` data-block="${esc(o.label)}"` : ""}${o.line ? ` data-line="${o.line}"` : ""}${o.repo ? ` data-repo="${esc(o.repo)}"` : ""}` +
    `${fallback ? ` href="${esc(fallback)}"` : ` tabindex="0"`}>${esc(text)}</a>`
  );
}

/** The runtime and its configuration, inline, for a page outside the docs site. */
export function compactActionsScript(cfg: BlockActionsConfig, page?: string): string {
  const c = JSON.stringify({ ...cfg, ...(page ? { page } : {}) }).replace(/</g, "\\u003c");
  return `<script type="application/json" id="fa-edit-cfg">${c}</script>
<script>
${EDIT_LINKS_RUNTIME}
</script>`;
}

export const BLOCK_ACTIONS_CSS = `
.block-actions { float:right; font-size:.75rem; margin-left:.6rem; opacity:.55; white-space:nowrap; }
.block-actions:hover, .block-actions:focus-within { opacity:1; }
.block-actions a { text-decoration:none; margin-left:.5rem; }
.block-actions .ba-existing { margin-left:.5rem; }
${BLOCK_PANEL_CSS}`;

/**
 * Insert each block's links right after its anchor (`<a id="<label>"></a>`,
 * which the document build emits before every labelled block). A label with
 * no anchor on the page is skipped; the count of inserted blocks is returned
 * so a build can report it.
 */
export function injectBlockActions(
  html: string,
  blocks: Iterable<BlockContext>,
  cfg: BlockActionsConfig,
  opts: { compact?: boolean } = {},
): { html: string; inserted: number } {
  if (!cfg.repo) return { html, inserted: 0 };
  let out = html;
  let inserted = 0;
  let page: string | undefined;
  for (const b of blocks) {
    const anchor = new RegExp(`(<a id="${b.label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"\\s*>\\s*</a>)`);
    if (!anchor.test(out)) continue;
    out = out.replace(anchor, `$1${opts.compact ? compactActionsHtml(b) : blockActionsHtml(cfg, b)}`);
    if (page === undefined) page = b.page;
    inserted++;
  }
  if (inserted) out = out.replace("</head>", `<style>${BLOCK_ACTIONS_CSS}</style></head>`);
  if (inserted && opts.compact) out = out.replace("</body>", `${compactActionsScript(cfg, page)}</body>`);
  return { html: out, inserted };
}

/** `bun run cat-harness-tools/src/core/edit-links.ts --write-asset` regenerates the published runtime. */
if (import.meta.main && process.argv.includes("--write-asset")) {
  const { writeFileSync } = await import("node:fs");
  const { readDeclaration, siteFileFor } = await import("../../schemas/kg/cat-harness.js");
  const harness = join(HARNESS_ROOT);
  const own = readDeclaration(harness);
  if (!own) throw new Error(`${harness} declares no instance: nowhere to publish the runtime`);
  const out = join(harness, siteFileFor(harness, "assets/js/edit-links.js"));
  writeFileSync(out, editLinksAsset());
  console.error(`✓ wrote ${out}`);
}

/**
 * The single-link form as Markdown, for a generator that writes kramdown:
 * `[text](plain href){: .class data-fa-link=… data-src=… }`. The plain href is
 * the no-JS fallback; edit-links.js replaces it from the shared recipe.
 */
export function markdownEditLink(
  cfg: BlockActionsConfig,
  o: { source: string; kind?: "edit" | "source"; text?: string; className?: string; title?: string; line?: number; repo?: string },
): string {
  const kind = o.kind ?? "edit";
  const href = kind === "edit" ? editUrl(cfg, o.source, o.repo) : sourceUrl(cfg, o.source, o.line, o.repo);
  const text = o.text ?? (kind === "edit" ? "✎ Edit" : "Source");
  if (!href) return text;
  const repo = o.repo ?? cfg.repo;
  const attrs = [
    o.className ? `.${o.className}` : "",
    o.title ? `title="${o.title.replace(/"/g, "&quot;")}"` : "",
    `data-fa-link="${kind}"`,
    `data-src="${esc(o.source)}"`,
    repo ? `data-repo="${esc(repo)}"` : "",
    o.line ? `data-line="${o.line}"` : "",
  ].filter(Boolean);
  return `[${text}](${href}){: ${attrs.join(" ")} }`;
}

/**
 * `owner/repo` for this checkout's GitHub origin, else the given fallback: what a generator's links name.
 * The fallback is empty by default: a checkout with no GitHub origin links nowhere rather than into a
 * repository named here (owner, 2026-11-19: nothing hard-wired to an owner/repo).
 */
export function repoOf(repoWebUrl: string | undefined, fallback = ""): string {
  return repoWebUrl?.match(/github\.com\/([^/]+\/[^/]+?)(?:\.git)?\/?$/)?.[1] ?? fallback;
}
