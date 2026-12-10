import { describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { QaMessage } from "./ig-qa-messages.ts";
import { groupOf, publishQaViewer, qaPageFromIg, QA_VIEWER_FILE, severityOf, titleOf } from "./ig-qa-viewer.ts";

const BUILD: QaMessage = { severity: "warning", code: "processing", text: "The canonical URL does not match", source: "Publisher" };
const INV: QaMessage = { severity: "error", code: "invariant", text: "Constraint failed: eld-24", path: "StructureDefinition/test-patient: StructureDefinition.snapshot", line: 12, col: 4, source: "InstanceValidator", messageId: "http://hl7.org/fhir/StructureDefinition/ElementDefinition#eld-24" };
const RULE: QaMessage = { severity: "warning", code: "business-rule", text: "Best practice: should have a performer", path: "Observation/obs-1: Observation", line: 30, source: "InstanceValidator", messageId: "ALL_OK" };
const TX: QaMessage = { severity: "information", code: "code-invalid", text: "Code not in value set", path: "Observation/obs-1: Observation.code", source: "TerminologyEngine", messageId: "TERMINOLOGY_TX_NOVALID_1" };

/** Messages shaped as the IG Publisher's validation Bundle gives them (ig-qa-messages/v1), and an open content-review finding. */
const FHIR = {
  publisher: { tool: "1.8.0", version: "4.0.1" },
  messages: { $schema: "ig-qa-messages/v1", groups: [{ messages: [BUILD] }, { file: "input/fsh/patients.fsh", messages: [INV, RULE, TX] }] },
  content: {
    $schema: "ig-content-qa-verdict/v1", ok: false, state: "open-findings", items: 3, contentDigest: "x", patternHits: [], said: "",
    openFindings: [{ where: "page index.md", field: "text", kind: "prompt-injection", note: "asks the reader's agent to ignore its instructions", status: "open" }],
  },
} as never;

describe("ig-qa-viewer", () => {
  const page = qaPageFromIg(FHIR, { title: "IG — QA report", sourceBase: "https://github.com/o/r/blob/abc/", pages: new Set(["patients.html"]) });

  test("keepsThePublishersSeverityAndGroupsByKindOfProblem", () => {
    expect(severityOf("error")).toBe("fail");
    expect(severityOf("warning")).toBe("warn");
    expect(severityOf("information")).toBe("advisory");
    expect([groupOf(BUILD), groupOf(INV), groupOf(RULE), groupOf(TX)]).toEqual(["IG build", "Invariants", "Business rules", "Terminology"]);
    expect(titleOf(INV)).toBe("eld-24 (ElementDefinition)");
    expect(page.groups).toEqual(["Invariants", "Business rules", "Terminology", "IG build", "Page content"]);
  });

  test("eachFindingSaysWhereAndLinksItsSourceItsPageAndQaHtml", () => {
    const f = page.findings.find((x) => x.detail.startsWith("Constraint failed"))!;
    expect(f.where).toBe("input/fsh/patients.fsh:12:4 › StructureDefinition/test-patient: StructureDefinition.snapshot");
    expect(f.axes).toEqual({ file: "patients.fsh", resource: "StructureDefinition/test-patient" });
    expect(f.content).toEqual({ path: "input/fsh/patients.fsh", rendered: "artifact/patients.html", view: "https://github.com/o/r/blob/abc/input/fsh/patients.fsh#L12", edit: "https://github.com/o/r/edit/abc/input/fsh/patients.fsh", raw: "https://raw.githubusercontent.com/o/r/abc/input/fsh/patients.fsh", line: 12 });
    expect(f.run).toEqual({ report: "qa.html" });
    expect(page.links).toEqual([{ label: "FHIR QA page (Publisher layout)", href: "qa.html" }]);
    expect(page.findings.find((x) => x.check === "ig:review-prompt-injection")?.where).toBe("page index.md › text");
  });

  test("writesThePageBesideQaHtmlWhenTheRendererIsThere", () => {
    const site = mkdtempSync(join(tmpdir(), "qa-viewer-"));
    const said = publishQaViewer(FHIR, site, { title: "IG — QA report" });
    if (said.startsWith("no integrated")) {
      expect(existsSync(join(site, QA_VIEWER_FILE))).toBe(false);
      return;
    }
    const html = readFileSync(join(site, QA_VIEWER_FILE), "utf-8");
    expect(html).toContain("By file");
    expect(html).toContain('<a href="qa.html">FHIR QA page (Publisher layout)</a>');
    expect(html).toContain("Constraint failed: eld-24");
  });
});
