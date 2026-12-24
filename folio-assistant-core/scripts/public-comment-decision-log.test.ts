import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { CHANGE_SET_SCHEMA, type ChangeSet } from "../schemas/public-comment.js";
import { saveChangeSet } from "./public-comment-changesets.js";
import { decisionLog, recordIdOf, render } from "./public-comment-decision-log.js";
import { Store } from "./public-comment.js";

const at = "2026-10-05T12:00:00Z";
const cs = (id: string, extra: Partial<ChangeSet> = {}): ChangeSet => ({
  $schema: CHANGE_SET_SCHEMA,
  id,
  title: `Title of ${id}`,
  requirements: `Requirements of ${id}.`,
  refs: [],
  status: "proposed",
  issues: [],
  committeeMoves: [],
  proposedBy: "claude-agent",
  proposedAt: at,
  history: [{ at, by: "claude-agent", what: "proposed with 0 comment(s)" }],
  ...extra,
});

function store(): Store {
  const repo = mkdtempSync(join(tmpdir(), "pcdl-"));
  mkdirSync(join(repo, "review", "public-comment"), { recursive: true });
  writeFileSync(join(repo, "review", "public-comment", "config.json"), JSON.stringify({ document: "doc", milestone: "Public Comment Review" }));
  const s = Store.open(repo);
  saveChangeSet(s, cs("CS-001", { milestone: "Public Comment Review" }));
  saveChangeSet(s, cs("CS-002", { status: "editing", issue: 7, issues: [7], pr: { number: 9, branch: "b" }, milestone: "Public Comment Review", history: [{ at, by: "claude-agent", what: "proposed" }, { at: "2026-10-06T00:00:00Z", by: "ed", what: "PR #9 is making the change" }] }));
  saveChangeSet(s, cs("CS-003", { status: "merged", mergedInto: "CS-002" }));
  saveChangeSet(s, cs("CS-004", { status: "closed", issue: 8, issues: [8], history: [{ at, by: "ed", what: "closed: no change needed" }] }));
  saveChangeSet(s, cs("CS-005", { status: "incorporated", issue: 10, issues: [10], pr: { number: 11, branch: "c" } }));
  return s;
}

describe("change-sets as the decision log", () => {
  test("statusesMapToDecisionLog", () => {
    const recs = decisionLog(store(), { github: "o/r" });
    expect(recs.map((r) => [r.id, r.status])).toEqual([
      ["DR-0001", "raised"],
      ["DR-0002", "decided"],
      ["DR-0003", "duplicate"],
      ["DR-0004", "withdrawn"],
      ["DR-0005", "closed"],
    ]);
    expect(recs[0]).toMatchObject({ $schema: "decision-record/1.0.0", kind: "change-set", milestone: "Public Comment Review", extensions: { changeSet: "CS-001" } });
    expect(recs[1]).toMatchObject({ statement: "Requirements of CS-002.", authority: "delegated", decidedAt: "2026-10-06T00:00:00Z" });
    expect(recs[1]!.sources).toContainEqual({ kind: "issue", ref: "#7", url: "https://github.com/o/r/issues/7", what: "primary issue" });
    expect(recs[1]!.history.map((h) => h.transition)).toEqual(["raise", "enact"]);
    expect(recs[2]!.duplicateOf).toBe(recordIdOf("CS-002"));
    expect(recs[4]).toMatchObject({ outcome: "incorporated", statement: "Requirements of CS-005." });
    expect(recs[0]!.participants).toEqual([{ id: "github:claude-agent", name: "claude-agent", kind: "agent", role: "raiser" }]);
  });

  test("decisionLogCheckStale", () => {
    const s = store();
    const out = join(s.dir, "decision-log.json");
    writeFileSync(out, render(decisionLog(s)));
    expect(readFileSync(out, "utf-8")).toBe(render(decisionLog(s)));
    saveChangeSet(s, cs("CS-006"));
    expect(readFileSync(out, "utf-8")).not.toBe(render(decisionLog(s)));
  });
});
