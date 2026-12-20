#!/usr/bin/env bun
/**
 * The swarm work item: one handover bean per live swarm, under one
 * swarm-management milestone, pushed at least every 30 minutes.
 *
 * Three subcommands, one per subprocess of `Process_SwarmWorkItem`
 * (`cat-harness/sdlc/processes/swarm-work-item.bpmn`, skill `swarm-work-item`):
 *
 * - **`open`** — find or create the swarm-management milestone, then find or
 *   create this swarm's work item under it (a `task`, `in-progress`), with the
 *   handover template: goal, manager, exit criteria, sections, a peers region
 *   and a keeper log. Re-running it with the same title finds the same item;
 *   it never mints a duplicate.
 * - **`heartbeat`** — the 30-minute push. Fills the item's
 *   `<!-- peers:begin -->` / `<!-- peers:end -->` region with the other
 *   active swarm work items under the milestone, adds them to `related:`,
 *   bumps `updated_at` and appends a log line. The caller then pushes
 *   (`bun run cat state:push`); a heartbeat that is not pushed is not a
 *   heartbeat.
 * - **`liveness`** — the staleness check. Lists every `in-progress` work item
 *   under the milestone with its age. An item whose `updated_at` is older than
 *   the window (default 30 minutes) is **stale**: its manager has stalled.
 *
 * Read the state branch, not the mount, when the answer matters: `--ref
 * origin/cat/cat-harness/beans` (after a fetch) reads the files as pushed, so a
 * manager that wrote but never pushed reads stale, which is the point. Without
 * `--ref` the mounted store is read.
 *
 * Exit codes: 0 all live (or the write succeeded), 1 at least one stale item,
 * 2 the store or ref could not be read (never reported as "all live"),
 * 64 usage error.
 *
 * Usage:
 * ```sh
 * bun run cat swarm:open --title "QOU project swarm" --manager "<thread>" [--goal "..."]
 * bun run cat swarm:heartbeat <work-item-id> [--milestone <id>]
 * bun run cat swarm:liveness [--milestone <id>] [--ref origin/cat/cat-harness/beans] [--window-min 30] [--json]
 * ```
 *
 * @module scripts/swarm-work-item
 */
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";

import { blockList, scalar } from "./bean-store-read.ts";
import { createBean, fallbackStoreDir, listBeans, readStoreConfig, setFieldInText, type Bean } from "./beans-fallback.ts";

/** The milestone's title. Found by exact title, so it is never minted twice. */
export const MILESTONE_TITLE = "Swarm management";
/** Tag every swarm-management milestone carries; the other way it is found. */
export const MILESTONE_TAG = "swarm-management";
/** Owner ruling 2026-12-14: push at least every 30 minutes. */
export const DEFAULT_WINDOW_MIN = 30;

const PEERS_BEGIN = "<!-- peers:begin -->";
const PEERS_END = "<!-- peers:end -->";

/** One work item as the liveness check sees it. */
export interface SwarmItem {
  id: string;
  title: string;
  status: string;
  parent: string;
  updatedAt: string;
  ageMin: number;
  stale: boolean;
}

/** A bean file reduced to what this module reads: its front matter and body. */
interface RawBean {
  id: string;
  path: string;
  raw: string;
}

const FM = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/;

function frontOf(raw: string): string {
  return FM.exec(raw)?.[1] ?? "";
}

const stamp = (d: Date): string => d.toISOString().replace(/\.\d+Z$/, "Z");

/** Minutes from `updated` to `now`; NaN when `updated` is not a date. */
export function ageMinutes(updated: string, now: Date): number {
  const t = Date.parse(updated);
  return Number.isNaN(t) ? Number.NaN : (now.getTime() - t) / 60000;
}

/**
 * Read every bean, from the mounted store or, with `ref`, from that git ref of
 * the checkout at `root`. Throws when the store or ref cannot be read: an
 * unreadable store must never come back as an empty one.
 */
export function readRawBeans(root: string, ref?: string): RawBean[] {
  const cfg = readStoreConfig(root);
  if (!ref) {
    return listBeans(root, cfg).map((b: Bean) => ({ id: b.id, path: b.path, raw: readFileSync(b.path, "utf-8") }));
  }
  const where = fallbackStoreDir(root, cfg);
  const dir = "refused" in where ? cfg.dir : relative(resolve(root), resolve(where.at));
  const ls = spawnSync("git", ["-C", root, "ls-tree", "--name-only", ref, `${dir}/`], { encoding: "utf-8" });
  if (ls.status !== 0) throw new Error(`cannot read ${ref}:${dir}: ${ls.stderr.trim()}`);
  const out: RawBean[] = [];
  for (const path of ls.stdout.split("\n").filter((p) => p.endsWith(".md") && !p.endsWith("README.md"))) {
    const show = spawnSync("git", ["-C", root, "show", `${ref}:${path}`], { encoding: "utf-8", maxBuffer: 64 << 20 });
    if (show.status !== 0) throw new Error(`cannot read ${ref}:${path}: ${show.stderr.trim()}`);
    const id = path.split("/").pop()!.split("--")[0]!;
    out.push({ id, path, raw: show.stdout });
  }
  return out;
}

/** The swarm-management milestone: by explicit id, else by tag, else by exact title. */
export function findMilestone(beans: RawBean[], id?: string): RawBean | undefined {
  if (id) return beans.find((b) => b.id === id || b.id.endsWith(`-${id}`));
  const milestones = beans.filter((b) => scalar(frontOf(b.raw), "type") === "milestone");
  return (
    milestones.find((b) => blockList(frontOf(b.raw), "tags").includes(MILESTONE_TAG)) ??
    milestones.find((b) => scalar(frontOf(b.raw), "title").trim() === MILESTONE_TITLE)
  );
}

/** Every open work item under the milestone, with its age and verdict. */
export function swarmItems(beans: RawBean[], milestone: string, now: Date, windowMin = DEFAULT_WINDOW_MIN): SwarmItem[] {
  return beans
    .map((b) => {
      const fm = frontOf(b.raw);
      const updatedAt = scalar(fm, "updated_at");
      const ageMin = ageMinutes(updatedAt, now);
      return {
        id: b.id,
        title: scalar(fm, "title"),
        status: scalar(fm, "status"),
        parent: scalar(fm, "parent"),
        updatedAt,
        ageMin,
        // An item with no readable date is stale: it cannot show it is alive.
        stale: Number.isNaN(ageMin) || ageMin > windowMin,
      };
    })
    .filter((i) => i.parent === milestone && i.status === "in-progress")
    .sort((a, b) => a.id.localeCompare(b.id));
}

/** Add `ids` to the front matter's `related:` list, leaving the rest alone. */
export function addRelated(raw: string, ids: string[]): string {
  const m = FM.exec(raw);
  if (!m) throw new Error("not a bean file: no front matter");
  let front = m[1]!;
  const have = new Set(blockList(front, "related"));
  const add = ids.filter((id) => !have.has(id));
  if (add.length === 0) return raw;
  const inline = /^related:[ \t]*\[(.*)\][ \t]*$/m.exec(front);
  if (inline) {
    const all = [...inline[1]!.split(",").map((s) => s.trim()).filter(Boolean), ...add];
    front = front.replace(inline[0], `related:\n${all.map((id) => `    - ${id}`).join("\n")}`);
  } else if (/^related:[ \t]*$/m.test(front)) {
    front = front.replace(/^related:[ \t]*$/m, `related:\n${add.map((id) => `    - ${id}`).join("\n")}`);
  } else {
    front = `${front}\nrelated:\n${add.map((id) => `    - ${id}`).join("\n")}`;
  }
  return `---\n${front}\n---\n${m[2]}`;
}

/** Replace the peers region's body, adding the region at the end if absent. */
export function setPeers(raw: string, lines: string[]): string {
  const body = `${PEERS_BEGIN}\n${lines.join("\n")}\n${PEERS_END}`;
  const re = new RegExp(`${PEERS_BEGIN}[\\s\\S]*?${PEERS_END}`);
  return re.test(raw) ? raw.replace(re, body) : `${raw.replace(/\s*$/, "")}\n\n## Peers\n\n${body}\n`;
}

/** The heartbeat as a pure text transform: peers, related, updated_at, log line. */
export function heartbeatText(raw: string, self: string, peers: SwarmItem[], milestone: string, now: Date): string {
  const others = peers.filter((p) => p.id !== self && !p.stale);
  const lines = others.length
    ? others.map((p) => `- ${p.id}: ${p.title} (updated ${p.updatedAt})`)
    : [`- none pushed within the window as of ${stamp(now)}`];
  let out = setPeers(raw, lines);
  out = addRelated(out, others.map((p) => p.id));
  out = setFieldInText(out, "updated_at", stamp(now), stamp(now));
  return `${out.replace(/\s*$/, "")}\n- ${stamp(now)} heartbeat: ${others.length} active peer(s) under ${milestone}.\n`;
}

/** The handover template a new swarm work item starts from. */
export function workItemBody(o: { goal: string; manager: string; milestone: string }): string {
  return [
    `Swarm work item under ${o.milestone}. This bean IS the swarm's handover document (skill \`swarm-work-item\`).`,
    "",
    `**Goal.** ${o.goal}`,
    "",
    `**Manager.** ${o.manager}`,
    "",
    "**Cadence.** The manager pushes this item to the beans state branch at least every 30 minutes, even when nothing changed (`bun run cat swarm:heartbeat <id> && bun run cat state:push`). Older than 30 minutes on the state branch means the manager has stalled; any agent may adopt the swarm (skill `swarm-work-item`, §Adopt).",
    "",
    "## Exit criteria",
    "",
    "- EC-1: (state what must hold for this swarm to close)",
    "",
    "## Lanes and sections",
    "",
    "(Threads, the paths, PRs and work items each owns, and where each keeps its section.)",
    "",
    "## Open questions and next step",
    "",
    "## Peers",
    "",
    PEERS_BEGIN,
    "- none yet",
    PEERS_END,
    "",
    "## Keeper log",
    "",
  ].join("\n");
}

interface Args {
  cmd: string;
  positional: string[];
  flags: Map<string, string | true>;
}

function parse(argv: string[]): Args {
  const [cmd = "", ...rest] = argv;
  const positional: string[] = [];
  const flags = new Map<string, string | true>();
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i]!;
    if (a.startsWith("--")) {
      const next = rest[i + 1];
      if (next !== undefined && !next.startsWith("--")) {
        flags.set(a.slice(2), next);
        i++;
      } else flags.set(a.slice(2), true);
    } else positional.push(a);
  }
  return { cmd, positional, flags };
}

const str = (f: Map<string, string | true>, k: string): string | undefined => {
  const v = f.get(k);
  return typeof v === "string" ? v : undefined;
};

function main(argv: string[]): number {
  const { cmd, positional, flags } = parse(argv);
  const root = resolve(str(flags, "root") ?? process.cwd());
  const now = str(flags, "now") ? new Date(str(flags, "now")!) : new Date();
  const windowMin = Number(str(flags, "window-min") ?? DEFAULT_WINDOW_MIN);
  if (Number.isNaN(now.getTime()) || !(windowMin > 0)) {
    console.error("swarm-work-item: --now must be a date and --window-min a positive number");
    return 64;
  }

  let beans: RawBean[];
  try {
    beans = readRawBeans(root, cmd === "liveness" ? str(flags, "ref") : undefined);
  } catch (e) {
    console.error(`swarm-work-item: could not determine: ${(e as Error).message}`);
    return 2;
  }

  if (cmd === "open") {
    const title = str(flags, "title");
    if (!title) {
      console.error("swarm-work-item open: --title is required");
      return 64;
    }
    let milestone = findMilestone(beans, str(flags, "milestone"));
    if (!milestone) {
      if (str(flags, "milestone")) {
        console.error(`swarm-work-item open: milestone ${str(flags, "milestone")} not found`);
        return 2;
      }
      const { bean } = createBean(root, {
        title: MILESTONE_TITLE,
        type: "milestone",
        status: "in-progress",
        priority: "high",
        body: "Every live swarm keeps one work item (its handover document) under this milestone. Skill `swarm-work-item`.",
      });
      writeFileSync(bean.path, addTags(readFileSync(bean.path, "utf-8"), [MILESTONE_TAG]), "utf-8");
      milestone = { id: bean.id, path: bean.path, raw: readFileSync(bean.path, "utf-8") };
      console.log(`created milestone ${bean.id}`);
    }
    const { bean, duplicateOf } = createBean(root, {
      title,
      type: "task",
      status: "in-progress",
      priority: "high",
      body: workItemBody({
        goal: str(flags, "goal") ?? title,
        manager: str(flags, "manager") ?? "(name the manager thread or session)",
        milestone: milestone.id,
      }),
    });
    if (duplicateOf) {
      console.log(`found ${bean.id} (same title); not minted again`);
      return 0;
    }
    let raw = setFieldInText(readFileSync(bean.path, "utf-8"), "parent", milestone.id);
    raw = addTags(raw, ["swarm", "handoff"]);
    writeFileSync(bean.path, raw, "utf-8");
    console.log(`opened ${bean.id} under ${milestone.id}; push it now: bun run cat state:push`);
    return 0;
  }

  const milestone = findMilestone(beans, str(flags, "milestone"));
  if (!milestone) {
    console.error("swarm-work-item: no swarm-management milestone found (run `swarm:open` first, or pass --milestone)");
    return 2;
  }
  const items = swarmItems(beans, milestone.id, now, windowMin);

  if (cmd === "heartbeat") {
    const id = positional[0];
    const self = id ? beans.find((b) => b.id === id || b.id.endsWith(`-${id}`)) : undefined;
    if (!self) {
      console.error(`swarm-work-item heartbeat: work item ${id ?? "(none given)"} not found`);
      return 64;
    }
    const path = isAbsolutePath(self.path) ? self.path : join(root, self.path);
    writeFileSync(path, heartbeatText(self.raw, self.id, items, milestone.id, now), "utf-8");
    const peers = items.filter((p) => p.id !== self.id && !p.stale);
    console.log(`heartbeat ${self.id}: ${peers.length} active peer(s)${peers.length ? ` (${peers.map((p) => p.id).join(", ")})` : ""}; push it now: bun run cat state:push`);
    return 0;
  }

  if (cmd === "liveness") {
    if (flags.has("json")) {
      console.log(JSON.stringify({ milestone: milestone.id, now: stamp(now), windowMin, items }, null, 2));
    } else {
      console.log(`swarm work items under ${milestone.id} (window ${windowMin} min, now ${stamp(now)}):`);
      if (items.length === 0) console.log("  none in progress");
      for (const i of items) {
        const age = Number.isNaN(i.ageMin) ? "no date" : `${Math.round(i.ageMin)} min`;
        console.log(`  ${i.stale ? "STALE" : "live "}  ${i.id}  ${age}  ${i.title}`);
      }
    }
    return items.some((i) => i.stale) ? 1 : 0;
  }

  console.error("usage: swarm-work-item.ts open|heartbeat|liveness [...]  (see the module header)");
  return 64;
}

function isAbsolutePath(p: string): boolean {
  return p.startsWith("/");
}

/** Add tags to the front matter's `tags:` list. */
function addTags(raw: string, tags: string[]): string {
  const m = FM.exec(raw);
  if (!m) throw new Error("not a bean file: no front matter");
  let front = m[1]!;
  const have = new Set(blockList(front, "tags"));
  const add = tags.filter((t) => !have.has(t));
  if (add.length === 0) return raw;
  front = /^tags:[ \t]*$/m.test(front)
    ? front.replace(/^tags:[ \t]*$/m, `tags:\n${add.map((t) => `    - ${t}`).join("\n")}`)
    : `${front}\ntags:\n${add.map((t) => `    - ${t}`).join("\n")}`;
  return `---\n${front}\n---\n${m[2]}`;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));
