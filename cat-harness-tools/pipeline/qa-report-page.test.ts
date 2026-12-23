import { describe, expect, test } from "bun:test";

import { detailHtml, qaPageFromKgQa, renderQaReportPage, sectionHtml, type QaPage } from "./qa-report-page";

const long = "Acronyms not in any glossary: " + Array.from({ length: 30 }, (_, i) => `A${i} (line ${i + 1})`).join("; ");

const page: QaPage = {
  title: "Algebra — QA report",
  groups: ["Sources", "Links"],
  checks: [
    { id: "no-source", title: "no source", severity: "fail", group: "Sources", tool: "scripts/lean-volume-qa.ts" },
    { id: "lean-only-link", title: "lean only link", severity: "advisory", group: "Links" },
  ],
  findings: [
    ...Array.from({ length: 8 }, (_, i) => ({ check: "no-source", where: `Groups › b${i}`, detail: i ? `no source ${i}` : long, axes: { chapter: "Groups" } })),
    { check: "lean-only-link", where: "Rings › r", detail: "links Lean only", axes: { chapter: "Rings" } },
  ],
  axes: [{ key: "chapter", label: "chapter" }],
};

describe("renderQaReportPage", () => {
  const html = renderQaReportPage(page);
  test("status line counts by severity", () => {
    expect(html).toContain("✗ Not passing");
    expect(html).toContain("8 failures");
    expect(html).toContain("1 suggestion");
    expect(html).not.toContain("1 suggestions");
  });
  test("messages are shown in full, never cut", () => {
    expect(html).toContain("A29 (line 30)");
  });
  test("long lists page by five with a show-more", () => {
    expect(html).toContain("Show 3 more");
    expect(html).toContain("5 of 8 shown");
  });
  test("offers both views and ships the shared functions", () => {
    expect(html).toContain("By chapter");
    expect(html).toContain("By check");
    expect(html).toContain("function detailHtml");
    expect(html).not.toContain("</script><script>alert");
  });
  test("offers filters by severity, group, check and text", () => {
    expect(html).toContain('name="sev" value="fail"');
    expect(html).toContain("All groups");
    expect(html).toContain('<option value="no-source">no source</option>');
    expect(html).toContain('type="search"');
  });
  test("links other views of the same results", () => {
    const h = renderQaReportPage({ ...page, links: [{ label: "FHIR QA page", href: "qa.html" }] });
    expect(h).toContain('<a href="qa.html">FHIR QA page</a>');
  });
  test("each line of a finding's panel is a drop-down that loads more", () => {
    const p: QaPage = { ...page, findings: [{ check: "no-source", where: "Groups › b0", detail: "no source", content: { path: "a.md", raw: "raw/a.md", line: 12 }, run: { report: "r.json" } }] };
    const d = detailHtml(p, 0);
    for (const k of ["source", "test", "report", "fix"]) expect(d).toContain(`data-sec="${k}"`);
    expect(d).not.toContain("data-fetch");
    expect(sectionHtml(p, 0, "source")).toContain('data-fetch="raw/a.md" data-kind="source" data-line="12"');
    expect(sectionHtml(p, 0, "report")).toContain('data-kind="json"');
    expect(sectionHtml(p, 0, "test")).toContain("scripts/lean-volume-qa.ts");
    expect(html).toContain("function sectionHtml");
  });
  test("the page script parses", () => { const m = /<script>\n([\s\S]*?)<\/script><\/main>/.exec(html)!; expect(() => new Function(m[1]!)).not.toThrow(); });
  test("escapes content", () => {
    const h = renderQaReportPage({ ...page, findings: [{ check: "no-source", where: "<x>", detail: "</script><b>" }] });
    expect(h).not.toContain("<x>");
    expect(h).toContain("\\u003c/script>");
  });
});

describe("qaPageFromKgQa", () => {
  test("carries findings and their links", () => {
    const p = qaPageFromKgQa(
      [{ $schema: "kg-qa/v1", subject: { kind: "skill", id: "s", path: "skills/s.md" }, source_hash: null, totals: {} as never,
         criteria: { c1: { result: "fail", findings: [{ where: "w", detail: "d", fix: { hint: "do x" } }] }, c2: { result: "pass", findings: [] } } } as never],
      { title: "t", groups: ["G"], criteria: { c1: { severity: "fail", group: "G" } } },
    );
    expect(p.findings).toHaveLength(1);
    expect(p.findings[0]!.fix?.hint).toBe("do x");
    expect(p.findings[0]!.content?.path).toBe("skills/s.md");
  });
});
