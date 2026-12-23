/**
 * The bibliography's search index: a static, sharded text index the reader's
 * browser loads a few small files of at a time (owner, 2026-11-15, card
 * Q-BIBSCALE-1: "A. Oxigraph + sharded text index"). A library too large to
 * list on one page (`LIST_LIMIT`, card Q-BIBSCALE-2) is searched instead.
 *
 * Files, under `<route>/search/`:
 * - `manifest.json`: how many references, how the files are cut, the sub-graphs;
 * - `terms-<n>.json`: word → the numbers of the references holding a word that
 *   starts with it, for the words whose first two letters hash to shard n;
 * - `refs-<n>.json`: the references numbered n·REFS_PER … (n+1)·REFS_PER − 1,
 *   each its citation text, year, sub-graph and the page that lists it;
 * - `facets.json`: each reference's sub-graph and year, for the counts.
 *
 * The tokenizer and the query run in the browser as written here: the page
 * script embeds them with `Function.prototype.toString`, so the index and its
 * reader cannot drift apart.
 */

/** One reference as the index holds it. */
export interface SearchRecord {
  /** Its key. */
  k: string;
  /** Its citation, as plain text. */
  c: string;
  /** Its year, or 0. */
  y: number;
  /** Its sub-graph's number in the manifest's `subgraphs`. */
  s: number;
  /** The page that lists it, relative to the route. */
  h: string;
  /** Its title, when it has one: the table's first column. */
  t?: string;
  /** Its authors, up to three and then "et al.". */
  a?: string;
  /** Where it was published: the container title, or the publisher. */
  v?: string;
}

export interface SearchManifest {
  v: 1;
  count: number;
  refsPer: number;
  termShards: number;
  subgraphs: string[];
}

export const REFS_PER = 100;
/** About this many references' words to a term shard. */
const REFS_PER_TERM_SHARD = 250;
const MAX_TERM_SHARDS = 256;

/**
 * The words of a text, as the index and a query both read them: letters and
 * digits, folded to lower case without accents; a word in a script written
 * without spaces (Han, kana, Hangul) is read as its overlapping pairs of
 * characters. Words shorter than two characters are not indexed.
 */
export function tokens(text: string): string[] {
  const s = String(text).normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const words = s.match(/[\p{L}\p{N}]+/gu) || [];
  const out: string[] = [];
  for (const w of words) {
    if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(w)) {
      for (let i = 0; i + 1 < w.length; i++) out.push(w.slice(i, i + 2));
    } else if (w.length >= 2) out.push(w);
  }
  return out;
}

/** The term shard a word sits in: a hash of its first two characters. */
export function termShard(word: string, shards: number): number {
  const p = word.slice(0, 2);
  let h = 2166136261;
  for (let i = 0; i < p.length; i++) {
    h ^= p.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h % shards;
}

/** The index's files, name → content, for the references in `records` (numbered in that order). */
export function buildSearchIndex(records: readonly SearchRecord[], subgraphs: readonly string[], words: (r: SearchRecord, i: number) => string): Map<string, string> {
  const termShards = Math.max(1, Math.min(MAX_TERM_SHARDS, Math.ceil(records.length / REFS_PER_TERM_SHARD)));
  const terms: Map<string, number[]>[] = Array.from({ length: termShards }, () => new Map());
  records.forEach((r, i) => {
    for (const w of new Set(tokens(words(r, i)))) {
      const m = terms[termShard(w, termShards)]!;
      const l = m.get(w);
      if (l) l.push(i);
      else m.set(w, [i]);
    }
  });
  const out = new Map<string, string>();
  const manifest: SearchManifest = { v: 1, count: records.length, refsPer: REFS_PER, termShards, subgraphs: [...subgraphs] };
  out.set("manifest.json", `${JSON.stringify(manifest)}\n`);
  terms.forEach((m, n) => {
    const sorted = Object.fromEntries([...m].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
    out.set(`terms-${n}.json`, `${JSON.stringify(sorted)}\n`);
  });
  for (let n = 0; n * REFS_PER < records.length; n++) out.set(`refs-${n}.json`, `${JSON.stringify(records.slice(n * REFS_PER, (n + 1) * REFS_PER))}\n`);
  out.set("facets.json", `${JSON.stringify({ s: records.map((r) => r.s), y: records.map((r) => r.y) })}\n`);
  return out;
}

export interface SearchResult {
  /** How many references match. */
  total: number;
  /** The first `limit` of them, in the list's order. */
  hits: SearchRecord[];
  /** Matching references by sub-graph number, and by decade (0: no year). */
  bySubgraph: Record<number, number>;
  byDecade: Record<number, number>;
}

/**
 * A search: the references holding, for every word of the query, a word that
 * starts with it, in `scope` (a sub-graph number) and `decade` if set. `load`
 * fetches one of the index's files by name and parses it.
 */
export async function searchIndex(
  query: string,
  load: (name: string) => Promise<unknown>,
  opts: { limit?: number; offset?: number; scope?: number; decade?: number; sort?: "order" | "year-desc" | "year-asc" } = {},
): Promise<SearchResult> {
  const m = (await load("manifest.json")) as SearchManifest;
  const f = (await load("facets.json")) as { s: number[]; y: number[] };
  const qs = [...new Set(tokens(query))];
  let hit: number[] | undefined;
  // An empty query browses every reference; a query with no word to look up finds none.
  if (!String(query).trim()) hit = f.s.map((_s, i) => i);
  else if (qs.length === 0) hit = [];
  for (const q of qs) {
    const shard = (await load(`terms-${termShard(q, m.termShards)}.json`)) as Record<string, number[]>;
    const any = new Set<number>();
    for (const w in shard) if (w.indexOf(q) === 0) for (const i of shard[w]!) any.add(i);
    hit = hit === undefined ? [...any] : hit.filter((i) => any.has(i));
    if (!hit.length) break;
  }
  const decadeOf = (i: number) => (f.y[i] ? Math.floor(f.y[i]! / 10) * 10 : 0);
  const all = (hit ?? []).sort((a, b) => a - b);
  const bySubgraph: Record<number, number> = {};
  const byDecade: Record<number, number> = {};
  const inScope = all.filter((i) => opts.scope === undefined || f.s[i] === opts.scope);
  for (const i of all) bySubgraph[f.s[i]!] = (bySubgraph[f.s[i]!] || 0) + 1;
  for (const i of inScope) byDecade[decadeOf(i)] = (byDecade[decadeOf(i)] || 0) + 1;
  const kept = inScope.filter((i) => opts.decade === undefined || decadeOf(i) === opts.decade);
  // The list's own order is by first author; a year sort keeps that order within a year, and puts no year last.
  if (opts.sort === "year-desc" || opts.sort === "year-asc") {
    const dir = opts.sort === "year-desc" ? -1 : 1;
    kept.sort((a, b) => (!f.y[a] !== !f.y[b] ? (f.y[a] ? -1 : 1) : dir * ((f.y[a] || 0) - (f.y[b] || 0))) || a - b);
  }
  const from = Math.max(0, opts.offset ?? 0);
  const top = kept.slice(from, from + (opts.limit ?? 50));
  const hits: SearchRecord[] = [];
  for (const i of top) {
    const refs = (await load(`refs-${Math.floor(i / m.refsPer)}.json`)) as SearchRecord[];
    hits.push(refs[i % m.refsPer]!);
  }
  return { total: kept.length, hits, bySubgraph, byDecade };
}

/** References a page of the table shows. */
export const PAGE_SIZE = 50;

/**
 * The browsable table on a page too long to list: every reference the page
 * holds, a page of `PAGE_SIZE` at a time, searched, filtered by sub-graph and
 * decade, and sorted, over the route's static index. `index` is the index's
 * directory and `root` the route, from the page; `scope` fixes a sub-graph.
 * With no query it browses them all (owner, 2026-12-04: "view/filter all
 * repos biblio content on main page, not just link off").
 */
export function searchHtml(opts: { index: string; root: string; scope?: number }): string {
  const scope = opts.scope === undefined ? "" : ` data-fa-bib-scope="${opts.scope}"`;
  return `<div class="fa-bib-search" data-fa-bib-index="${opts.index}" data-fa-bib-root="${opts.root}"${scope}>
<div class="fa-bib-bar">
<label for="fa-bib-s">Search</label>
<input id="fa-bib-s" type="search" autocomplete="off" placeholder="Words of a title, an author, a venue, a year">
<label for="fa-bib-sort">Sort</label>
<select id="fa-bib-sort"><option value="order">First author, A to Z</option><option value="year-desc">Year, newest first</option><option value="year-asc">Year, oldest first</option></select>
</div>
<div class="fa-bib-facets" id="fa-bib-s-facets"></div>
<p aria-live="polite" id="fa-bib-s-n" class="fa-bib-count">Loading the references…</p>
<table class="fa-bib-table">
<thead><tr><th scope="col">Reference</th><th scope="col" class="fa-bib-y">Year</th><th scope="col">Published in</th><th scope="col" class="fa-bib-sg fa-bib-sgc">Sub-graph</th></tr></thead>
<tbody id="fa-bib-s-hits"></tbody>
</table>
<nav class="fa-bib-pager" aria-label="Pages of references"><button type="button" id="fa-bib-prev">Previous</button> <span id="fa-bib-page"></span> <button type="button" id="fa-bib-next">Next</button></nav>
<noscript><p>The table needs JavaScript. Every reference is in the exports above.</p></noscript>
</div>
${SEARCH_STYLE}
${SEARCH_SCRIPT}`;
}

const SEARCH_STYLE = `<style>
.fa-bib-search{max-width:100%;margin:1rem 0}
.fa-bib-bar{display:flex;flex-wrap:wrap;gap:.5rem .75rem;align-items:center}
.fa-bib-bar label{font-weight:600}
.fa-bib-bar input{flex:1 1 16rem;min-width:0;min-height:44px;box-sizing:border-box}
.fa-bib-bar select{min-height:44px;max-width:100%}
.fa-bib-facets{display:flex;flex-wrap:wrap;gap:.35rem;align-items:center;margin:.6rem 0}
.fa-bib-facets .fa-bib-fl{font-weight:600;margin-right:.2rem}
.fa-bib-facets .fa-bib-br{flex-basis:100%;height:0}
.fa-bib-facets button,.fa-bib-pager button{min-height:44px;padding:.2rem .7rem;border:1px solid currentColor;border-radius:999px;background:none;color:inherit;cursor:pointer;font:inherit;font-size:.9em}
.fa-bib-facets button[aria-pressed="true"]{background:var(--link-color,#5c5962);border-color:var(--link-color,#5c5962);color:#fff}
.fa-bib-pager button:disabled{opacity:.4;cursor:default}
.fa-bib-count{margin:.4rem 0}
.fa-bib-table{display:table;width:100%;max-width:100%;table-layout:fixed;border-collapse:collapse}
.fa-bib-table th,.fa-bib-table td{text-align:left;vertical-align:top;padding:.45rem .5rem;overflow-wrap:anywhere;word-break:normal}
.fa-bib-table th.fa-bib-y{width:4.5rem}.fa-bib-table th.fa-bib-sg{width:10rem}
.fa-bib-table td a{font-weight:600}
.fa-bib-table .fa-bib-who{display:block;font-size:.9em}
.fa-bib-table .fa-bib-k{display:block;font-size:.8em;opacity:.7}
.fa-bib-search[data-fa-bib-scope] .fa-bib-sgc{display:none}
.fa-bib-pager{display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;margin:.8rem 0}
@media (max-width:640px){.fa-bib-table thead{display:none}.fa-bib-table,.fa-bib-table tbody,.fa-bib-table tr,.fa-bib-table td{display:block;width:auto}.fa-bib-table tr{padding:.4rem 0;border-bottom:1px solid #8884}.fa-bib-table td{padding:.1rem 0}.fa-bib-table td:empty{display:none}.fa-bib-table td[data-l]:not(:first-child)::before{content:attr(data-l) ": ";font-weight:600}}
</style>`;

/* The client: tokens, termShard and searchIndex as written above (types are
 * gone at run time), and a small UI. Every text is set with textContent. */
const SEARCH_SCRIPT = `<script>
(function(){var box=document.querySelector(".fa-bib-search");if(!box)return;
var tokens=${tokens.toString()};
var termShard=${termShard.toString()};
var searchIndex=${searchIndex.toString()};
var PAGE=${PAGE_SIZE};
var base=box.getAttribute("data-fa-bib-index"),root=box.getAttribute("data-fa-bib-root")||"",sc=box.getAttribute("data-fa-bib-scope");
var cache={};function load(n){if(!cache[n])cache[n]=fetch(base+n).then(function(r){if(!r.ok)throw r.status;return r.json();});return cache[n];}
var q=document.getElementById("fa-bib-s"),so=document.getElementById("fa-bib-sort"),n=document.getElementById("fa-bib-s-n"),fx=document.getElementById("fa-bib-s-facets"),tb=document.getElementById("fa-bib-s-hits");
var prev=document.getElementById("fa-bib-prev"),next=document.getElementById("fa-bib-next"),pg=document.getElementById("fa-bib-page");
var scope=sc===null?undefined:Number(sc),decade,offset=0,seq=0,subs=[];
function el(t,x,c){var e=document.createElement(t);if(x!==undefined)e.textContent=x;if(c)e.className=c;return e;}
function chip(label,on,fn){var b=el("button",label);b.type="button";b.setAttribute("aria-pressed",on?"true":"false");b.onclick=fn;return b;}
function td(l,x){var d=el("td",x);d.setAttribute("data-l",l);return d;}
function row(h){var tr=el("tr"),c=td("Reference"),a=el("a",h.t||h.c||h.k);a.href=root+h.h;c.appendChild(a);
if(h.t&&h.a)c.appendChild(el("span",h.a,"fa-bib-who"));c.appendChild(el("span",h.k,"fa-bib-k"));tr.appendChild(c);
tr.appendChild(td("Year",h.y?String(h.y):""));tr.appendChild(td("Published in",h.v||""));var g=td("Sub-graph",subs[h.s]||"");g.className="fa-bib-sgc";tr.appendChild(g);return tr;}
function run(){var my=++seq;
searchIndex(q.value,load,{limit:PAGE,offset:offset,scope:scope,decade:decade,sort:so.value}).then(function(r){if(my!==seq)return;
var to=Math.min(r.total,offset+r.hits.length);
n.textContent=r.total?(r.total+" reference"+(r.total===1?"":"s")+(q.value.trim()?" found":"")+(r.total>r.hits.length?", "+(offset+1)+" to "+to+" shown":"")):"Nothing found.";
var kids=[];if(sc===null){var ks=Object.keys(r.bySubgraph);if(ks.length){kids.push(el("span","Sub-graph","fa-bib-fl"));ks.forEach(function(k){var i=Number(k);kids.push(chip((subs[i]||k)+" ("+r.bySubgraph[k]+")",scope===i,function(){scope=scope===i?undefined:i;offset=0;run();}));});kids.push(el("span",undefined,"fa-bib-br"));}}
var ds=Object.keys(r.byDecade);if(ds.length>1||decade!==undefined){kids.push(el("span","Decade","fa-bib-fl"));ds.forEach(function(k){var d=Number(k);kids.push(chip((d?d+"s":"no year")+" ("+r.byDecade[k]+")",decade===d,function(){decade=decade===d?undefined:d;offset=0;run();}));});}
fx.replaceChildren.apply(fx,kids);
tb.replaceChildren.apply(tb,r.hits.map(row));
var pages=Math.max(1,Math.ceil(r.total/PAGE)),cur=Math.floor(offset/PAGE)+1;pg.textContent="Page "+cur+" of "+pages;prev.disabled=offset<=0;next.disabled=offset+PAGE>=r.total;
}).catch(function(){if(my===seq)n.textContent="The reference index could not be loaded. Every reference is in the exports above.";});}
prev.onclick=function(){offset=Math.max(0,offset-PAGE);run();box.scrollIntoView();};
next.onclick=function(){offset+=PAGE;run();box.scrollIntoView();};
so.onchange=function(){offset=0;run();};
var t;q.addEventListener("input",function(){clearTimeout(t);t=setTimeout(function(){offset=0;run();},200);});
load("manifest.json").then(function(m){subs=m.subgraphs;run();},function(){run();});
})();
</script>`;
