#!/usr/bin/env bun
/**
 * ig-qa-viewer.ts — an IG site's QA in the integrated QA viewer, the shared
 * page every QA report in the harness is drawn with (cat-harness-tools
 * `pipeline/qa-report-page.ts`), written as `qa-viewer.html` beside `qa.html`.
 *
 * Owner, 2026-12-04: *"make sure FHIR Qa reports nicely integrated and looks
 * seamless. (keep existing FHIR QA for those used to format but also add to
 * integrated QA viewer)"*. So `qa.html` is unchanged and still draws the
 * Publisher's messages in the Publisher's own layout; this page draws the same
 * messages the way every other QA report is drawn, and each page links the
 * other.
 *
 * What it reads is what `qa.html` reads ({@link FhirQa}): the Publisher's
 * messages (`ig-qa-messages/v1`), the Markdown left as text, and the content
 * review's verdict. It judges nothing: each message keeps the Publisher's own
 * severity, and each check is a Publisher message id.
 *
 * @module fhir-harness/scripts/ig-qa-viewer
 * @covers none — it lays out QA records other checks wrote, and judges nothing
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import type { QaPage, QaPageCheck, QaPageFinding, QaSeverity } from "../../cat-harness-tools/pipeline/qa-report-page.ts";
import type { QaMessage, QaMessages } from "./ig-qa-messages.ts";
import type { FhirQa } from "./ig-qa-page.ts";

/** The integrated page, at the site root beside `qa.html`. */
export const QA_VIEWER_FILE = "qa-viewer.html";
/** Where the Publisher's messages are published (`ig-qa-page.ts` FHIR_QA_ASSETS / QA_MESSAGES_FILE), named here so this module does not load that one. */
const MESSAGES_HREF = "assets/fhir-qa/qa-messages.json";

/** The groups, in the order the page lists them. */
export const IG_QA_GROUPS = ["Structure", "Invariants", "Business rules", "Terminology", "IG build", "Page content", "Other"] as const;

const SKILL = "fhir-validation (fhir-harness)";
const TOOL = "IG Publisher (InstanceValidator)";
/** Where an IG's FSH and examples are corrected. */
const FIX_PROCESS = "l3-fhir-authoring (fhir-harness)";

/** The Publisher's severity on the shared scale: an error blocks, a warning is a warning, information is a suggestion. */
export function severityOf(s: string): QaSeverity {
  return s === "fatal" || s === "error" ? "fail" : s === "warning" ? "warn" : "advisory";
}

/** Which group a message belongs to, from its source, message id and issue code. */
export function groupOf(m: QaMessage): (typeof IG_QA_GROUPS)[number] {
  const id = m.messageId ?? "";
  if (m.source === "Publisher") return "IG build";
  if (m.source === "TerminologyEngine" || /^(TERMINOLOGY|Terminology|TX_|UNKNOWN_CODESYSTEM|VALUESET)/.test(id) || m.code === "code-invalid") return "Terminology";
  if (m.code === "invariant" || /#[a-z]+-\d+$/.test(id)) return "Invariants";
  if (m.code === "business-rule") return "Business rules";
  if (["structure", "required", "value", "invalid", "not-found", "processing"].includes(m.code ?? "")) return "Structure";
  return "Other";
}

/** A readable title for a message id: `SD_VALUE_COMPLEX_FIXED` reads "SD value complex fixed"; an invariant URL reads "eld-24 (ElementDefinition)". */
export function titleOf(m: QaMessage): string {
  const id = m.messageId;
  if (!id) return m.code ? `${m.code.replace(/-/g, " ")} (no message id)` : "message with no id";
  const inv = /\/([A-Za-z]+)#([\w.-]+)$/.exec(id);
  if (inv) return `${inv[2]} (${inv[1]})`;
  const words = id.split("_").map((w) => w.toLowerCase());
  return words.length ? [words[0]!.toUpperCase().length <= 3 ? words[0]!.toUpperCase() : words[0], ...words.slice(1)].join(" ") : id;
}

/** The fix each group points to: where the problem is usually corrected. */
const FIX: Record<(typeof IG_QA_GROUPS)[number], string> = {
  Structure: "Correct the element in the resource's source (its FSH or JSON in input/) so it matches the profile it claims.",
  Invariants: "Change the resource so the invariant's FHIRPath holds, or, if the invariant is the IG's own, correct its expression.",
  "Business rules": "Change the resource so the rule holds; the message names the rule.",
  Terminology: "Use a code the bound value set contains, or correct the binding, or add the code system the message names to the IG's dependencies.",
  "IG build": "Correct the IG's configuration or file named in the message (sushi-config.yaml, ig.ini or the file shown).",
  "Page content": "Write the field in Markdown the site renders, or as plain text.",
  Other: "Read the message and correct the resource or file it names.",
};

const fileLabel = (file: string | undefined): string => (file ? file.replace(/^.*\//, "") : "IG build");
/** `Type/id` from the Publisher's `Type/id: path` location, when it has one. */
const resourceOf = (m: QaMessage, file: string | undefined): string => /^([A-Z][A-Za-z]+\/[\w.-]+):/.exec(m.path ?? "")?.[1] ?? fileLabel(file);

export interface IgQaViewerOptions {
  title: string;
  /** `https://github.com/<o>/<r>/blob/<sha>/` (`githubBlobBase`), for the source and edit links. */
  sourceBase?: string;
  /** The site's artifact page names (`ast-pages.json` keys), for the rendered-page link. */
  pages?: ReadonlySet<string>;
  /** Relative path from this page to the site root (`""` at the root). */
  up?: string;
}

/** The raw text of a file on github.com, for the panel's source excerpt; another host gets none. */
function rawOf(blob: string): { raw?: string } {
  const m = /^https:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/(.+)$/.exec(blob);
  return m ? { raw: `https://raw.githubusercontent.com/${m[1]}/${m[2]}/${m[3]}` } : {};
}

/** The Publisher's messages, the Markdown left as text and the content review, as one {@link QaPage}. */
export function qaPageFromIg(q: FhirQa, o: IgQaViewerOptions): QaPage {
  const up = o.up ?? "";
  const checks = new Map<string, QaPageCheck>();
  const findings: QaPageFinding[] = [];
  const rank: Record<QaSeverity, number> = { fail: 0, warn: 1, advisory: 2 };
  const check = (c: QaPageCheck): void => {
    const had = checks.get(c.id);
    if (!had) checks.set(c.id, c);
    else if (rank[c.severity] < rank[had.severity]) had.severity = c.severity;
  };
  const messages = q.messages as unknown as QaMessages | undefined;
  for (const g of messages?.groups ?? []) {
    for (const m of g.messages) {
      const group = groupOf(m);
      const id = `fhir:${m.messageId ?? m.code ?? "message"}`;
      const severity = severityOf(m.severity);
      check({ id, title: titleOf(m), ...(m.code ? { what: `FHIR issue code ${m.code}` } : {}), severity, group, tool: m.source ? `IG Publisher (${m.source})` : TOOL, skill: SKILL, fixProcess: FIX_PROCESS, fixHint: FIX[group] });
      const at = m.line !== undefined ? `:${m.line}${m.col !== undefined ? `:${m.col}` : ""}` : "";
      const tracked = g.file && /^input\//.test(g.file) && o.sourceBase ? `${o.sourceBase}${g.file.split("/").map(encodeURIComponent).join("/")}` : undefined;
      const base = g.file ? g.file.replace(/^.*\//, "").replace(/\.(json|xml|fsh)$/, "") : "";
      const rendered = base && o.pages?.has(`${base}.html`) ? `${up}artifact/${base}.html` : undefined;
      findings.push({
        check: id,
        severity,
        where: `${g.file ?? "IG build"}${at}${m.path ? ` › ${m.path}` : ""}`,
        detail: m.text,
        axes: { file: fileLabel(g.file), resource: resourceOf(m, g.file) },
        ...(g.file || rendered
          ? { content: { ...(g.file ? { path: g.file } : {}), ...(rendered ? { rendered } : {}), ...(tracked ? { view: `${tracked}${m.line !== undefined ? `#L${m.line}` : ""}`, edit: tracked.replace("/blob/", "/edit/"), ...rawOf(tracked), ...(m.line !== undefined ? { line: m.line } : {}) } : {}) } }
          : {}),
        run: { report: `${up}qa.html` },
      });
    }
  }
  for (const f of q.markdown?.findings ?? []) {
    check({ id: "ig:markdown-left-as-text", title: "Markdown left as text", what: "a field the site shows as text still carries Markdown or HTML markup", severity: "warn", group: "Page content", tool: "fhir-harness/scripts/ig-markdown-qa.ts", fixHint: FIX["Page content"] });
    findings.push({ check: "ig:markdown-left-as-text", where: `${f.resource} › ${f.path}`, detail: `left as text: ${f.markup.join(", ")}; the field starts "${f.excerpt}"`, axes: { file: f.resource, resource: f.resource }, run: { report: `${up}qa.html` } });
  }
  const c = q.content;
  if (c) {
    const review = { tool: "fhir-harness/scripts/ig-content-qa.ts", skill: "ig-content-qa (fhir-harness)", group: "Page content" } as const;
    for (const h of c.patternHits) {
      check({ id: `ig:content-${h.rule}`, title: `content: ${h.rule.replace(/-/g, " ")}`, what: h.says, severity: "fail", ...review, fixHint: "Remove the text, or record a cleared review for it in qa/ig-content-qa.json with the reason." });
      findings.push({ check: `ig:content-${h.rule}`, where: `${h.where} › ${h.field}`, detail: `${h.says}: "${h.excerpt}"`, axes: { file: h.where, resource: h.where }, run: { report: `${up}qa.html` } });
    }
    for (const f of c.openFindings.filter((x) => x.status === "open")) {
      check({ id: `ig:review-${f.kind}`, title: `review: ${f.kind.replace(/-/g, " ")}`, severity: "fail", ...review, fixHint: "Correct the text, then mark the finding cleared with its reason in qa/ig-content-qa.json." });
      findings.push({ check: `ig:review-${f.kind}`, where: `${f.where} › ${f.field}`, detail: f.note, axes: { file: f.where, resource: f.where }, run: { report: `${up}qa.html` } });
    }
    for (const u of c.unreviewed ?? []) {
      check({ id: "ig:content-unreviewed", title: "text not yet reviewed", what: "text to be published that the content review did not read", severity: "warn", ...review, fixHint: "Run the content review again over the IG (ig-content-qa) and commit its sidecar." });
      findings.push({ check: "ig:content-unreviewed", where: `${u.where} › ${u.field}`, detail: `${u.where} ${u.field} changed or is new since the review, so nobody has read it for injection`, axes: { file: u.where, resource: u.where }, run: { report: `${up}qa.html` } });
    }
  }
  const p = (q.publisher ?? {}) as Record<string, unknown>;
  const run = [p.tool ? `IG Publisher ${String(p.tool)}` : undefined, p.version ? `FHIR ${String(p.version)}` : undefined, p.date ?? p.dateISO8601 ? `on ${String(p.date ?? p.dateISO8601)}` : undefined].filter(Boolean).join(", ");
  const used = new Set([...checks.values()].map((x) => x.group));
  return {
    title: o.title,
    crumb: "FHIR IG",
    groups: IG_QA_GROUPS.filter((g) => used.has(g)),
    checks: [...checks.values()],
    findings,
    axes: [
      { key: "file", label: "file" },
      { key: "resource", label: "resource" },
    ],
    ...(run ? { run } : {}),
    ...(messages ? { rawHref: `${up}${MESSAGES_HREF}` } : {}),
    contract: { label: "ig-qa-messages/v1" },
    links: [{ label: "FHIR QA page (Publisher layout)", href: `${up}qa.html` }],
    ...(messages ? {} : { manual: ["This build holds no Publisher messages: the page shows only the content checks. Rebuild the AST with a full Publisher run to see them."] }),
  };
}

/**
 * Write {@link QA_VIEWER_FILE} under `site`, when the shared renderer is in
 * the checkout. Returns what it did, for the build log; an older
 * cat-harness-tools without the renderer leaves `qa.html` the only page.
 * The artifact pages are read from the site's `assets/ast-pages.json` when
 * `o.pages` is not given.
 */
export function publishQaViewer(q: FhirQa, site: string, o: IgQaViewerOptions): string {
  let shared: typeof import("../../cat-harness-tools/pipeline/qa-report-page.ts");
  try {
    shared = createRequire(import.meta.url)("../../cat-harness-tools/pipeline/qa-report-page.ts");
  } catch {
    return "no integrated QA page: this checkout's cat-harness-tools has no qa-report-page.ts";
  }
  const listed = join(site, "assets", "ast-pages.json");
  const pages = o.pages ?? (existsSync(listed) ? new Set(Object.keys(JSON.parse(readFileSync(listed, "utf-8")) as object)) : undefined);
  const page = qaPageFromIg(q, { ...o, ...(pages ? { pages } : {}) });
  writeFileSync(join(site, QA_VIEWER_FILE), shared.renderQaReportPage(page, "file"));
  return `${QA_VIEWER_FILE}: ${page.findings.length} finding(s) in ${page.checks.length} check(s)`;
}
