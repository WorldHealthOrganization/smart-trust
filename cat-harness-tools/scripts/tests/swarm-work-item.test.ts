import { describe, expect, test } from "bun:test";

import { addRelated, ageMinutes, heartbeatText, setPeers, swarmItems, type SwarmItem } from "../swarm-work-item.ts";

const bean = (id: string, front: string, body = "") => ({ id, path: `${id}.md`, raw: `---\n# ${id}\n${front}\n---\n${body}` });
const now = new Date("2026-12-14T12:00:00Z");

describe("swarm-work-item", () => {
  test("liveness: an item older than the window is stale, a fresh one is live", () => {
    const beans = [
      bean("x-m", "title: 'Swarm management'\nstatus: in-progress\ntype: milestone"),
      bean("x-a", "title: A\nstatus: in-progress\ntype: task\nparent: x-m\nupdated_at: 2026-12-14T11:45:00Z"),
      bean("x-b", "title: B\nstatus: in-progress\ntype: task\nparent: x-m\nupdated_at: 2026-12-14T11:20:00Z"),
      bean("x-c", "title: C\nstatus: completed\ntype: task\nparent: x-m\nupdated_at: 2026-12-01T00:00:00Z"),
      bean("x-d", "title: D\nstatus: in-progress\ntype: task\nparent: x-m"),
    ];
    const items = swarmItems(beans, "x-m", now, 30);
    expect(items.map((i) => [i.id, i.stale])).toEqual([["x-a", false], ["x-b", true], ["x-d", true]]);
  });

  test("an unreadable date reads stale, never live", () => {
    expect(Number.isNaN(ageMinutes("not a date", now))).toBe(true);
  });

  test("heartbeat lists only active peers, adds them to related, bumps updated_at, logs", () => {
    const raw = "---\n# x-a\ntitle: A\nupdated_at: 2026-12-14T11:00:00Z\nrelated: [x-z]\n---\nbody\n\n<!-- peers:begin -->\n- old\n<!-- peers:end -->\n";
    const peers: SwarmItem[] = [
      { id: "x-a", title: "A", status: "in-progress", parent: "x-m", updatedAt: "", ageMin: 60, stale: true },
      { id: "x-b", title: "B", status: "in-progress", parent: "x-m", updatedAt: "2026-12-14T11:50:00Z", ageMin: 10, stale: false },
      { id: "x-c", title: "C", status: "in-progress", parent: "x-m", updatedAt: "2026-12-14T10:00:00Z", ageMin: 120, stale: true },
    ];
    const out = heartbeatText(raw, "x-a", peers, "x-m", now);
    expect(out).toContain("- x-b: B (updated 2026-12-14T11:50:00Z)");
    expect(out).not.toContain("- x-c:");
    expect(out).not.toContain("- old");
    expect(out).toContain("updated_at: 2026-12-14T12:00:00Z");
    expect(out).toMatch(/related:\n {4}- x-z\n {4}- x-b/);
    expect(out.trimEnd().endsWith("heartbeat: 1 active peer(s) under x-m.")).toBe(true);
  });

  test("setPeers adds the region when it is missing; addRelated is idempotent", () => {
    expect(setPeers("---\na: 1\n---\nbody\n", ["- p"])).toContain("<!-- peers:begin -->\n- p\n<!-- peers:end -->");
    const once = addRelated("---\na: 1\n---\n", ["x-b"]);
    expect(addRelated(once, ["x-b"])).toBe(once);
  });
});
