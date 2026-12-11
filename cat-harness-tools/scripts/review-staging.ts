/**
 * The review page's list of staging previews: what the page shows where there
 * is no single change to review (the main site, or a build with no ChangeSet).
 *
 * Owner, 2026-12-04: the main site's review page "needs to show dynamically
 * all the staging". Before this, `<site>/<locale>/review/` on the main site
 * said only "No ChangeSet on this build" and left its panes loading forever,
 * so a reader had no way to find the previews it reviews.
 *
 * ## Read when the page is opened, from two sources
 *
 * A static host cannot list a directory, so the page asks twice and merges:
 *
 * 1. `branches/index.jsonld` — the feature-builds index `staging-index.ts`
 *    writes from each preview's `staging-preview.json` record
 *    (cat-harness-tools#2621). Previews deployed with no record are not in it.
 * 2. The publish branch's own directory listing, from the GitHub contents API
 *    (`branches/` and the legacy `STAGING/`), so a preview with no record is
 *    still listed. Each such preview's `staging.json` (the banner's facts)
 *    fills in its branch, PR and commit.
 *
 * Either may fail (a custom domain names no repository; the API is rate
 * limited): the page says which source it could not read, and a list it could
 * not read is never shown as "no previews".
 *
 * Then the open pull requests, from the same API: the ones with no preview are
 * listed apart, so a PR whose preview is missing is visible rather than absent.
 *
 * Every function is self-contained and embedded in the page with `toString()`,
 * so the ones the tests drive are the ones that run.
 *
 * @module scripts/review-staging
 */

/** One preview as the list shows it. Missing facts are empty strings, never guessed. */
export interface StagingRow {
  prefix: string;
  slug: string;
  branch: string;
  pr: string;
  sha: string;
  built: string;
}

/** An open pull request, as much of it as the list needs. */
export interface OpenPr {
  number: number;
  title: string;
  branch: string;
  url: string;
}

/**
 * The page's place on the site: the site root's URL (out of any preview it is
 * opened in), the page's path below its root (`en/review/`), and the
 * repository when the host is `<owner>.github.io`. `rootRel` is what
 * `reviewSiteRoot` returned (`../` or `../../`).
 */
export function stagingSite(href: string, rootRel: string): { siteRoot: string; here: string; owner: string; repo: string } {
  const u = new URL(href);
  const raw = u.pathname.split("/");
  raw.pop(); // the file, or "" after a trailing slash
  const dirs = raw.filter(function (s) { return s !== ""; });
  const depth = rootRel === "../../" ? 2 : 1;
  const here = dirs.slice(dirs.length - depth).join("/") + "/";
  let rootDirs = dirs.slice(0, Math.max(dirs.length - depth, 0));
  // Opened inside a preview: the list belongs to the main site above it.
  for (let i = 0; i < rootDirs.length - 1; i++) {
    if (rootDirs[i] === "branches" || rootDirs[i] === "STAGING") { rootDirs = rootDirs.slice(0, i); break; }
  }
  const siteRoot = u.origin + "/" + rootDirs.map(function (s) { return s + "/"; }).join("");
  const m = /^([A-Za-z0-9-]+)\.github\.io$/i.exec(u.hostname);
  const owner = m ? m[1]! : "";
  const repo = !m ? "" : rootDirs.length ? decodeURIComponent(rootDirs[0]!) : m[1]! + ".github.io";
  return { siteRoot: siteRoot, here: here, owner: owner, repo: repo };
}

/** The rows `branches/index.jsonld` lists. Anything not shaped like a preview is left out. */
export function rowsFromIndex(doc: unknown): StagingRow[] {
  const g = doc && typeof doc === "object" ? (doc as Record<string, unknown>)["@graph"] : null;
  if (!Array.isArray(g)) return [];
  const out: StagingRow[] = [];
  g.forEach(function (n) {
    if (!n || typeof n !== "object") return;
    const o = n as Record<string, unknown>;
    const slug = typeof o.slug === "string" ? o.slug : "";
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(slug)) return;
    out.push({
      prefix: "branches",
      slug: slug,
      branch: typeof o.branch === "string" ? o.branch : "",
      pr: o.pr != null && /^\d+$/.test(String(o.pr)) ? String(o.pr) : "",
      sha: typeof o.commit === "string" ? o.commit : "",
      built: typeof o.builtAt === "string" ? o.builtAt : "",
    });
  });
  return out;
}

/** The preview directories a GitHub contents listing of `prefix/` names. Files and `_`/`.` names are not previews. */
export function slugsFromListing(listing: unknown, prefix: string): StagingRow[] {
  if (!Array.isArray(listing)) return [];
  const out: StagingRow[] = [];
  listing.forEach(function (e) {
    if (!e || typeof e !== "object") return;
    const o = e as Record<string, unknown>;
    const name = typeof o.name === "string" ? o.name : "";
    if (o.type !== "dir" || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name)) return;
    out.push({ prefix: prefix, slug: name, branch: "", pr: "", sha: "", built: "" });
  });
  return out;
}

/** A row with the facts a preview's `staging.json` adds, where the row has none of its own. */
export function withStagingFacts(row: StagingRow, st: unknown): StagingRow {
  if (!st || typeof st !== "object") return row;
  const o = st as Record<string, unknown>;
  const s = function (v: unknown) { return typeof v === "string" || typeof v === "number" ? String(v) : ""; };
  return {
    prefix: row.prefix,
    slug: row.slug,
    branch: row.branch || s(o.branch),
    pr: row.pr || (/^\d+$/.test(s(o.pr)) ? s(o.pr) : ""),
    sha: row.sha || s(o.sha),
    built: row.built || s(o.built),
  };
}

/** Merge the sources by directory, the first source's facts winning; newest build first, then by slug. */
export function mergeRows(lists: StagingRow[][]): StagingRow[] {
  const by: Record<string, StagingRow> = {};
  const order: string[] = [];
  lists.forEach(function (l) {
    l.forEach(function (r) {
      const k = r.prefix + "/" + r.slug;
      if (!by[k]) { by[k] = r; order.push(k); return; }
      const a = by[k]!;
      by[k] = { prefix: a.prefix, slug: a.slug, branch: a.branch || r.branch, pr: a.pr || r.pr, sha: a.sha || r.sha, built: a.built || r.built };
    });
  });
  return order.map(function (k) { return by[k]!; }).sort(function (a, b) {
    return (b.built || "").localeCompare(a.built || "") || a.slug.localeCompare(b.slug);
  });
}

/** The open PRs no preview is for, matched by PR number, by branch, or by the branch's slug. */
export function prsWithoutPreview(prs: readonly OpenPr[], rows: readonly StagingRow[]): OpenPr[] {
  const slug = function (b: string) { return b.replace(/[^a-zA-Z0-9._-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, ""); };
  const nums: Record<string, true> = {};
  const names: Record<string, true> = {};
  rows.forEach(function (r) {
    if (r.pr) nums[r.pr] = true;
    names[r.slug] = true;
    if (r.branch) names[slug(r.branch)] = true;
  });
  return prs.filter(function (p) { return !nums[String(p.number)] && !names[slug(p.branch)]; });
}

/**
 * Draw the list into `box`. `failed` names the sources that could not be read;
 * when every source failed the list is said to be unknown, not empty.
 */
export function renderStaging(
  box: HTMLElement,
  m: { rows: StagingRow[]; siteRoot: string; here: string; repoUrl: string; failed: string[]; prs: OpenPr[] | null; missing: OpenPr[] },
): void {
  function el(tag: string, text?: string | null, cls?: string) {
    const e = document.createElement(tag);
    if (text != null) e.textContent = text;
    if (cls) e.className = cls;
    return e;
  }
  function link(text: string, href: string) {
    const a = el("a", text) as HTMLAnchorElement;
    a.href = href;
    return a;
  }
  box.textContent = "";
  if (!m.rows.length) {
    box.appendChild(el("p", m.failed.length >= 2
      ? "The staging previews could not be listed: " + m.failed.join("; ") + ". This is not the same as none."
      : "No staging previews are live on this site." + (m.failed.length ? " (Not read: " + m.failed.join("; ") + ".)" : ""), "muted"));
  } else {
    box.appendChild(el("p", m.rows.length + " staging preview(s) live, newest first. Each has its own review page." + (m.failed.length ? " Not read: " + m.failed.join("; ") + "." : ""), "muted"));
    const ul = el("ul");
    m.rows.forEach(function (r) {
      const li = el("li");
      li.setAttribute("data-slug", r.slug);
      const base = m.siteRoot + r.prefix + "/" + encodeURIComponent(r.slug) + "/";
      li.appendChild(link(r.branch || r.slug, base + m.here));
      li.appendChild(document.createTextNode(" · "));
      li.appendChild(link("site", base));
      if (r.pr) {
        li.appendChild(document.createTextNode(" · PR "));
        li.appendChild(m.repoUrl ? link("#" + r.pr, m.repoUrl + "/pull/" + r.pr) : el("span", "#" + r.pr));
      }
      if (r.sha) { li.appendChild(document.createTextNode(" · ")); li.appendChild(el("code", r.sha.slice(0, 7))); }
      if (r.built) li.appendChild(document.createTextNode(" · built " + r.built.slice(0, 10)));
      ul.appendChild(li);
    });
    box.appendChild(ul);
  }
  if (m.prs === null) {
    if (m.repoUrl) box.appendChild(el("p", "The open pull requests could not be read from GitHub, so which have no preview is not known.", "muted"));
    return;
  }
  if (!m.missing.length) {
    box.appendChild(el("p", "Every open pull request (" + m.prs.length + ") has a preview.", "muted"));
    return;
  }
  const d = el("details");
  d.appendChild(el("summary", m.missing.length + " of " + m.prs.length + " open pull request(s) have no staging preview"));
  const ul = el("ul");
  m.missing.forEach(function (p) {
    const li = el("li");
    li.appendChild(link("#" + p.number, p.url));
    li.appendChild(document.createTextNode(" " + p.title + " "));
    li.appendChild(el("code", p.branch));
    ul.appendChild(li);
  });
  d.appendChild(ul);
  box.appendChild(d);
}
