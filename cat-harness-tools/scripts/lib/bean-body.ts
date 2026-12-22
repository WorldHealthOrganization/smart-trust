/**
 * A bean's BODY as HTML: the Markdown renderer, the reference linker and the
 * progress-log split, shared by the generator and the browser.
 *
 * `beans-board.ts` renders a bean page's body at build time when it is told
 * to; otherwise the page is a thin shell and `bean-page-client.ts` fetches the
 * bean's file from the forge and renders it with THIS module, so the two
 * cannot draw the same body differently. It imports nothing from Node, so it
 * bundles for the browser.
 *
 * @module scripts/lib/bean-body
 */
import { remark } from "remark";
import remarkGfm from "remark-gfm";
import remarkHtml from "remark-html";

/** How many rows (relations, log entries) show before "Show all". */
export const PREVIEW_LIMIT = 4;

const LOG_PARA_RE = /^(?:\*\*(?:Progress|Handover|Status)\s+update\b|(?:Progress|Handover|Status)\s+update\s*\(|-\s+\*\*\d{4}-\d{2}-\d{2}T)/i;

/**
 * Separate trailing append-only progress/handover paragraphs from the authored
 * specification body so a long epic's prose stays scannable while every log
 * entry remains accessible right below it.
 */
export function splitTrailingLogs(raw: string): { mainMd: string; logsMd: string[] } {
  const trimmed = raw.trim();
  if (!trimmed) return { mainMd: "", logsMd: [] };
  const blocks = trimmed.split(/\n{2,}/);
  let cut = blocks.length;
  while (cut > 0) {
    const cand = blocks[cut - 1]!.trim();
    if (!cand || cand.startsWith("#") || cand.startsWith("```") || !LOG_PARA_RE.test(cand)) break;
    cut--;
  }
  return {
    mainMd: blocks.slice(0, cut).join("\n\n"),
    logsMd: blocks.slice(cut),
  };
}

/**
 * What a bean body may link to, so a reference written as plain text or code
 * (`qou-ijm3`, `PR #10843`, `bef0fa0fc2de`, `QOU/Foo/Bar.lean`) is a link on
 * the rendered page. Owner, 2026-12-04: *"links to bean should be clickable"*.
 */
export interface BodyLinkContext {
  /** The page of a bean in this store, relative to the page being drawn, or undefined. */
  bean: (id: string) => string | undefined;
  /** The forge address of the repository the beans are about (`https://github.com/<o>/<r>`). */
  repoWeb?: string;
  /** A repository path (exact, or a unique suffix) resolved to its forge address, or undefined. */
  file?: (path: string) => string | undefined;
}

/** A bean id's shape. Only ids the store holds are linked, so a citation key never is. */
const BEAN_ID_RE = /\b[a-z][a-z0-9]*-[a-z0-9]{3,8}\b/g;
/**
 * A pull-request or issue reference: `PR #12`, `PR 1234`, `issue #12`, `#12`, `o/r#12`.
 * Two digits at least for a bare `#n`, so a heading-like `#1` is left alone.
 */
const FORGE_REF_RE =
  /\b([A-Za-z0-9-]+\/[A-Za-z0-9._-]+)#(\d+)\b|\b(PRs?|[Pp]ull request|[Ii]ssues?|[Cc]loses|[Ff]ixes|[Rr]esolves)\s+#?(\d{2,})\b|(?<![\w/&#])#(\d{2,})\b/g;
const SHA_RE = /^[0-9a-f]{7,40}$/;
const PATH_RE = /^\.?\/?([\w.@+-]+(?:\/[\w.@+-]+)*?)\/?(?::(\d+)(?:-\d+)?)?$/;

type MdNode = { type: string; value?: string; url?: string; title?: null; children?: MdNode[] };

/** The URL one whole reference resolves to, or undefined. */
function refUrl(text: string, ctx: BodyLinkContext, code: boolean): string | undefined {
  const t = text.trim();
  const page = ctx.bean(t);
  if (page) return page;
  if (ctx.repoWeb) {
    FORGE_REF_RE.lastIndex = 0;
    const m = FORGE_REF_RE.exec(t);
    if (m && m.index === 0 && m[0].length === t.length) return forgeUrl(m, ctx.repoWeb);
    if (code && SHA_RE.test(t) && /\d/.test(t) && /[a-f]/.test(t)) return `${ctx.repoWeb}/commit/${t}`;
  }
  if (code && ctx.file) {
    const p = PATH_RE.exec(t);
    // A bare name (`ACCURACY.md`) resolves only as an exact root path, never by suffix.
    if (p && (p[1]!.includes("/") || /\.[A-Za-z0-9]+$/.test(p[1]!))) {
      const u = ctx.file(p[1]!);
      if (u) return p[2] ? `${u}#L${p[2]}` : u;
    }
  }
  return undefined;
}

function forgeUrl(m: RegExpExecArray, repoWeb: string): string {
  if (m[1]) return `https://github.com/${m[1]}/issues/${m[2]}`;
  if (m[4]) return `${repoWeb}/${/^p/i.test(m[3]!) ? "pull" : "issues"}/${m[4]}`;
  return `${repoWeb}/issues/${m[5]}`;
}

/** A text node split into text and links at every bean id and forge reference. */
function linkText(value: string, ctx: BodyLinkContext): MdNode[] {
  const hits: { start: number; end: number; url: string }[] = [];
  for (const m of value.matchAll(BEAN_ID_RE)) {
    const page = ctx.bean(m[0]);
    if (page) hits.push({ start: m.index!, end: m.index! + m[0].length, url: page });
  }
  if (ctx.repoWeb) {
    for (const m of value.matchAll(FORGE_REF_RE)) {
      hits.push({ start: m.index!, end: m.index! + m[0].length, url: forgeUrl(m as RegExpExecArray, ctx.repoWeb) });
    }
  }
  if (hits.length === 0) return [{ type: "text", value }];
  hits.sort((a, b) => a.start - b.start || b.end - a.end);
  const out: MdNode[] = [];
  let at = 0;
  for (const h of hits) {
    if (h.start < at) continue;
    if (h.start > at) out.push({ type: "text", value: value.slice(at, h.start) });
    out.push({ type: "link", url: h.url, title: null, children: [{ type: "text", value: value.slice(h.start, h.end) }] });
    at = h.end;
  }
  if (at < value.length) out.push({ type: "text", value: value.slice(at) });
  return out;
}

/** The remark transform: link references in text and inline code, never inside a link. */
function linkReferences(ctx: BodyLinkContext) {
  const walk = (node: MdNode): void => {
    if (!node.children || node.type === "link" || node.type === "linkReference") return;
    const next: MdNode[] = [];
    for (const c of node.children) {
      if (c.type === "text") next.push(...linkText(c.value ?? "", ctx));
      else if (c.type === "inlineCode") {
        const url = refUrl(c.value ?? "", ctx, true);
        next.push(url ? { type: "link", url, title: null, children: [c] } : c);
      } else {
        walk(c);
        next.push(c);
      }
    }
    node.children = next;
  };
  return () => (tree: MdNode) => walk(tree);
}

export function renderMarkdown(md: string, links?: BodyLinkContext): string {
  if (!md.trim()) return "";
  let p = remark().use(remarkGfm);
  if (links) p = p.use(linkReferences(links));
  return String(p.use(remarkHtml, { sanitize: true }).processSync(md));
}


/**
 * The body's HTML: the authored part, and the trailing progress log newest
 * first, its first {@link PREVIEW_LIMIT} entries open and the rest behind a
 * "Show all".
 */
export function beanBodyHtml(body: string, links?: BodyLinkContext): { main: string; logs: string } {
  const { mainMd, logsMd } = splitTrailingLogs(body);
  const main = renderMarkdown(mainMd, links);
  if (logsMd.length === 0) return { main, logs: "" };
  const newestFirst = [...logsMd].reverse();
  const item = (m: string) => `<li class="bb-log-item">${renderMarkdown(m, links)}</li>`;
  const visible = newestFirst.slice(0, PREVIEW_LIMIT).map(item).join("");
  const older = newestFirst.slice(PREVIEW_LIMIT).map(item).join("");
  const extra = newestFirst.length - PREVIEW_LIMIT;
  const logs =
    `<div class="bb-logs">` +
    `<h2 class="fa-workplan-panel-title">Progress &amp; handover log (${newestFirst.length})</h2>` +
    `<ul class="bb-log-list">${visible}</ul>` +
    (older
      ? `<details class="bb-more">` +
        `<summary class="fa-workplan-action bb-more-btn">` +
        `<span class="bb-more-closed">Show all ${newestFirst.length} log entries (+${extra} more)</span>` +
        `<span class="bb-more-open">Show less</span>` +
        `</summary>` +
        `<ul class="bb-log-list">${older}</ul>` +
        `</details>`
      : "") +
    `</div>`;
  return { main, logs };
}

/** The whole body section's inner HTML, with the empty-body note. */
export function beanBodySectionHtml(body: string, links?: BodyLinkContext): string {
  const { main, logs } = beanBodyHtml(body, links);
  return `${main || (!logs ? `<p class="fa-workplan-empty">No description recorded.</p>` : "")}\n${logs}`;
}

/** A bean file split into its front-matter fields (top-level scalars only) and its body. */
export function parseBeanFile(text: string): { fields: Record<string, string>; body: string } {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  if (!m) return { fields: {}, body: text };
  const fields: Record<string, string> = {};
  for (const line of m[1]!.split(/\r?\n/)) {
    const kv = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(line);
    if (!kv || kv[2] === "") continue;
    let v = kv[2]!.trim();
    if (v.startsWith("'") && v.endsWith("'") && v.length >= 2) v = v.slice(1, -1).replace(/''/g, "'");
    else if (v.startsWith('"') && v.endsWith('"') && v.length >= 2) {
      try {
        v = JSON.parse(v) as string;
      } catch {
        v = v.slice(1, -1);
      }
    }
    fields[kv[1]!] = v;
  }
  return { fields, body: text.slice(m[0].length) };
}
