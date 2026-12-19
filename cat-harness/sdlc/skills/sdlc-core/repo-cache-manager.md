---
name: repo-cache-manager
description: >
  The merge manager's sub-lane for every repository cache other than Lean:
  LaTeX/PDF build caches, FHIR AST branches, generated-artefact and render
  caches, CI step caches. Says what it owns, how it finds each cache, when it
  refreshes one after a merge, how it reads drift in a cache's inputs, and
  what it watches for the merge manager. Use for "the PDF cache is stale",
  "the build restored nothing", "who refreshes this cache", and when adding a
  new cache to a folio.
user_invocable: true
satisfies:
  - "req:agent-workflow#caches-kept-by-merge-manager"
  - "req:agent-workflow#shared-sibling-caches"
input: schemas/skills/shared/target.schema.json
output: schemas/skills/shared/change-set.schema.json
---

# Repository cache manager — the other caches, one lane

The repository cache manager is the merge manager acting on each cache a
folio declares, the way [`lean-cache-manager`](lean-cache-manager.md) acts on
the Lake cache. One session, the merge manager, holds all of these lanes, so
a cache refresh is sequenced with the merge that made it stale. The pattern
each cache follows is
[`compiled-artefact-cache`](../../../skills/process/process-core/compiled-artefact-cache.md)
(branch storage, three-valued validity, the exit codes, the contribute
guards). CI step caches follow [`cache-first-ci`](cache-first-ci.md).

## Find the caches; never assume them

A cache exists if the folio declares it: a directory's `storage` in
`cat-harness.json`, a cache-family resolver script, or a `cached-step` key.
List them at the start of the lane and on any PR that changes a declaration.
A cache found only by its branch name is reported as undeclared, not used.

| Kind | Typical storage | Refreshed after | Inputs that key it |
|---|---|---|---|
| LaTeX / PDF build | a branch or Actions cache holding `.aux`, `.bbl`, `.toc`, figures and the last PDF | a merge that touches `.tex`, `.bib`, figures, the class or the build script | engine version, class and package versions, source revision |
| FHIR AST | `fhir-ast/<ig-package-id>` | an IG source merge | Publisher version, source revision, input digest |
| Generated artefacts (JSON-LD, indexes, renders) | the generator's own output, or a cache branch | the `post-merge-regen` run | generator version, inputs |
| CI step caches | the `cached-step` primitive | never by hand | the derived key |

## On each merge-manager sweep

1. **After a merge** that touches a cache's inputs, refresh that cache from
   main's new head with the cache's own `contribute` verb (guards on). Note
   the cache head and the main SHA in the sweep note.
2. **Drift**: for each declared cache, read its validity against main.
   `stale-inputs` means refresh or reseed; `cannot-tell` is never a pass.
3. **A sibling reports a miss** (a restore that found nothing, or a build
   that ran cold): reproduce from a clean clone. A real miss is refreshed
   here. A key that missed an input is a bug in the key: open a PR to the
   key, per [`cache-first-ci`](cache-first-ci.md) §"The key is DERIVED".
4. **Budget**: when a cache store nears its budget, evict by the cache's
   own policy, never by deleting a branch that a resolver still names.

## Shared host caches, zero-copy intake, and fetch discipline across sibling worktrees (`STRICT`)

In multi-agent worktree swarms (`N = 4..16` siblings on one host), independent
`N × 400 MB` `node_modules` or platform-layer unpacks, multi-gigabyte PDF or
dataset copies inside per-agent `scratch/`, and unscoped `git fetch origin`
calls exhaust root disk (`ENOSPC`, `0` bytes free) and thrash host I/O
([`req:agent-workflow#shared-sibling-caches`](../../../skills/requirements/agent-workflow.json),
[`swarm-management`](swarm-management.md) §"Shared sibling cache architecture").
Enforce shared read-mostly host caches across every sibling worktree:

- **JS/TS toolchains & platform layer mounts (`node_modules`, `cat-mount`):**
  Symlink `node_modules` across worktrees sharing an identical lockfile
  (`bun.lock` / `package-lock.json`), and pass `CAT_NO_REMOUNT=1` once
  `index.lock.json` is mounted so siblings share `~/.cache/cat-mount`
  read-only.
- **LaTeX / Tectonic & zero-copy document/dataset intake caches:**
  Share precompiled LaTeX `.fmt` and font caches across siblings. When
  ingesting large PDFs, scans, or datasets, stage inputs via `0`-byte symlinks
  (never file copies in `scratch/`) and slice or process one item at a time
  (`garbage=4, deflate=True`), deleting transient slices immediately after
  promotion.
- **Refspec-scoped Git fetch discipline in shared-object worktrees:**
  Always run `git fetch origin +refs/heads/main:refs/remotes/origin/main`
  (never bare `git fetch origin` or local `gh-pages` fetches that pull
  hundreds of thousands of site/PDF blobs into `.git/objects/pack`), and
  periodically prune orphaned `.git/objects/pack/tmp_pack_*` files left by
  interrupted fetches.

## Pre-merge versus post-merge

Caches never gate a merge. The only red pre-merge gate is the KG JSON-LD
publication check (`req:agent-workflow` `never-self-merge`). A PDF that will
not build, a stale render, or a cold cache found after a merge is fixed
forward: the merge manager dispatches a fixer
([`merge-manager-watcher`](merge-manager-watcher.md) §"Red mains and failing
runs").

## Safety (STRICT)

- Never force-push or delete a cache branch; reseed under a new name and
  move the resolver in a PR.
- Contribute only from main's head after a merge, never from a PR head.
- No repository secrets are added or used for any cache.
- Never merge; merges follow [`merge-manager-watcher`](merge-manager-watcher.md).

## Adding a new cache

A new cache is a PR that declares it (storage, resolver, keyed inputs, the
contribute guards) and adds a row to the table above. Until it is declared,
nobody restores from it.

## Shallow worktrees, refspec fetches, scratch traps, and state-branch pushes (STRICT)

In shallow or multi-worktree checkouts, three git and filesystem mistakes
exhaust root disk (`ENOSPC`) or corrupt branch pushes
(`req:agent-workflow#shallow-refspec-and-scratch-hygiene`):

- **`git worktree add` (never bare `git clone --shared`) for local builds and
  site publishes:** `git clone --shared` omits `.git/shallow`, causing any
  subsequent fetch or push in the shared clone to unshallow full repository
  history into multi-gigabyte packfiles. Create temporary build, publish, or
  ratchet checkouts with `git -C "$REPO" worktree add` (or copy `.git/shallow`
  before fetching).
- **Explicit `--no-tags` refspecs with braced `zsh` variables:** fetch only the
  needed branch via
  `git fetch -q --no-tags origin "+refs/heads/${branch}:refs/remotes/origin/${branch}"`.
  Always brace `"${branch}:refs/..."` — unbraced `"$branch:refs/..."` in `zsh`
  interprets `:r` as a history/path root modifier and mangles the refspec.
- **`EXIT`-trapped `/tmp` and `$TMPDIR` scratch directories:** wrap every
  temporary build, site-publish, overlay, or ratchet directory in
  `trap 'rm -rf "$SCRATCH"; git -C "$REPO" worktree prune' EXIT` so interrupted
  runs never leak multi-gigabyte directories on `/`.
- **`beans` state-branch worktree pushes:** when staging and pushing updates on
  a `cat/cat-harness/beans` worktree containing UTF-8 punctuation (such as
  em-dashes in filenames), pass `-c core.quotePath=false`, stage modifications
  and deletions with `git -C "$WT" add -u` (plus explicit new paths), rebase
  cleanly onto `origin/cat/cat-harness/beans`, and push explicitly via
  `git -C "$WT" push origin HEAD:refs/heads/cat/cat-harness/beans`.
