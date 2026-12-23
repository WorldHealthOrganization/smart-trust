import { describe, expect, it } from "bun:test";

import { RemoteAccessSchema, checksNotRun } from "./library/remote-data-access";

const ok = {
  $schema: "folio-remote-access/v1",
  authority: { name: "Particle Data Group" },
  edition: { label: "2024", citation: "S. Navas et al., Phys. Rev. D 110, 030001 (2024)" },
  locator: {
    primaryUrl: "https://pdg.lbl.gov/2024/api/index.html",
    transport: "package-distribution",
    via: { kind: "pypi", name: "pdg", version: "0.1.4", path: "pdg/pdg.sqlite", reason: "pdg.lbl.gov refused by the session's network policy" },
  },
  retrieval: { retrievedAt: null, retrievedAtReason: "not recorded at ingestion", tool: "pip download pdg==0.1.4" },
  integrity: { sha256: "a".repeat(64), bytes: 7593984 },
  terms: { file: "licence.json", status: "stated" },
  format: { id: "sqlite", tables: ["pdgdata"], valueColumn: "display_value_text" },
  selection: { language: "sql", statement: "in_summary_table = 1 AND data_type IN ('M','G','T')", expectedRows: 936, rationale: "summary-table masses, widths, lifetimes" },
  transform: { tool: "scripts/ingest-reference-datasets.py", valueRule: "decimal-strings" },
  output: { values: "values.json", tabular: "tabular.jsonld", rows: 936 },
  checks: [{ id: "hash-matches-source", ran: true, result: "pass", on: "2026-12-06", evidence: "sha256 equals integrity.sha256" }],
};

describe("remote data access record", () => {
  it("accepts a package-distribution sqlite access", () => {
    expect(RemoteAccessSchema.safeParse(ok).success).toBe(true);
  });
  it("refuses a mirror with no route", () => {
    const r = { ...ok, locator: { ...ok.locator, via: undefined } };
    expect(RemoteAccessSchema.safeParse(r).success).toBe(false);
  });
  it("refuses an unrecorded date with no reason", () => {
    const r = { ...ok, retrieval: { retrievedAt: null, tool: "x" } };
    expect(RemoteAccessSchema.safeParse(r).success).toBe(false);
  });
  it("refuses a sqlite source selected by a row filter", () => {
    const r = { ...ok, selection: { ...ok.selection, language: "row-filter" } };
    expect(RemoteAccessSchema.safeParse(r).success).toBe(false);
  });
  it("refuses output rows that differ from the selection", () => {
    const r = { ...ok, output: { ...ok.output, rows: 935 } };
    expect(RemoteAccessSchema.safeParse(r).success).toBe(false);
  });
  it("refuses a check that did not run but carries a result", () => {
    const r = { ...ok, checks: [{ id: "blind-round-trip", ran: false, result: "pass", evidence: "x" }] };
    expect(RemoteAccessSchema.safeParse(r).success).toBe(false);
  });
  it("lists the checks that have not run", () => {
    const r = RemoteAccessSchema.parse({ ...ok, checks: [...ok.checks, { id: "blind-round-trip", ran: false, evidence: "no dispatch available" }] });
    expect(checksNotRun(r)).toEqual(["blind-round-trip"]);
  });
  it("refuses an unknown source format", () => {
    const r = { ...ok, format: { id: "parquet" } };
    expect(RemoteAccessSchema.safeParse(r).success).toBe(false);
  });
});
