#!/usr/bin/env bun
/**
 * The list of feature builds: `branches/index.jsonld` and the page that reads it.
 *
 * @module scripts/staging-index
 * @covers none — a WRITER the deploy calls: it lists the live previews, and judges nothing
 *
 * ```sh
 * bun run cat-harness-tools/scripts/staging-index.ts --dir pages [--site-url https://o.github.io/r]
 * ```
 *
 * Owner, 2026-12-04: the main site's landing links "a list of feature builds",
 * the list "should be able to load dynamic from KG", and "feature builds
 * should update KG" (https://github.com/litlfred/folio-assistant-core/pull/942).
 *
 * The KG already holds one node per preview: each deploy writes
 * `branches/<slug>/staging-preview.json` (`staging-record.ts`), and a removal
 * retires it into `branches/_retired/`. What was missing is a document listing
 * them, because a static host cannot list a directory. This script writes it:
 *
 * - `branches/index.jsonld` — every live `staging-preview` node, as JSON-LD
 *   typed `prov:Entity` + `folio:PreviewGraph` like the preview graphs
 *   kg-export marks. Retired nodes are left out; they stay in `_retired/`.
 * - `branches/index.html` — the page main's landing links. It carries the
 *   list as HTML, so it reads without JavaScript, and on load it fetches
 *   `index.jsonld` again and drops any preview whose record has gone, so a
 *   preview removed since the last deploy does not linger.
 *
 * It is regenerated from the tree on every attempt of the deploy's push loop,
 * which re-reads `gh-pages` each time, so concurrent deploys cannot leave a
 * stale index: the last push wins and it was computed from what it pushed
 * onto. In a sparse checkout the records outside the cone are read from git.
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { termIri } from "../schemas/kg/namespaces.js";
import { PREVIEW_PREFIX } from "../schemas/sdlc/preview-prefix.ts";
import { readStagingPreview, isRetired, type StagingPreviewNode } from "../schemas/sdlc/staging-preview.ts";
import { forEachBlob, indexEntries, isRegular, prefetchBlobs } from "./lib/git-blobs.ts";

const RECORD_FILE = "staging-preview.json";
export const INDEX_JSONLD = "index.jsonld";
export const INDEX_HTML = "index.html";
const PROV = "http://www.w3.org/ns/prov#";

/** One live preview as the index lists it. */
export interface FeatureBuild {
  slug: string;
  branch: string;
  commit: string;
  pr?: number;
  issue?: number;
  builtAt: string;
  host?: string;
}

function isPreviewName(name: string): boolean {
  return !name.startsWith(".") && !name.startsWith("_") && /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name) && name !== "..";
}

/** Every record text under `<dir>/branches/<slug>/`, from disk and, in a sparse checkout, from git. */
export function readRecords(dir: string): Map<string, string> {
  const out = new Map<string, string>();
  const root = join(dir, PREVIEW_PREFIX);
  if (existsSync(root)) {
    for (const name of readdirSync(root)) {
      if (!isPreviewName(name)) continue;
      const p = join(root, name, RECORD_FILE);
      if (existsSync(p)) out.set(name, readFileSync(p, "utf-8"));
    }
  }
  const index = indexEntries(dir);
  if (index !== undefined) {
    const wanted = new Map<string, string>();
    for (const e of index.values()) {
      if (!e.outside || !isRegular(e.mode)) continue;
      const m = new RegExp(`^${PREVIEW_PREFIX}/([^/]+)/${RECORD_FILE}$`).exec(e.path);
      if (m !== null && isPreviewName(m[1]) && !out.has(m[1])) wanted.set(e.oid, m[1]);
    }
    if (wanted.size > 0) {
      const oids = [...wanted.keys()];
      prefetchBlobs(dir, oids);
      forEachBlob(dir, oids, (oid, bytes) => out.set(wanted.get(oid)!, bytes.toString("utf-8")));
    }
  }
  return out;
}

/** The live previews, newest first. A record that will not parse is reported, never listed. */
export function liveBuilds(records: Map<string, string>): { builds: FeatureBuild[]; problems: string[] } {
  const builds: FeatureBuild[] = [];
  const problems: string[] = [];
  for (const [slug, text] of [...records].sort(([a], [b]) => a.localeCompare(b))) {
    const r = readStagingPreview(text);
    if (r.node === undefined) {
      problems.push(`${PREVIEW_PREFIX}/${slug}/${RECORD_FILE} ${r.reason}`);
      continue;
    }
    const node: StagingPreviewNode = r.node;
    if (isRetired(node)) continue;
    const s = node.staging;
    builds.push({
      slug,
      branch: s.branch,
      commit: s.commit,
      ...(s.pr !== undefined ? { pr: s.pr } : {}),
      ...(s.issue !== undefined ? { issue: s.issue } : {}),
      builtAt: s.builtAt,
      ...(s.host !== undefined ? { host: s.host } : {}),
    });
  }
  builds.sort((a, b) => b.builtAt.localeCompare(a.builtAt) || a.slug.localeCompare(b.slug));
  return { builds, problems };
}

/** The JSON-LD document. Each node is typed like a preview graph, and points at its record and its site. */
export function indexJsonld(builds: readonly FeatureBuild[]): string {
  const doc = {
    "@context": { prov: PROV, PreviewGraph: termIri("PreviewGraph") },
    "@id": `./${INDEX_JSONLD}`,
    "@graph": builds.map((b) => ({
      "@id": `./${b.slug}/`,
      "@type": ["prov:Entity", "PreviewGraph"],
      "prov:wasDerivedFrom": { "@id": `./${b.slug}/${RECORD_FILE}` },
      ...b,
    })),
  };
  return `${JSON.stringify(doc, null, 2)}\n`;
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** One row. The same markup the page's script writes, so the two cannot drift. */
export function rowHtml(b: FeatureBuild, repoUrl?: string): string {
  const pr = b.pr !== undefined
    ? repoUrl ? `<a href="${esc(repoUrl)}/pull/${b.pr}">#${b.pr}</a>` : `#${b.pr}`
    : "";
  return (
    `<li data-slug="${esc(b.slug)}"><a href="${esc(b.slug)}/">${esc(b.branch)}</a>` +
    (pr ? ` · PR ${pr}` : "") +
    ` · <code>${esc(b.commit.slice(0, 7))}</code> · first built ${esc(b.builtAt.slice(0, 10))}</li>`
  );
}

const SCRIPT = String.raw`
(async () => {
  const list = document.getElementById("fa-feature-builds");
  const note = document.getElementById("fa-feature-builds-note");
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const repo = list.dataset.repo || "";
  try {
    const r = await fetch("index.jsonld", { cache: "no-store" });
    if (!r.ok) return;
    const doc = await r.json();
    const live = [];
    for (const b of doc["@graph"] || []) {
      const rec = await fetch(b.slug + "/staging-preview.json", { method: "HEAD", cache: "no-store" });
      if (rec.ok) live.push(b);
    }
    list.innerHTML = live.map((b) => {
      const pr = b.pr ? (repo ? '<a href="' + esc(repo) + '/pull/' + b.pr + '">#' + b.pr + '</a>' : '#' + b.pr) : "";
      return '<li data-slug="' + esc(b.slug) + '"><a href="' + esc(b.slug) + '/">' + esc(b.branch) + '</a>' +
        (pr ? ' · PR ' + pr : '') + ' · <code>' + esc(String(b.commit).slice(0, 7)) + '</code> · first built ' +
        esc(String(b.builtAt).slice(0, 10)) + '</li>';
    }).join("");
    note.textContent = live.length === 0 ? "No feature builds are live." : "";
  } catch (e) {
    // The list written at deploy time stays as it is.
  }
})();
`;

/** The page. Lists the builds as HTML and refreshes from the KG on load. */
export function indexHtml(builds: readonly FeatureBuild[], opts: { siteUrl?: string; repoUrl?: string } = {}): string {
  const home = opts.siteUrl ? `${opts.siteUrl.replace(/\/$/, "")}/` : "../";
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Feature builds</title>
<link rel="alternate" type="application/ld+json" href="${INDEX_JSONLD}">
<style>body{font-family:system-ui,sans-serif;max-width:48rem;margin:2rem auto;padding:0 1rem;line-height:1.5}li{margin:.4rem 0}</style>
</head>
<body>
<p><a href="${esc(home)}">← Main site</a></p>
<h1>Feature builds</h1>
<p>Each pull request's branch is built and published here for review. The list is read from <a href="${INDEX_JSONLD}">${INDEX_JSONLD}</a>, which every build updates.</p>
<ul id="fa-feature-builds"${opts.repoUrl ? ` data-repo="${esc(opts.repoUrl)}"` : ""}>
${builds.map((b) => rowHtml(b, opts.repoUrl)).join("\n")}
</ul>
<p id="fa-feature-builds-note">${builds.length === 0 ? "No feature builds are live." : ""}</p>
<script>${SCRIPT}</script>
</body>
</html>
`;
}

/** Write both files under `<dir>/branches/`. Returns what it found. */
export function writeIndex(dir: string, opts: { siteUrl?: string; repoUrl?: string } = {}): { builds: FeatureBuild[]; problems: string[] } {
  const result = liveBuilds(readRecords(dir));
  const root = join(dir, PREVIEW_PREFIX);
  mkdirSync(root, { recursive: true });
  writeFileSync(join(root, INDEX_JSONLD), indexJsonld(result.builds));
  writeFileSync(join(root, INDEX_HTML), indexHtml(result.builds, opts));
  return result;
}

function flag(argv: string[], name: string): string | undefined {
  const i = argv.indexOf(`--${name}`);
  return i === -1 ? undefined : argv[i + 1];
}

if (import.meta.main) {
  const argv = process.argv.slice(2);
  const dir = flag(argv, "dir");
  if (dir === undefined) {
    console.error("usage: staging-index.ts --dir PAGES_CHECKOUT [--site-url URL] [--repo-url URL]");
    process.exit(2);
  }
  try {
    const { builds, problems } = writeIndex(dir, { siteUrl: flag(argv, "site-url"), repoUrl: flag(argv, "repo-url") });
    for (const p of problems) console.log(`::warning title=staging-preview record::${p}; left out of ${PREVIEW_PREFIX}/${INDEX_JSONLD}`);
    console.log(`staging-index: ${builds.length} live feature build(s) listed in ${PREVIEW_PREFIX}/${INDEX_JSONLD}`);
    process.exit(0);
  } catch (e) {
    console.error(`staging-index: ${e instanceof Error ? e.message : String(e)}`);
    process.exit(1);
  }
}
