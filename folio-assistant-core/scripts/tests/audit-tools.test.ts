/**
 * Hermetic test for the read-only audit MCP tool module: verifies every audit
 * tool registers with a handler (no real pipeline spawn).
 */
import { test, expect, describe } from "bun:test";
import { registerDocumentAuditTools } from "../../adapters/document/tools/audit.ts";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

/** An MCP tool handler, as the registration stubs below see it. */
type ToolHandler = (
  ...args: unknown[]
) => Promise<{ content: Array<{ type: string; text: string }> }>;


/**
 * A stand-in for `McpServer` that records what a `register*Tools` call
 * registers. Only `tool` is exercised, so the cast to `McpServer` at each use
 * is narrowed through `unknown` rather than `any` — the recorder itself stays
 * typed, and a change to the `tool` signature still breaks here.
 */
interface ToolRecorder {
  tool(name: string, desc: string, schema: unknown, handler: ToolHandler): void;
}

describe("registerDocumentAuditTools", () => {
  const reg: Record<string, { desc: string; handler: ToolHandler }> = {};
  const recorder: ToolRecorder = {
    tool(name, desc, _schema, handler) { reg[name] = { desc, handler }; },
  };
  registerDocumentAuditTools(recorder as unknown as McpServer);

  const expected = [
    "qa_staleness", "section_title_audit", "defterm_validate", "value_validate",
    "glossary_candidates", "status_sections_audit",
  ];

  test("registersAllAuditTools", () => {
    for (const name of expected) {
      expect(reg[name]).toBeDefined();
      expect(typeof reg[name].handler).toBe("function");
      expect(reg[name].desc.toLowerCase()).toContain("read-only");
    }
    // No audit that reads .tex, .lean or a math kind: on a document folio it
    // would answer nothing, and read as a clean report.
    expect(Object.keys(reg).sort()).toEqual([...expected].sort());
  });
});
