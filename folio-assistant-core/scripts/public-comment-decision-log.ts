#!/usr/bin/env bun
/**
 * A folio's change-sets as its decision log (cat-harness skill `decision-log`,
 * schema `decision-record/1.0.0`).
 *
 * A change-set is an open question: should the document change this way? This
 * writes one decision record per change-set, so the decision log's open/closed
 * view (and the todos viewer, which reads the same records) shows the public
 * review with every other decision of the folio, grouped by milestone. The
 * records are GENERATED from the change-set store and never edited by hand:
 * the change-set record stays the authority; this is a view of it.
 *
 *   status (change-set)  →  status (decision record)
 *   proposed             →  raised
 *   discussing           →  recommended, once a comment in it has a recommendation; else triaged
 *   editing              →  decided   (a PR is making the change)
 *   incorporated         →  closed, outcome "incorporated"
 *   merged               →  duplicate, duplicateOf the change-set it was folded into
 *   closed               →  withdrawn ("no change needed")
 *
 * Usage:
 *   bun run scripts/public-comment-decision-log.ts [--repo <folio root>] [--store <dir>]
 *       [--github owner/name] [--out <file>] [--check]
 *
 * Writes `<store>/decision-log.json` (an array of records, the shape the
 * decision-log viewer loads) unless `--out` names another file. `--check`
 * writes nothing and fails when that file is stale.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";

import { type ChangeSet, isAgent, type PublicComment } from "../schemas/public-comment.js";
import { changeSets } from "./public-comment-changesets.js";
import { Store } from "./public-comment.js";

export const DECISION_RECORD_SCHEMA = "decision-record/1.0.0" as const;

type Role = "raiser" | "triager" | "recommender" | "decider" | "objector" | "relayer" | "enactor" | "reviewer";
interface Participant {
  id: string;
  name?: string;
  kind: "person" | "agent" | "script" | "committee";
  role: Role;
}
interface Ref {
  kind: "issue" | "pull-request" | "file" | "url" | "decision";
  ref: string;
  url?: string;
  what?: string;
}
interface HistoryEntry {
  at: string;
  transition: string;
  by: string;
  task?: string;
  note?: string;
}
export interface DecisionRecord {
  $schema: typeof DECISION_RECORD_SCHEMA;
  id: string;
  status: string;
  kind: "change-set";
  title: string;
  decides: string;
  statement?: string;
  context?: string;
  participants: Participant[];
  authority?: string;
  sources: Ref[];
  duplicateOf?: string;
  raisedAt?: string;
  decidedAt?: string;
  history: HistoryEntry[];
  groups?: string[];
  outcome?: string;
  milestone?: string;
  extensions: Record<string, unknown>;
  summary: string;
  createdAt: string;
  updatedAt?: string;
  targetLabel?: string;
  priority: string;
  origin: "human" | "agent";
  topics: string[];
}

/** `DR-0012` for `CS-012`: the number carries over, so links survive regeneration. */
export const recordIdOf = (cs: string) => `DR-${String(Number(cs.slice(3))).padStart(4, "0")}`;

const who = (login: string) => `github:${login}`;
const kindOf = (login: string): Participant["kind"] => (isAgent(login) ? "agent" : "person");

/** The process task a change-set history line stands for, read from its wording. */
function historyEntry(h: ChangeSet["history"][number]): HistoryEntry {
  const w = h.what;
  const t =
    /^proposed/i.test(w) ? ["raise", "Task_ProposeChangeSets"]
    : /^merged into/i.test(w) ? ["duplicate", "Task_GroupChangeSets"]
    : /^merged .* in$|^split/i.test(w) ? ["group", "Task_GroupChangeSets"]
    : /^closed/i.test(w) ? ["withdraw", "Task_GroupChangeSets"]
    : /^rerouted committee/i.test(w) ? ["triage", "Task_RerouteChangeSet"]
    : /^milestone/i.test(w) ? ["triage", "Task_FileUnderMilestone"]
    : /^PR #\d+ (is making|merged)|incorporated/i.test(w) ? ["enact", "CallActivity_MakeChange"]
    : /^reopen|discussing again/i.test(w) ? ["reopen", "Task_GroupChangeSets"]
    : ["triage", "Task_GroupChangeSets"];
  return { at: h.at, transition: t[0]!, by: who(h.by), task: `Process_PublicComment#${t[1]}`, note: w };
}

/** One change-set as a decision record. */
export function decisionRecord(cs: ChangeSet, comments: Map<string, PublicComment>, o: { github?: string; storeRel: string; byId: Map<string, ChangeSet> }): DecisionRecord {
  const mine = cs.refs.map((r) => comments.get(r)).filter((c): c is PublicComment => !!c);
  const recs = mine.flatMap((c) => c.public.recommendations.map((r) => ({ ...r, ref: c.public.ref })));
  const decs = mine.flatMap((c) => (c.public.decision ? [{ ...c.public.decision, ref: c.public.ref }] : []));

  const people = new Map<string, Participant>();
  const add = (login: string, role: Role) => {
    const k = `${login}|${role}`;
    if (!people.has(k)) people.set(k, { id: who(login), name: login, kind: kindOf(login), role });
  };
  add(cs.proposedBy, "raiser");
  for (const m of cs.committeeMoves ?? []) add(m.who, "triager");
  for (const r of recs) add(r.by, "recommender");
  for (const d of decs) add(d.by, "decider");

  const history = cs.history.map(historyEntry);
  for (const r of recs) history.push({ at: r.at, transition: "recommend", by: who(r.by), task: "Process_PublicComment#Task_CommitteeRecommends", note: `${r.ref}: ${r.code}` });
  for (const d of decs) history.push({ at: d.at, transition: "decide", by: who(d.by), task: "Process_PublicComment#Task_EditorDecides", note: `${d.ref}: ${d.code}` });
  history.sort((a, b) => a.at.localeCompare(b.at));
  if (!history.length) history.push({ at: cs.proposedAt, transition: "raise", by: who(cs.proposedBy), task: "Process_PublicComment#Task_ProposeChangeSets" });

  const gh = o.github ? `https://github.com/${o.github}` : undefined;
  const sources: Ref[] = [{ kind: "file", ref: `${o.storeRel}/changesets/${cs.id}.json`, what: "the change-set record (the authority)" }];
  for (const n of cs.issues) sources.push({ kind: "issue", ref: `#${n}`, ...(gh ? { url: `${gh}/issues/${n}` } : {}), ...(n === cs.issue ? { what: "primary issue" } : {}) });
  if (cs.pr) sources.push({ kind: "pull-request", ref: `#${cs.pr.number}`, ...(gh ? { url: `${gh}/pull/${cs.pr.number}` } : {}), what: `makes the change (${cs.pr.branch})` });

  const codes = [...new Set(decs.map((d) => d.code))];
  const decidedAt = decs.map((d) => d.at).sort().at(-1) ?? history.find((h) => h.transition === "enact")?.at;
  const status =
    cs.status === "proposed" ? "raised"
    : cs.status === "discussing" ? (recs.length || decs.length ? "recommended" : "triaged")
    : cs.status === "editing" ? "decided"
    : cs.status === "incorporated" ? "closed"
    : cs.status === "merged" ? "duplicate"
    : "withdrawn";
  const settled = status === "decided" || status === "closed";
  const editor = decs.find((d) => !isAgent(d.by));

  return {
    $schema: DECISION_RECORD_SCHEMA,
    id: recordIdOf(cs.id),
    status,
    kind: "change-set",
    title: `${cs.id}: ${cs.title}`,
    decides: `Should the document change as ${cs.id} requires: ${cs.title}?`,
    ...(settled ? { statement: cs.requirements, authority: editor ? "own-words" : "delegated", decidedAt: decidedAt ?? cs.history.at(-1)?.at ?? cs.proposedAt } : {}),
    context: cs.requirements,
    participants: [...people.values()],
    sources,
    ...(cs.status === "merged" && cs.mergedInto ? { duplicateOf: recordIdOf(cs.mergedInto) } : {}),
    raisedAt: cs.proposedAt,
    history,
    ...(cs.status === "incorporated" ? { outcome: "incorporated" } : cs.status === "closed" ? { outcome: "no-change" } : codes.length === 1 ? { outcome: codes[0] } : {}),
    ...(cs.milestone ? { milestone: cs.milestone } : {}),
    extensions: {
      changeSet: cs.id,
      changeSetStatus: cs.status,
      comments: cs.refs,
      ...(cs.committee ? { committee: cs.committee } : {}),
      ...(codes.length ? { decisions: Object.fromEntries(decs.map((d) => [d.ref, d.code])) } : {}),
      ...(cs.mergedInto && !o.byId.has(cs.mergedInto) ? { mergedIntoMissing: cs.mergedInto } : {}),
    },
    summary: cs.title,
    createdAt: cs.proposedAt,
    ...(cs.history.length ? { updatedAt: cs.history.at(-1)!.at } : {}),
    ...(cs.anchor ? { targetLabel: cs.anchor } : {}),
    priority: "medium",
    origin: isAgent(cs.proposedBy) ? "agent" : "human",
    topics: ["public-comment", ...(cs.committee ? [cs.committee] : [])],
  };
}

/** Every change-set of `store`, as decision records, in change-set order. */
export function decisionLog(store: Store, o: { github?: string } = {}): DecisionRecord[] {
  const comments = new Map(store.all().map((c) => [c.public.ref, c]));
  const all = changeSets(store);
  const byId = new Map(all.map((c) => [c.id, c]));
  const storeRel = relative(store.repo, store.dir) || ".";
  return all.map((cs) => decisionRecord(cs, comments, { ...o, storeRel, byId }));
}

export const render = (records: DecisionRecord[]) => JSON.stringify(records, null, 2) + "\n";

if (import.meta.main) {
  const argv = process.argv.slice(2);
  const opt = (k: string) => {
    const i = argv.indexOf(`--${k}`);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const store = Store.open(resolve(opt("repo") ?? "."), opt("store"));
  const github = opt("github") ?? process.env.GITHUB_REPOSITORY ?? (() => {
    try {
      return store.config().repo;
    } catch {
      return undefined;
    }
  })();
  const out = resolve(opt("out") ?? join(store.dir, "decision-log.json"));
  const text = render(decisionLog(store, { github }));
  if (argv.includes("--check")) {
    const now = existsSync(out) ? readFileSync(out, "utf-8") : "";
    if (now !== text) {
      console.error(`✗ ${relative(process.cwd(), out)} is stale: run scripts/public-comment-decision-log.ts`);
      process.exit(1);
    }
    console.error(`✓ ${relative(process.cwd(), out)}: ${JSON.parse(text).length} records, current`);
  } else {
    writeFileSync(out, text);
    const recs = JSON.parse(text) as DecisionRecord[];
    const open = recs.filter((r) => ["raised", "triaged", "recommended"].includes(r.status)).length;
    console.error(`✓ ${relative(process.cwd(), out)}: ${recs.length} records, ${open} open`);
  }
}
