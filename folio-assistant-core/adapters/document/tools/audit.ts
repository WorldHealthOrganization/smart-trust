/**
 * Read-only audit tools — the deterministic audit cores from content/pipeline
 * exposed as MCP tools returning structured findings. None mutate content.
 * Wraps the scripts via {@link runPipeline}.
 *
 * An audit that reads a `.tex` file, a `.lean` file or a theorem-like block kind
 * does not belong here: on a document folio it would answer nothing and look like
 * a clean report. Those audits live with the paper adapter, in its own layer.
 *
 * Tools (all read-only):
 *   qa_staleness          — stale QA-sidecar findings vs current content
 *   section_title_audit   — section-title conventions
 *   defterm_validate      — defined-term consistency
 *   value_validate        — computed-value consistency
 *   glossary_candidates   — propose glossary candidates
 *   status_sections_audit — per-block status sections
 *
 * @module folio-assistant/adapters/document/tools/audit
 */

import { safeSegment } from "@litlfred/cat-harness-tools/src/core/safe-path.js";
import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { runPipeline, asToolText, autoPaper, refuseTool } from "./_pipeline.js";

/** Uniform read-only audits: no required args (optionally `--json`). */
const AUDITS: { tool: string; script: string; json?: boolean; args?: readonly string[]; desc: string }[] = [
  // `--against main` (bean `8wj1`): the sidecars are read from the qa-reports
  // branch at main, so the answer does not depend on this working copy.
  { tool: "qa_staleness", script: "qa-staleness", json: true, args: ["--against", "main"],
    desc: "List QA-sidecar findings that are stale relative to current content. Read-only." },
  { tool: "section_title_audit", script: "qa-section-title-audit",
    desc: "Audit section titles against the project's title conventions. Read-only." },
  { tool: "defterm_validate", script: "validate-defterm",
    desc: "Validate defined-term (glossary) consistency across the corpus. Read-only." },
  { tool: "value_validate", script: "validate-value",
    desc: "Validate computed/derived-value consistency across the corpus. Read-only." },
  { tool: "glossary_candidates", script: "glossary-candidates",
    desc: "Propose glossary candidate terms from the corpus. Read-only." },
];

function registerUniform(server: McpServer): void {
  for (const a of AUDITS) {
    server.tool(a.tool, a.desc, {}, async () =>
      asToolText(a.tool, runPipeline(a.script, [...(a.json ? ["--json"] : []), ...(a.args ?? [])])),
    );
  }
}

/** The audits that mean something on a prose folio. Registered by both adapters. */
export function registerDocumentAuditTools(server: McpServer): void {
  registerUniform(server);

  // status-section audit (per document).
  server.tool(
    "status_sections_audit",
    "Audit the per-block status sections for the document (read-only).",
    {
      paper: z.string().optional().describe("Document name (auto-detected if only one)"),
    },
    async ({ paper }) => {
      if (paper !== undefined && safeSegment(paper) === undefined) {
        return refuseTool("status_sections_audit", `invalid paper segment '${paper}'`);
      }
      const p = autoPaper(paper);
      const args = p ? ["--paper", p] : [];
      return asToolText("status_sections_audit", runPipeline("audit-status-sections", args));
    },
  );
}
