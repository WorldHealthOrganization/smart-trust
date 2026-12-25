---
name: publication-engine
description: >
  The merge manager's publication sub-lane: while a swarm runs, the members
  never dispatch a site-publish, preview or paper build themselves; they send
  a publish request, and this lane dispatches the runs one at a time so no
  run cancels another, with main's publish always first. Says who holds the
  lane, what a request carries, the queue rules, what it reads, and what it
  reports. Use for "build a preview of my branch", "publish the site",
  "a preview cancelled main", "who dispatches site-publish", and before any
  dispatch of a workflow that writes the publish branch.
user_invocable: true
input: schemas/skills/shared/target.schema.json
output: schemas/skills/shared/change-set.schema.json
---

# Publication engine — a sub-lane of the merge manager

The publication engine is the session that holds the merge-steward lane
([`merge-manager-watcher`](merge-manager-watcher.md)) acting on one more
watched ref: the **publish branch** (`gh-pages`, or the layer's declared
publish target) and the workflow runs that write it. It is a sub-lane, not
a new role. The `merge-steward` role already names the publish branch as a
ref it can steward, and on a ref that several writers share and one consumer
reads serially, stewarding means **coalescing**: take the writes that arrive,
and run them one at a time in an order the steward decides. Like
[`lean-cache-manager`](lean-cache-manager.md) and
[`repo-cache-manager`](repo-cache-manager.md), it merges nothing.

**Not the publication manager.** The `publication-manager` role is a
person, accountable for what is live: it authorises a release and owns
[`publish-verification`](publish-verification.md). The publication engine
is an agent that only sequences workflow runs. It decides nothing about
what is published, and a publish-verification alert still goes to the
publication manager.

Why it exists (owner, 2026-12-15: "if there is a swarm, then swarm members
pass to publication/merge manager … to handle preview builds so no
conflict"). A site-publish workflow that puts main and every branch preview
in one concurrency group keeps one run going and **one** waiting. Every new
dispatch replaces the waiting run, and GitHub cancels it. A publish takes
about an hour, so with several sessions dispatching previews, the main
publish was cancelled twice in one afternoon and the previews cancelled each
other. Each dispatcher was right on its own; only one dispatcher can see the
whole queue.

## Who holds it

| Situation | Who dispatches publish runs |
|---|---|
| A swarm is running on the repository: a merge manager is announced for it ([`merge-manager-watcher`](merge-manager-watcher.md) §"Am I the active merge manager?") | **Only the publication engine.** By default the merge manager holds it |
| The merge manager hands the lane on, because the publish queue is busy or its own sweep is long | The session it names. It announces `publication engine: <session id>` to every sibling and the owner, and notes it on the coordination work item beside the `merge manager:` note |
| The publication engine stalls (no acknowledgement in about 30 minutes, or its session is inactive) | The lane falls back to the merge manager. It is not elected separately |
| One session alone on the repository, no swarm | That session, by the same rules: it looks before it dispatches (§"The queue rules", rule 2) |

A session started later finds the holder from the note, not from anybody's
memory.

## What counts as a publish run

A run of any workflow that writes the publish branch, or that shares a
concurrency group with one that does. Find them; never assume them. Read
each workflow under `.github/workflows/` (and the reusable workflow it
calls) for a `concurrency.group` and for a write to the publish branch. In a
harnessed repository these are at least:

- the site-publish caller (`site-publish.yml`, calling the tools layer's
  `folio-site-publish.yml`): main's publish on a push or dispatch, and a
  branch preview at `branches/<branch>/` on a dispatch from that branch;
- the feature-staging workflow, when it is dispatched by hand
  ([`feature-staging`](../../../skills/ui/ui-core/feature-staging.md)
  §"Agent-built previews": `verify_pr`, `build_type: full`, a cleanup);
- a paper or document PDF build that deploys to the publish branch.

A run that GitHub starts by itself, a push to main or a schedule, is not
dispatched by anyone. The lane still counts it, because it occupies the same
slots.

## The sibling's side: a publish request

A swarm member **never dispatches a publish run and never cancels one**. It
sends the publication engine a request instead, opening with the handoff
envelope of [`agent-handoff`](agent-handoff.md) §0:

```
publish: <owner/repo> <branch> <full head sha>
kind: preview | main | pdf
session: <claude.ai session URL>
build: preview | full
why: <one line: the PR, and what a reviewer looks at>
```

`kind: main` asks for main's publish after a merge, and only the merge
manager or the publication engine sends it in a swarm. A request for a
head that has moved since is replaced by the newer one; a sibling never
sends two requests for one branch.

While the request waits, the sibling's merge request reads, on line 4,
`preview queued: <time of the request>`
([`merge-manager-watcher`](merge-manager-watcher.md) §"The merge request: six
lines"). The merge manager does not send that request back for its missing
preview: the preview is its own lane's work.

## The queue rules

1. **Main first.** Main's publish, after a landing or when main has not
   published since its last merge, goes ahead of every preview. Never
   dispatch a preview while a main run is waiting in a group it shares.
2. **One waiting run per concurrency group.** Dispatch into a group only when
   nothing in it is waiting. A running run is fine; a waiting one is what a
   new dispatch cancels. Read the group live before each dispatch.
3. **One request per branch, at its newest head.** Several requests for one
   branch become one dispatch at the newest SHA asked for.
4. **A merged branch needs no preview.** When a PR lands, drop its queued
   preview: main's publish shows the change. Previews of the PRs in a batch
   that is about to land wait for main's publish rather than run before it.
5. **Never cancel a run that has started**, main's or a preview's. Never
   cancel main's publish at all, waiting or running. A preview that has not
   started may be cancelled only to make room for main, and is re-queued at
   the front of the previews.
6. **Order among previews**: the request whose merge request is already
   with the owner first, then P0 before the rest, then oldest request first.
7. **Watch for starvation.** A scheduled main publish that skips itself
   while a preview waits can leave main unpublished for hours. If main has
   not published since its last merge and the group is free, dispatch main
   now; do not wait for the schedule.

When the workflow gives main a concurrency group of its own, or gives each
branch its own preview group, rule 2 applies per group, and the lane may run
main and a preview side by side. The other rules stay.

## What it reads each time (live, never stored)

1. Each publish workflow's runs: queued, waiting, in progress, with branch,
   head SHA and the group they share. A waiting run is one that is
   `pending` or `waiting` behind a running one.
2. Main's last successful publish, and main's head: has every landing been
   published?
3. The open publish requests, from the lane's queue note on the coordination
   work item.

These readings are taken on the merge manager's sweep
([`merge-manager-watcher`](merge-manager-watcher.md) §"The sweep"), on a
publish request, and when a publish run finishes.

## What it reports

- `queued: <repo> <branch> <sha>, position <n>`, within about 10 minutes of
  a request;
- `dispatched: <repo> <branch> <sha>, run <id>` when the run starts;
- `live: <URL>` when the run has succeeded and the page is rendered for that
  SHA ([`publish-verification`](publish-verification.md)), or
  `back: <branch> <reason>` when it failed or was dropped (rule 4 gives
  `back: merged, main's publish shows it`).

After a main publish, the owner gets one line in the merge manager's landing
report: what is live, and at which SHA.

## Safety (STRICT)

- A swarm member never dispatches or cancels a publish run. This includes a
  "quick" re-run of its own preview.
- Never cancel a run that has started; never cancel main's publish.
- Never delete or force-push the publish branch, and never remove a preview
  except as [`deletion-requires-confirmation`](../../../skills/conduct/conduct-core/deletion-requires-confirmation.md)
  allows.
- No repository secrets are added or used.
- Never merge; merges follow [`merge-manager-watcher`](merge-manager-watcher.md).

## What this does not do yet

- No tool reads the publish queue. `merge:watch` should list each publish
  workflow's waiting and running runs by group, and main's last published
  SHA, so the sweep reads them in one call.
- Nothing stops a dispatch at the source. A guard in the site-publish
  caller that refuses a preview dispatch while main is waiting would make
  rule 1 hold even for an agent that never read this skill.
- The shared concurrency group is the root cause. A separate group for main,
  and per-branch groups for previews, live in the tools layer's
  `folio-site-publish.yml`; until they land, the queue rules carry the whole
  load.
