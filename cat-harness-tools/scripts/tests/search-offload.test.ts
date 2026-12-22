/**
 * `search-offload.ts` on REAL git repositories, as `route-publish.test.ts`
 * does: a bare remote over `file://`, a checkout declaring a route-keyed
 * `search-index` directory, and a built site holding a split.
 *
 * The load-bearing cases are the two that must NEVER publish a manifest
 * pointing at nothing: a layer with no store, and a push that fails.
 *
 * @module scripts/tests/search-offload.test
 */
import { afterEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { MANIFEST_SCHEMA, publishRoute } from "../branch-store.ts";
import { MANIFEST_PATH, offloadedPaths, offloadSearch, rawBase } from "../search-offload.ts";
import { createHash } from "node:crypto";

import { buildIndex, SCOPES_DIR, SOURCE_PATH, type SearchManifest } from "../search-split.ts";

const NOGPG = ["-c", "commit.gpgsign=false", "-c", "user.name=t", "-c", "user.email=t@t"];
const BRANCH = "cat/fixture/search-index";
const ROUTE = "search-index";
const ORIGIN = "https://github.com/acme/folio";

function git(cwd: string, ...args: string[]): string {
  const r = spawnSync("git", [...NOGPG, ...args], { cwd, encoding: "utf-8" });
  if (r.status !== 0) throw new Error(`git ${args.join(" ")} → ${r.status}\n${r.stderr}`);
  return r.stdout;
}

const made: string[] = [];
afterEach(() => {
  for (const d of made.splice(0)) rmSync(d, { recursive: true, force: true });
});

const WHOLE = '{"0":{"title":"a","relUrl":"/a/"},"1":{"title":"b","relUrl":"/en/x/"}}';
const MANIFEST: SearchManifest = {
  $schema: "folio-search-manifest/v1",
  source: { path: SOURCE_PATH, sha256: createHash("sha256").update(WHOLE).digest("hex"), entries: 2, bytes: WHOLE.length },
  scopes: [
    { id: "_platform", kind: "platform", path: `${SCOPES_DIR}/_platform.json`, entries: 1, bytes: 5 },
    { id: "doc-en-x", kind: "document", path: `${SCOPES_DIR}/doc-en-x.json`, entries: 1, bytes: 5, index: { path: `${SCOPES_DIR}/doc-en-x.idx.json`, bytes: 3 } },
  ],
};

/** A remote, a checkout that may declare the store, a seeded branch unless `seed` is false, and a built site. */
function fixture(opts: { declare?: boolean; seed?: boolean; manifest?: SearchManifest } = {}) {
  const base = mkdtempSync(join(tmpdir(), "search-offload-"));
  made.push(base);
  const bare = join(base, "remote.git");
  git(base, "init", "-q", "--bare", "-b", "main", bare);
  git(bare, "config", "uploadpack.allowFilter", "true");
  git(bare, "config", "uploadpack.allowAnySHA1InWant", "true");
  const url = `file://${bare}`;
  if (opts.seed !== false) {
    const seed = join(base, "seed");
    mkdirSync(seed);
    git(seed, "init", "-q", "-b", "seed");
    writeFileSync(join(seed, "manifest.json"), JSON.stringify({ $schema: MANIFEST_SCHEMA, keyedBy: "route", authoritative: true }));
    writeFileSync(join(seed, "README.md"), "# search index\n");
    git(seed, "add", "-A");
    git(seed, "commit", "-q", "-m", "seed");
    git(seed, "push", "-q", url, `HEAD:refs/heads/${BRANCH}`);
  }
  const root = join(base, "co");
  mkdirSync(join(root, ROUTE), { recursive: true });
  writeFileSync(join(root, ROUTE, ".gitkeep"), "");
  git(root, "init", "-q", "-b", "main");
  git(root, "remote", "add", "origin", url);
  writeFileSync(
    join(root, "fixture.json"),
    JSON.stringify({
      $schema: "cat-harness-declaration/1.0.0",
      name: "fixture",
      directories: opts.declare === false ? [] : [{ id: "search-index", path: `${ROUTE}/`, graphTypologies: ["basic-cdn-site"], storage: { branch: BRANCH, keyedBy: "route" } }],
    }),
  );
  const site = join(base, "_site");
  const files: Record<string, string> = {
    [SOURCE_PATH]: WHOLE,
    [MANIFEST.scopes[0]!.path]: '{"a":{"title":"a","relUrl":"/a/"}}',
    [MANIFEST.scopes[1]!.path]: '{"b":{"title":"b","relUrl":"/en/x/"}}',
    [MANIFEST.scopes[1]!.index!.path]: JSON.stringify(buildIndex({ b: { title: "b", relUrl: "/en/x/" } })),
    [MANIFEST_PATH]: JSON.stringify(opts.manifest ?? MANIFEST),
  };
  for (const [p, t] of Object.entries(files)) {
    mkdirSync(dirname(join(site, p)), { recursive: true });
    writeFileSync(join(site, p), t);
  }
  const onBranch = (p: string) => {
    const r = spawnSync("git", ["--git-dir", bare, "cat-file", "blob", `refs/heads/${BRANCH}:${ROUTE}/${p}`], { encoding: "utf-8" });
    return r.status === 0 ? r.stdout : undefined;
  };
  const tip = () => spawnSync("git", ["--git-dir", bare, "rev-parse", `refs/heads/${BRANCH}`], { encoding: "utf-8" }).stdout.trim();
  const store = { storeDir: join(base, "store.git"), sleep: () => {}, log: () => {} };
  return { root, site, onBranch, tip, store };
}

describe("rawBase and offloadedPaths", () => {
  test("a commit-pinned raw URL on github.com, and none elsewhere", () => {
    const sha = "0123456789abcdef0123456789abcdef01234567";
    expect(rawBase("https://github.com/acme/folio.git", sha, "search-index/")).toBe(`https://raw.githubusercontent.com/acme/folio/${sha}/search-index/`);
    expect(rawBase("git@github.com:acme/folio", sha, "x")).toBe(`https://raw.githubusercontent.com/acme/folio/${sha}/x/`);
    expect(rawBase("https://gitlab.com/acme/folio", sha, "x")).toBeUndefined();
    expect(rawBase(ORIGIN, "main", "x")).toBeUndefined();
  });
  test("the whole index, every scope and every prebuilt index", () => {
    expect(offloadedPaths(MANIFEST)).toEqual([SOURCE_PATH, `${SCOPES_DIR}/_platform.json`, `${SCOPES_DIR}/doc-en-x.json`, `${SCOPES_DIR}/doc-en-x.idx.json`]);
  });
});

describe("offloadSearch — owner, 2026-12-15: search off gh-pages, on existing infrastructure", () => {
  test("moves the split onto the route branch and pins the manifest to the pushed commit", async () => {
    const f = fixture();
    const r = await offloadSearch(f.site, f.root, { origin: ORIGIN, log: () => {}, publish: (id, m, o) => publishRoute(id, m, { ...o, store: f.store }) });
    expect(r.state).toBe("offloaded");
    const sha = f.tip();
    expect(r.state === "offloaded" && r.base).toBe(`https://raw.githubusercontent.com/acme/folio/${sha}/${ROUTE}/`);
    for (const p of offloadedPaths(MANIFEST)) {
      expect(existsSync(join(f.site, p))).toBe(false);
      expect(f.onBranch(p)).toBeDefined();
    }
    const m = JSON.parse(readFileSync(join(f.site, MANIFEST_PATH), "utf-8")) as SearchManifest;
    expect(m.base).toBe(`https://raw.githubusercontent.com/acme/folio/${sha}/${ROUTE}/`);
    expect(m.scopes).toEqual(MANIFEST.scopes);
    // Nothing is left behind in the checkout but the keep marker.
    expect(readdirSync(join(f.root, ROUTE))).toEqual([".gitkeep"]);
  });

  test("a layer that declares no store keeps search in the site, untouched", async () => {
    const f = fixture({ declare: false });
    const r = await offloadSearch(f.site, f.root, { origin: ORIGIN, log: () => {} });
    expect(r.state).toBe("kept");
    for (const p of offloadedPaths(MANIFEST)) expect(existsSync(join(f.site, p))).toBe(true);
    expect((JSON.parse(readFileSync(join(f.site, MANIFEST_PATH), "utf-8")) as SearchManifest).base).toBeUndefined();
  });

  test("a split that does not verify is never moved: no verifier could see it afterwards", async () => {
    const f = fixture({ manifest: { ...MANIFEST, source: { ...MANIFEST.source, sha256: "0".repeat(64) } } });
    const r = await offloadSearch(f.site, f.root, { origin: ORIGIN, log: () => {}, publish: (id, m, o) => publishRoute(id, m, { ...o, store: f.store }) });
    expect(r.state).toBe("kept");
    expect(r.state === "kept" && r.reason).toContain("does not verify");
    for (const p of offloadedPaths(MANIFEST)) expect(existsSync(join(f.site, p))).toBe(true);
    expect(f.onBranch(SOURCE_PATH)).toBeUndefined();
  });

  test("a publish that fails puts every file back and leaves the manifest as the split wrote it", async () => {
    const f = fixture({ seed: false });
    const r = await offloadSearch(f.site, f.root, { origin: ORIGIN, log: () => {}, publish: (id, m, o) => publishRoute(id, m, { ...o, store: f.store }) });
    expect(r.state).toBe("kept");
    for (const p of offloadedPaths(MANIFEST)) expect(existsSync(join(f.site, p))).toBe(true);
    expect((JSON.parse(readFileSync(join(f.site, MANIFEST_PATH), "utf-8")) as SearchManifest).base).toBeUndefined();
  });
});
