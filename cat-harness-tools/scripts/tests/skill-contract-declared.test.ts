/**
 * Every skill declares its I/O contract (owner, 2026-12-04), and contracts
 * stay few and cohesive. Fixture-only: no checkout is read.
 */
import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { HARNESS_ROOT } from "../lib/roots.ts";
import { contractBacklog, contractShape, externalRefs, layerSkills } from "../skill-contracts.js";

const INSTANCE = resolve(HARNESS_ROOT);

function layer(): string {
  const root = mkdtempSync(join(tmpdir(), "skill-contract-"));
  writeFileSync(join(root, "fixture.json"), JSON.stringify({ $schema: "cat-harness/v1", name: "fixture", graphs: { skills: ["skills"] } }));
  mkdirSync(join(root, "skills"), { recursive: true });
  return root;
}

describe("skill-contract-declared", () => {
  test("layerSkills lists every skill the layer holds, with or without contracts", () => {
    const skills = layerSkills(INSTANCE);
    expect(skills.length).toBeGreaterThan(100);
    const cv = skills.find((s) => s.skill === "content-validate");
    // declared-path-literal: the expected value of the contract path the resolver returns, not a read of the file.
    expect(cv?.input).toBe("schemas/skills/content-validate/input.schema.json");
    expect(skills.every((s) => !s.from.startsWith("/") && !s.from.includes("\\"))).toBe(true);
  });

  test("the backlog is read from schemas/skills/contract-backlog.json, empty when absent", () => {
    const root = layer();
    expect(contractBacklog(root).size).toBe(0);
    mkdirSync(join(root, "schemas", "skills"), { recursive: true });
    writeFileSync(join(root, "schemas", "skills", "contract-backlog.json"), JSON.stringify({ skills: ["b", 3] }));
    expect([...contractBacklog(root)]).toEqual(["b"]);
  });
});

describe("skill-contract-cohesive", () => {
  test("external refs ignore local fragments and drop the fragment", () => {
    const s = { allOf: [{ $ref: "message.schema.json" }, { $ref: "#/definitions/x" }], properties: { y: { $ref: "https://e.org/a.json#/defs/z" } } };
    expect([...externalRefs(s)].sort()).toEqual(["https://e.org/a.json", "message.schema.json"]);
  });

  test("two contracts differing only in identity and prose have one shape", () => {
    const a = { $id: "a", title: "A", description: "one", type: "object", properties: { x: { type: "string", description: "p" } } };
    const b = { $id: "b", title: "B", description: "two", properties: { x: { description: "q", type: "string" } }, type: "object" };
    expect(contractShape(a)).toBe(contractShape(b));
    expect(contractShape(a)).not.toBe(contractShape({ ...a, required: ["x"] }));
  });
});
