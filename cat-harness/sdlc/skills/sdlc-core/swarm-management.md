---
name: swarm-management
description: >
  Decide whether to run parallel agents at all, and if so how many, at which
  model level, against which decomposition. Read BEFORE dispatching more than
  one background agent — a swarm spends the author's tokens and the decision
  is theirs.
consulted: true
satisfies:
  - "req:agent-workflow#foreground-nonblocking-delegation"
  - "req:agent-workflow#research-niche-continuity-and-cross-fertilization"
  - "req:agent-workflow#shared-sibling-caches"
input: https://litlfred.github.io/bootstrap/v0/schemas/skills/shared/message.schema.json
output: https://litlfred.github.io/bootstrap/v0/schemas/skills/shared/message.schema.json
---

# Swarm management

A swarm is several agents working one goal in parallel. It is the most
expensive tool available and the easiest to reach for, so the first section is
about not using one.

## Ask first — always

**Never start a swarm without explicit permission for that swarm.** It costs
the author's tokens, and the cost is not obvious from the outside: a six-agent
fan-out against a large corpus can spend more in ten minutes than a day of
ordinary work.

Permission is **per swarm**, not standing. "Yes, swarm it" for one task does
not authorise the next one. When you ask, give the author the three numbers
they need to answer: **how many agents, at which model level, and roughly what
it will cost** relative to doing it serially.

**"Not standing" is the agent's constraint, not the owner's.** An agent may
never treat one permission as covering the next swarm. The *owner* may
nevertheless decide in advance that a session or a process run has this gate,
and that decision is theirs to make — it is the same person answering the same
question, earlier. That is a `swarm-spawn` **waiver**, and it is bounded on
exactly the three numbers you would otherwise have asked for: a grant for three
Haiku agents is not a grant for thirty Opus ones, and a scope that does not
plainly cover the swarm in front of you does not cover it.

Acting under one, name it in the turn report and quote its words — a waived
swarm is an announced swarm. And a waiver removes the **asking**, never the
sizing, the decomposition or the stopping condition below.
[`confirmation-waiver.md`](../../../skills/conduct/conduct-core/confirmation-waiver.md).


## First ask whether you need one

| situation | do this instead |
|---|---|
| The work is one file at a time | Serial. A swarm cannot make one edit faster. |
| The parts share state | Serial. Parallel writers to one file is a merge problem you are creating on purpose. |
| You have not decomposed it yet | **Decompose first.** A swarm against an undecomposed task produces N agents discovering the same thing. |
| Two or three independent parts | **Sub-beans, run sequentially.** Most "parallel" work is really "ordered work I have not ordered yet". |
| Many genuinely independent parts, each reading a different corpus slice | A swarm is justified — continue below. |

**The decomposition is the work.** If you cannot write down N independent
units with non-overlapping inputs and separate outputs, you do not have a swarm
shape; you have a task you have not understood yet.

## Sizing

| dimension | guidance |
|---|---|
| **size** | Start at 3. Go above 6 only when the corpus slices are genuinely disjoint and each unit is substantial. Beyond ~10 the coordination cost and the token cost both grow faster than the throughput. |
| **model level** | Match the *hardest* judgement in the unit, not the average. A sweep that only classifies runs small; anything making a call a human would argue with runs large. Mixed swarms are fine and usually right: small workers, one large reviewer. For tasks with uncertain difficulty, use dynamic temporal routing (§"Cost-aware dynamic routing") rather than statically over-allocating frontier models. |
| **CPU / concurrency** | Bounded by what the box can actually run (`req:agent-workflow#shared-sibling-caches`). Measure `hw.ncpu` / `nproc` and physical RAM before spawning or waking siblings, and cap concurrent heavy local workers (Lean compilation, OCR/Tesseract, Bun site builds, high-precision numeric sweeps) strictly to `min(floor(N_cores / 2), floor(RAM_GB / 6))` (for example `<= 3–4` active heavy workers on an `8`-core / `24-GB` host, since each `lean` process consumes `1.8–2.6 GB` RSS). Stagger wakeups after a quota reset or pause rather than reviving 15 workers simultaneously, and require explicit `--jobs 1` (`-j 1`) + `LEAN_NUM_THREADS=1` on every worker sweep. |
| **wall-clock** | Give each unit a bound. An unbounded unit in a swarm is an unbounded swarm. |

## Cost-aware dynamic routing (SWE-Router / 2607.00053v1)

Model choice dominates a swarm's token cost, and only a minority of software
engineering subtasks need a frontier model. SWE-Router
([`arxiv-2607.00053v1`](https://arxiv.org/abs/2607.00053v1)) routes on
the agent's partial trajectory rather than the task description alone: a
description cannot tell a one-line fix from a multi-module refactor, but the
first few exploratory turns (grep, reading the tree, reproducing a failure)
can.

1. **Explore cheap.** Assign the subtask to a compact model $m_1$ for a small
   budget of $K$ steps ($K=3$ is the reported sweet spot).
2. **Judge the trajectory.** A value estimator reads the first $K$ turns and
   predicts whether $m_1$ has localised the problem and will solve it.
3. **Continue or escalate.** At or above a cost-adjusted threshold
   $\lambda''$, let $m_1$ finish; below it, escalate to the frontier model
   $m_2$.

**Escalate cleanly:** restart $m_2$ from the original specification, never
from $m_1$'s partial trajectory, which biases $m_2$ toward $m_1$'s false
assumptions. Raising $\lambda''$ trades capability for cost (the paper
reports large savings with most of frontier performance retained).

### When does a swarm need a frontier model?

Apply this matrix when assigning models across swarm sub-beans:

| Task characteristics | Trajectory signals ($T_{\le K}$) | Routing decision |
|---|---|---|
| Repetitive scaffolding, single-file edits, straightforward grep/tests | Clean reproduction in $\le K$ turns, clear localization | **Compact / lightweight worker ($m_1$)** |
| Ambiguous bug description, initially unknown scope | $m_1$ localizes exact file and passes reproducing test in $K$ steps | **Continue with $m_1$** |
| Multi-file architectural refactor, deep semantic reasoning | $m_1$ thrashes in search, fails to reproduce, or loops across modules | **Escalate cleanly to frontier model ($m_2$)** |
| High-stakes adjudication, cross-agent review, security invariant checks | N/A (inherently high-complexity judgement) | **Frontier model ($m_2$) from step 0** |

## Bind a parent Swarm Work Item, then decompose into sub-beans

Starting a swarm is itself a **parent Swarm Work Item** (`--type epic` or `--type milestone` in `beans`, parameterized over any goal — for example, a `'Stability'` epic for repository stabilization and merge draining, a proof-closure epic, a graph-detangling epic, a literature-audit epic, or an outreach epic). Before launching workers (`Task_InitOrClaimSwarmEpic` in [`sdlc/processes/swarm-dispatch-and-monitor.bpmn`](../../processes/swarm-dispatch-and-monitor.bpmn)), check `beans` before creating, claim or resume the parent Swarm Work Item, and record:

- **Measurable Acceptance Criteria / End State (`EC-1..EC-k`):** explicit exit gates defining when the swarm is done;
- **Structured child queues:** `completed`, `active`, `queued` (ready unblocked sub-beans and PR waves), and `idle-backlog` (right-scoped, non-compute-heavy items for workers waiting on single-core builds/solvers);
- **User-selected status reporting mode (`on-demand` vs `periodic`):** whether the standardized two-table status report ([`swarm-monitor`](swarm-monitor.md) §3) runs only `on-demand` when requested (plus milestone closures) or also on a `periodic` timer;
- **Handover report (strategic) and sibling work items:** the manager keeps a handover report current, alongside or inside the status report, and tells every sibling to keep its own work item and handover section current, routinely, because any session may stall and agents outside the session can only read documents ([`swarm-monitor`](swarm-monitor.md) §1, `req:agent-workflow#swarm-manager-handover`);
- **Cold-Start Handover Runbook:** refreshed and pushed to `cat/cat-harness/beans` on every check-in via [`swarm-epic-sync`](../../tools/swarm-epic-sync/swarm-epic-sync.json) so any successor coordinator or merge steward can take over in `< 60 s` if this session stalls.

One worker unit, one child sub-bean, with:

- a **disjoint input slice** stated explicitly — which files, which blocks;
- a **separate output** — its own file, its own findings list, its own branch
  if it writes;
- the **parent Swarm Work Item** recorded, so the work rolls up;
- the **[`interaction-modality`](../../../skills/conduct/conduct-core/interaction-modality.md)
  contract** included in every worker's brief (and passed on to any subagent a
  worker spawns): a worker with a direct chat surface presents the full question
  in chat first (≤ 4 options, recommended option first and marked
  `(Recommended)`, stated default on silence) followed immediately by the
  tappable card (`AskUserQuestion`, `request_decision`, `ask_question`, or
  `post_widget`), never asking the owner in prose alone and never asking the
  owner to type; a background worker or a sibling beside a live discussion
  returns any owner question to the coordinator in the
  [`hand-back-to-discussion`](../../../skills/conduct/conduct-core/hand-back-to-discussion.md)
  schema format.

This is what `bean-blocking.md` means by preferring sub-beans: the same
decomposition that avoids a spurious block is the one a swarm needs.

## Mandatory fresh-context sibling launch briefing (STRICT)

Every briefing names the swarm manager (the session holding the parent Swarm Work Item) and the merge steward, and tells the sibling to coordinate with them; see [`swarm-monitor`](swarm-monitor.md) §"Find the swarm manager, or be it".

Every spawned subagent or sibling worker starts with a **blank conversation context** (`Task_DispatchWorker` and `Mon_Refill` in [`sdlc/processes/swarm-dispatch-and-monitor.bpmn`](../../processes/swarm-dispatch-and-monitor.bpmn)). Assuming a worker already knows which harness processes or repo-local workflows apply causes predictable failures (uncached builds from scratch, passive sleep loops during single-core compute, self-merging onto `main`, or leaking internal IDs into reader-facing prose). Every Swarm Manager MUST open every worker's launch prompt, and every message to a sibling or merge-manager session, with the **handoff envelope** of [`agent-handoff`](agent-handoff.md) §0 (PROCESS / TASK, YOUR ROLE, MY ROLE with session id and reply route), and embed the canonical **Process & Skill Launch Block** from [`dispatch-agent`](dispatch-agent.md) §1b into every worker's launch prompt:

- **When spawning a Merge Steward (`merge-manager` / [`dispatch-agent`](dispatch-agent.md) §1b Template A):** explicitly require reading target-repo `AGENTS.md` + `.claude/skills/local/*.md` first, `beans show <epic-id>`, [`merge-manager-watcher`](merge-manager-watcher.md) (`Process_MergeManagerWatch` + `swarm-epic-sync` handover refresh every sweep), [`merge-queue`](merge-queue.md) (`Process_MergeTrain` for `>= 2` ready PRs in **any** repo — CI train or local `merge-train/<base>-<n>` `4–8` PR stack using `merge:overlap` on `authoredPaths`, single regen + single `Task_LocalGates` run, and `Process_MergeRefusal` culprit-only hand-back), [`merge-to-main`](merge-to-main.md) (`Process_MergeToMain` + `verify-merge-replay`, never `--delete-branch`), [`merge-conflict-patterns`](merge-conflict-patterns.md), and [`swarm-monitor`](swarm-monitor.md).
- **When spawning ANY Authoring / Proof / Prose / Compute Sibling ([`dispatch-agent`](dispatch-agent.md) §1b Template B):** explicitly require reading (a) target-repo `.claude/skills/local/*.md` & `AGENTS.md` FIRST, (b) [`continual-progress`](../../../skills/conduct/conduct-core/continual-progress.md) (early draft PR, continuous push, zero unticked `- [ ]` at ready), (c) [`integration-watcher/idle-backlog.md`](integration-watcher/idle-backlog.md) & `work-plan/skills/work-plan/idle-backlog.md` (opt-in `cat-harness.work-plan` — pull non-compute-heavy `idle-backlog` work items while waiting on single-core compute; zero passive sleep timers, zero `git checkout` mid-build), (d) [`merge-request.bpmn`](../../processes/merge-request.bpmn) & [`merge-queue`](merge-queue.md) §"Handing a PR to the queue — the sibling session's side" (**never self-merge**; apply `ready-to-merge` / `needs-repin`, post signed `ready: <full 40-hex head sha>`, and send the six-line merge request to the active `merge-steward`), and (e) [`interaction-modality`](../../../skills/conduct/conduct-core/interaction-modality.md), [`hand-back-to-discussion`](../../../skills/conduct/conduct-core/hand-back-to-discussion.md), [`one-voice-style-guide`](../../../skills/authoring/authoring-core/one-voice-style-guide.md), and repo-specific path/branch fences.

## Swarm lanes: research, merge, caches, publication engine (owner, 2026-11-27; publication engine 2026-12-15)

A swarm has four standing lanes besides its workers. Each is a skill:

- **Research manager** ([`research-manager`](research-manager.md)): when the
  goal has more than one way forward, every alternative goes on a
  `New research path` card with cost, risk and commitment and one
  recommended; a prioritisation picks what is pursued; each chosen path gets
  a work item and a sibling; rejected paths are recorded in the work item. Stalled
  children are prodded; children paused on a usage limit are reported, not
  prodded.
- **Merge manager** ([`merge-manager-watcher`](merge-manager-watcher.md)
  §"Operating rules (owner, 2026-11-27)"): siblings send PR number and full
  head SHA and never self-merge; the KG JSON-LD publication check is the only
  red pre-merge gate and all other QA runs after the merge; merges run under
  time-boxed merge grants, and a repository outside a grant needs the
  owner's card.
- **Cache managers**, sub-lanes of the merge manager:
  [`lean-cache-manager`](lean-cache-manager.md) (Lake cache branch and
  overlays, direct Lean verification for threads without Lean, toolchain
  and Mathlib pin drift) and [`repo-cache-manager`](repo-cache-manager.md)
  (LaTeX/PDF, FHIR AST, generated-artefact caches).
- **Publication engine**, a sub-lane of the merge manager
  ([`publication-engine`](publication-engine.md)): workers never dispatch
  or cancel a site-publish, preview or PDF run. They send a `publish:`
  request, and the lane dispatches one waiting run per concurrency group,
  main's publish first, so no dispatch cancels another.

- **Other swarm managers:** when more than one swarm manager is active, they agree work lanes through their handover or swarm-management documents and re-read each other's on every restart ([`swarm-monitor`](swarm-monitor.md) §1).

Every worker brief also carries: questions only on cards, work items as the
tracker, publish and preview runs only through the publication engine, no
repository secrets, no second non-constructive axiom, and no
unverified external report used as a source (`req:agent-workflow`,
`req:content-lifecycle`).

## Shared sibling cache architecture (`< 50 MB` per-sibling overlay, `STRICT`)

In multi-agent worktree swarms (`N = 4..16` siblings on one host), independent
per-sibling cache restores (`N × 5–8 GB` Lean `.lake` / Mathlib unpacks,
`N × 400 MB` `node_modules` / platform mounts, or multi-gigabyte PDF copies in
`scratch/`) exhaust root disk (`ENOSPC`, `0` bytes free) and thrash host I/O
([`req:agent-workflow#shared-sibling-caches`](../../../skills/requirements/agent-workflow.json)).
Every host-local worktree swarm MUST enforce a **single read-mostly base cache
plus tiny per-sibling overlay (`< 50 MB`)** across all toolchains:

- **Lean 4 / Mathlib (`.lake` & `.olean`s — [`lean-cache-manager`](lean-cache-manager.md) §5):**
  - Seed or restore **once** in the canonical primary checkout
    (`<primary>/.lake` and `<primary>/folio/<paper>/lean/.lake`), managed
    solely by the Coordinator or the `lean-cache-manager` sub-lane of the Merge
    Steward.
  - Symlink `<worktree>/.lake` and `<worktree>/folio/<paper>/lean/.lake` across
    all sibling worktrees (`ws1..wsN`) to that single shared directory, and
    prune unused `.ir/`, `.c`, `.o`, and `.ilean` build intermediates on
    disk-constrained hosts.
  - Siblings compile modified or new modules strictly into a tiny per-sibling
    `-o` shadow/overlay directory (`< 50 MB`, for example
    `/tmp/lean-ovl-<slot>`) placed first on `LEAN_PATH` ahead of the shared
    symlinked `.lake`, and `rm -rf` the overlay immediately after verification.
  - **Hard ban:** Siblings MUST NEVER run `lake build` or unpack private
    multi-gigabyte `leantar` (`~/.cache/mathlib/*.ltar`) or `lake-oleans.tgz`
    archives into per-agent `scratch/` or `/tmp/`. If a missing base `.olean`
    cone is ever needed, promote it once via same-filesystem hardlinks
    (`os.link` / `cp -al`, `0` duplicate disk blocks) into the shared `.lake`.
- **JS/TS toolchains & platform layer mounts (`node_modules`, `cat-mount` — [`repo-cache-manager`](repo-cache-manager.md)):**
  - Symlink `node_modules` across worktrees sharing an identical lockfile
    (`bun.lock` / `package-lock.json`) and pass `CAT_NO_REMOUNT=1` once
    `index.lock.json` is mounted so siblings share `~/.cache/cat-mount`
    read-only.
- **LaTeX / Tectonic / document & dataset intake caches ([`repo-cache-manager`](repo-cache-manager.md)):**
  - Share precompiled LaTeX `.fmt` and font caches across siblings; when
    ingesting large PDFs/scans or datasets, stage inputs via `0`-byte symlinks
    (never file copies) and slice/process one item at a time
    (`garbage=4, deflate=True`), deleting transient slices immediately after
    promotion.
- **Git fetch discipline in shared-object worktrees:**
  - Always use refspec-scoped
    `git fetch origin +refs/heads/main:refs/remotes/origin/main` (never bare
    `git fetch origin` or local `gh-pages` fetches that pull hundreds of
    thousands of site/PDF blobs into `.git/objects/pack`), and periodically
    prune orphaned `tmp_pack_*` files if a fetch is interrupted.
- **Hardware-bounded active worker cap & staggered wakeups (`STRICT`):**
  - Measure host cores (`sysctl -n hw.ncpu` / `nproc`) and physical RAM before
    spawning or waking siblings, and cap concurrent heavy local workers (Lean,
    OCR/Tesseract, Bun site builds, high-precision numeric sweeps) strictly to
    `min(floor(N_cores / 2), floor(RAM_GB / 6))` (for example `<= 3–4` active
    heavy workers on an `8`-core / `24-GB` host, where each `lean` process
    takes `1.8–2.6 GB` RSS). Stagger post-pause or post-quota wakeups rather
    than reviving 15 workers simultaneously.
  - **Mandatory `--jobs 1` (`-j 1`) + `LEAN_NUM_THREADS=1`:** Explicitly forbid
    multi-job Lean or build sweeps (a 4-worker sweep default allocates
    `~9.5 GB` RSS from a single agent); every sibling passes `--jobs 1` / `-j 1`
    with `LEAN_NUM_THREADS=1` and `nice -n 15`.
- **Swarm Monitor §4a enforcement & `429` orphan-subprocess reaping ([`swarm-monitor`](swarm-monitor.md) §4a):**
  - Every monitor sweep checks `df -h /` AND per-sibling `scratch/` +
    `/tmp/lean-ovl-*` sizes (`du -sh`); any sibling `scratch/` exceeding
    `250 MB` triggers immediate `os.link` hardlink-promotion of reusable
    `.olean`s into the shared cache followed by cleanup.
  - When a subagent stops on `HTTP 429 RESOURCE_EXHAUSTED` or timeout, its
    detached child processes (`lean`, `tesseract`, `bun`, `python3`) continue
    running unattended and can push host load above `50`; `swarm-monitor` MUST
    reap orphaned subprocesses belonging to `errored`, `stopped`, or
    quota-paused worker worktrees on every sweep before waking replacements.

## Foreground non-blocking delegation & research-agent niche continuity (`STRICT`)

Two orchestration rules govern every discussion coordinator and research queue
([`sdlc/processes/research-delegation-and-niche-routing.bpmn`](../../processes/research-delegation-and-niche-routing.bpmn),
`Process_ResearchDelegationAndNicheRouting`):

### 1. Foreground non-blocking discussion (`> ~15–20 s`)

Even during interactive foreground discussion, **never block the foreground turn
on any multi-step lookup, proof check, corpus sweep, or analysis exceeding
`~15–20 s`** ([`req:agent-workflow#foreground-nonblocking-delegation`](../../../skills/requirements/agent-workflow.json),
[`turn-reporting`](turn-reporting.md)). Dispatch a background research or
analysis agent immediately so the foreground turn returns at once and stays open
for user input. In that immediate dispatch reply, state:

- **(a) What is being investigated** in the background (scope, files/sources, and target specialist);
- **(b) Expected duration (ETA)**;
- **(c) Potential outcomes and their implications** for the design, proof, or work plan; and
- **(d) Any upfront clarification card** (`🟡` + full chat mirror followed by the tappable card per [`interaction-modality`](../../../skills/conduct/conduct-core/interaction-modality.md)), then update the user promptly as soon as the agent reports back.

### 2. Deep niche continuity & deliberate cross-fertilization

When maintaining a queue or pool of active research agents
([`req:agent-workflow#research-niche-continuity-and-cross-fertilization`](../../../skills/requirements/agent-workflow.json),
[`research-manager`](research-manager.md)):

- **Keep research agents specialized by deep niche.** Rather than spawning cold
  one-off agents for every follow-up question, keep active research agents alive
  within deep mathematical or technical niches so each specialist accumulates
  domain vocabulary, theorem and lemma inventory, ingested corpus locators, and
  negative-result memory. Route related follow-up questions in that domain to
  the **same** niche specialist (`SendMessage` / resuming that specialist's
  thread).
- **Fan out deliberate cross-fertilization queries across interfaces.** When a
  user question or an agent's finding hints at a bridge between niches (for
  example, hyperbolic tessellations and geodesic flows $\leftrightarrow$ twisted
  torsion determinants and Stokes factors $\leftrightarrow$ non-commutative
  fluid transport), dispatch the bridging question to **multiple** niche
  specialists in parallel so independent domain perspectives test whether a
  concrete theorem or structural connection emerges, then synthesize agreements,
  dictionary translations, and tensions for the user.
- **Ground every topic in the Knowledge Graph.** Every research agent executes
  [`evidence-gathering-and-provenance`](../../../skills/authoring/authoring-core/evidence-gathering-and-provenance.md)
  (`Process_EvidenceGatheringAndProvenance`): decomposing topic areas,
  shortlisting needed papers and datasets, querying accessible scholarly and
  data APIs (Crossref/DOI, arXiv, PubMed, InspireHEP, OpenAlex, Semantic
  Scholar, Google Scholar), ingesting into declared KG subgraphs, assessing
  relevancy and claim boundaries, and recording authoring provenance notes and
  formal citations.

## While it runs

- **Run the [`swarm-monitor`](swarm-monitor.md) companion loop and handover sync (`STRICT`).** Whenever two or more background workers run, supervise them through `Process_SwarmDispatchAndMonitor` ([`sdlc/processes/swarm-dispatch-and-monitor.bpmn`](../../processes/swarm-dispatch-and-monitor.bpmn)) and `Process_SwarmMonitorSweep` ([`sdlc/processes/swarm-dispatch-and-monitor-sweep.bpmn`](../../processes/swarm-dispatch-and-monitor-sweep.bpmn)) on event-driven wakeups plus a `2–4 min` fallback timer (never busy-polling). Refresh and push the parent Swarm Work Item's Cold-Start Handover Runbook (`swarm-epic-sync`) on every routine check-in — even when chat reporting is set to quiet `on-demand` mode.
- **Keep compute-bound workers productive on non-heavy `idle-backlog` (`Task_AssignIdleComputeBacklog`).** When a worker waits on a single-core build, solver, or CI run and host headroom forbids another heavy job, assign a right-scoped, non-compute-heavy `idle-backlog` item in a separate worktree (never running `git checkout` inside the active build's worktree).
- **Do not block on the swarm — route verified PRs through [`merge-manager-watcher`](merge-manager-watcher.md), [`merge-queue`](merge-queue.md) (`Process_MergeTrain`), and [`merge-to-main`](merge-to-main.md) (`Process_MergeToMain`).** The parent Swarm Work Item stays in progress in the shared `beans` store (never in a private coordinator scratchpad); as workers complete and pass independent verification, hand six-line merge requests (`ready-to-merge` / `needs-repin`) to the merge steward so ready non-content PRs batch through `merge-train` (`merge:overlap` + `merge:train`) and land via `merge:guard` pinned to the 40-hex head SHA while freed worker slots are refilled from `queued` child items until `EC-1..EC-k` are satisfied.
- **One writer per file.** Two agents editing one file is not parallelism; isolate mutating workers in separate git worktrees.
- **Monitor total memory + compressed/swap footprint and disk headroom, not `ps -o rss` alone.** Compressed and swapped pages (`top -l 1 -o mem -stats pid,command,mem,cmprs` on macOS, `VmSwap` + `VmRSS` on Linux, alongside `df -h /`) expose runaway subprocess leaks that resident set size hides until root disk hits `ENOSPC` ([`swarm-monitor`](swarm-monitor.md) §4a).
- **Report with the standardized Two-Table Swarm Status Report (`on-demand` or `periodic`, [`swarm-monitor`](swarm-monitor.md) §3).** Report the initial fan-out (worker count, model tiers, exit criteria `EC-1..EC-k`, and `on-demand` vs `periodic` reporting mode) so the author sees what their tokens bought, and make every status report self-contained: ban bare worker codes (`W2`), bare PR ranges (`#104..#109`), and unglossed work-item IDs, and present both Table 1 (Live Repository Queue Scoreboard) and Table 2 (Full Multi-Track End-State, Queue & Worker Status Table).

## Stopping

Stop early when the first two units disagree about something structural: the
decomposition was wrong, and the rest will reproduce the disagreement at full
price. The Andon-cord conditions below list the other stop signals.

## Adaptive reasoning routing and Andon-cord stopping (TCAndon-Router / 2601.04544v1)

TCAndon-Router ([`arxiv-2601.04544v1`](https://arxiv.org/abs/2601.04544v1))
refines two assumptions: **uniform model allocation** and **run-to-completion
fan-out**.

### 1. Adaptive reasoning routing: difficulty-matched depth

Uniform model tiers waste tokens on trivial slices and starve ambiguous ones.

| task regime | swarm strategy |
|---|---|
| **Consultation / extraction** — direct lookups, syntax transforms, single-file edits; one agent's domain | a single worker on a small tier. Do not swarm. |
| **Troubleshooting / diagnosis** — cross-cutting bugs, root-cause analysis; several domains | a small parallel subset of domain experts on a heavy tier, plus a **Refining Agent** |

- **Reason before allocating:** before spawning workers, state why each worker
  and model tier is needed.
- **No uniform budget:** light models with shallow reasoning for deterministic
  checks; deep reasoning or frontier models only for units with genuine
  ambiguity.
- **Controlled candidate subset:** where sub-tasks overlap, dispatch only the
  small relevant subset (typically 1 to 3 workers), never an unconstrained
  fan-out.
- **Refining synthesis:** route overlapping partial answers to one Refining
  Agent (reviewer) that compares, deduplicates and resolves contradictions
  into a single verdict.

### 2. Andon-cord stopping: early termination on defect signals

Any participant may halt the swarm when an abnormality is detected, rather
than run it to completion at $N\times$ the cost of serial work.

**Kill the running subagents and halt the swarm when:**
- **Structural divergence:** the first two completed units produce
  incompatible interfaces, conflicting schema assumptions, or contradictory
  readings of the brief.
- **Out-of-scope / missing prerequisites:** an early worker finds that
  required context, APIs or files do not exist or are underspecified. Stop and
  clarify with the user rather than let the remaining agents invent inputs.
- **Reasoning loop / drift:** a worker deliberates in circles, retries without
  progress, or its rationale does not match its tool actions. Terminate it
  early rather than waiting for a timeout.
- **Deadlock or shared-state collision:** workers wait on each other's
  outputs or attempt conflicting branch updates.

## Agentic SE literature synthesis & cross-paper methodology

For the comprehensive cross-cutting synthesis, epistemic partition (Measured vs. Recommended vs. Claimed), and bidirectional adversarial analysis across all five foundation papers (He et al., SWE-Debate, SWE-Router, TCAndon-Router, CodeAgent), see:
- `research/methodologies/agentic-se-literature-synthesis.md` (opt-in `cat-harness.research`)

## Known gaps

There is no mechanical daemon in this repo that enforces the sizing caps above,
no hard per-unit wall-clock kill timer, and no pre-spawn token cost calculator
to show the author when asking, so those bounds are still applied by the
coordinating agent. Once a swarm is approved, [`dispatch-agent`](dispatch-agent.md)
governs worker briefs and `⟦PROGRESS⟧` telemetry, [`swarm-monitor`](swarm-monitor.md)
governs the reactive supervision loop, compressed/swap resource checks, slot
refill, and human-consumable scoreboard/milestone reporting, and
[`sdlc/processes/swarm-dispatch-and-monitor.bpmn`](../../processes/swarm-dispatch-and-monitor.bpmn)
(`Process_SwarmDispatchAndMonitor`) models the end-to-end process across owner,
coordinator, worker, monitor, and merge-steward lanes.
