/**
 * The script every THIN bean page loads (`beans-board.ts`, `assets/bean-page.js`).
 *
 * It fetches the bean's file from the forge (`data-bb-src`, a
 * `raw.githubusercontent.com` URL), renders its body with `bean-body.ts` (the
 * renderer a full page is drawn with at build time), and brings the title,
 * status and update stamp up to date from the file's front matter, so an
 * edited bean shows its new text with no republish. Relations and child
 * counts stay as the board was built: those change when beans are added.
 *
 * When the file cannot be fetched it says so on the page and links the file;
 * it never leaves the loading note standing as though the bean were empty.
 *
 * @module scripts/lib/bean-page-client
 */
import { beanBodySectionHtml, parseBeanFile, type BodyLinkContext } from "./bean-body.ts";

interface Refs {
  beans?: string[];
  files?: Record<string, string>;
}

const STATUS_DISPLAY: Record<string, string> = { "in-progress": "in progress" };

function stamp(iso: string): string {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(iso);
  return m ? `${m[1]} ${m[2]} UTC` : iso;
}

async function json<T>(url: string): Promise<T | undefined> {
  try {
    const r = await fetch(url);
    return r.ok ? ((await r.json()) as T) : undefined;
  } catch {
    return undefined;
  }
}

function freshen(fields: Record<string, string>): void {
  const title = fields.title;
  const h1 = document.querySelector<HTMLElement>(".bb-hero h1");
  if (title && h1 && h1.textContent !== title) {
    h1.textContent = title;
    document.title = document.title.replace(/^.*(\s\([^()]+\))$/, `${title}$1`);
  }
  const status = fields.status;
  const pill = document.querySelector<HTMLElement>('[data-bb-field="status"]');
  if (status && pill) {
    pill.className = pill.className.replace(/\bis-(?!status\b)[\w-]+/g, "").trim() + ` is-${status}`;
    pill.textContent = STATUS_DISPLAY[status] ?? status;
  }
  const updated = fields.updated_at;
  const at = document.querySelector<HTMLElement>('[data-bb-field="updated_at"]');
  if (updated && at) {
    const t = document.createElement("time");
    t.dateTime = updated;
    t.textContent = stamp(updated);
    at.replaceChildren(t);
  }
}

async function fill(section: HTMLElement): Promise<void> {
  const src = section.dataset.bbSrc!;
  const self = section.dataset.bbId;
  const [text, refs] = await Promise.all([
    fetch(src)
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .catch((e: unknown) => e as Error),
    section.dataset.bbRefs ? json<Refs>(section.dataset.bbRefs) : Promise.resolve(undefined),
  ]);
  if (text instanceof Error) {
    const p = document.createElement("p");
    p.className = "fa-workplan-empty";
    const a = document.createElement("a");
    a.href = src;
    a.textContent = "the bean's file";
    p.append(`Could not load the bean's text (${text.message}). Read `, a, " directly; if it was renamed, the board shows it after the next publish.");
    section.replaceChildren(p);
    return;
  }
  const beans = new Set(refs?.beans ?? []);
  const files = refs?.files ?? {};
  const repoWeb = section.dataset.bbRepoWeb;
  const links: BodyLinkContext = {
    bean: (id) => (id === self ? "./" : beans.has(id) ? `../${encodeURIComponent(id)}/` : undefined),
    ...(repoWeb ? { repoWeb } : {}),
    file: (p) => {
      const u = files[p];
      return u === undefined ? undefined : /^https?:/.test(u) || !repoWeb ? u : `${repoWeb}/${u}`;
    },
  };
  const { fields, body } = parseBeanFile(text);
  // Sanitised by remark-html ({ sanitize: true }) before it reaches the page.
  section.innerHTML = beanBodySectionHtml(body, links);
  freshen(fields);
}

for (const s of document.querySelectorAll<HTMLElement>("section.bb-body[data-bb-src]")) void fill(s);
