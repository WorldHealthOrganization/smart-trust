/**
 * QA check: every kind of content this layer's knowledge graph holds has a
 * review process, an adjudication process (an instance of the harness's
 * `adjudication.bpmn`) with its declared answers, and a submission kind — the
 * tool a reviewer files with. Owner, 2026-12-10: *"Make it a QA check whether
 * content in the KG has specific adjudication process and tool."*
 *
 * The bindings are `schemas/review-binding.ts`. This check reads, for each
 * content kind (every typology this layer declares with `holds: "content"`,
 * and `document-block` when the layer has a content adapter):
 *
 * | finding | when |
 * |---|---|
 * | ✗ `unbound` | the kind has no binding at all |
 * | ✗ `process-missing` | a named diagram, or the process id in it, does not exist |
 * | ✗ `codes-missing` | the adjudication's code list does not exist in this layer or the harness |
 * | ✗ `codes-differ` | the adjudication instance declares answers that are not exactly its code list's |
 * | ✗ `submission-missing` | a named submission kind is not registered (`schemas/submission-kinds.ts`) |
 * | ✗ `skill-missing` | a named skill has no file in this layer or the harness |
 * | ⚠ `pending` | the kind is bound as pending, with its reason; a failure only with `--strict` |
 *
 *   bun run folio-assistant-core/scripts/check-review-bindings.ts [--strict] [--json]
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { DOCUMENT_BLOCK, isBound, REVIEW_BINDINGS, type ReviewBinding } from "../schemas/review-binding.ts";
import { SUBMISSION_KINDS } from "../schemas/submission-kinds.ts";

export type FindingCode = "unbound" | "process-missing" | "codes-missing" | "codes-differ" | "submission-missing" | "skill-missing" | "pending";
export interface Finding {
  contentKind: string;
  code: FindingCode;
  severity: "fail" | "warn";
  message: string;
}

const HERE = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** The content kinds the layer at `root` holds. */
export function contentKinds(root: string): string[] {
  const out: string[] = [];
  const dir = join(root, "typologies");
  if (existsSync(dir))
    for (const f of readdirSync(dir).filter((x) => x.endsWith(".json")).sort()) {
      const t = JSON.parse(readFileSync(join(dir, f), "utf8")) as { kind?: string; holds?: string };
      if (t.kind && t.holds === "content") out.push(t.kind);
    }
  if (existsSync(join(root, "content-adapters")) && readdirSync(join(root, "content-adapters")).some((f) => f.endsWith(".json"))) out.unshift(DOCUMENT_BLOCK);
  return out;
}

function walk(dir: string, hit: (p: string) => void, depth = 0): void {
  if (depth > 8 || !existsSync(dir)) return;
  for (const e of readdirSync(dir)) {
    if (e === "node_modules" || e.startsWith(".")) continue;
    const p = join(dir, e);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, hit, depth + 1);
    else hit(p);
  }
}

export interface CheckOptions {
  /** This layer's root. */
  root?: string;
  /** The index root the `<layer>/<path>` names resolve against: the layer's parent. */
  indexRoot?: string;
  bindings?: readonly ReviewBinding[];
}

export function checkReviewBindings(opts: CheckOptions = {}): Finding[] {
  const root = opts.root ?? HERE;
  const indexRoot = opts.indexRoot ?? resolve(root, "..");
  const bindings = opts.bindings ?? REVIEW_BINDINGS;
  const findings: Finding[] = [];
  const fail = (contentKind: string, code: FindingCode, message: string) => findings.push({ contentKind, code, severity: "fail", message });

  // What exists to be named: skills, code lists.
  const skills = new Set<string>();
  const codeLists = new Map<string, string[]>();
  for (const layer of [root, join(indexRoot, "cat-harness"), join(indexRoot, "cat-harness-tools")]) {
    for (const d of ["skills", "library", "processes", "sdlc", "board", "dsa", "library-extras"])
      walk(join(layer, d), (p) => {
        if (!p.endsWith(".md")) return;
        const m = /^---\n[\s\S]*?^name:\s*["']?([\w-]+)/m.exec(readFileSync(p, "utf8").slice(0, 600));
        if (m) skills.add(m[1]!);
      });
    const cl = join(layer, "code-lists");
    if (existsSync(cl))
      for (const f of readdirSync(cl).filter((x) => x.endsWith(".json"))) {
        const j = JSON.parse(readFileSync(join(cl, f), "utf8")) as { id?: string; codes?: { code: string }[] };
        if (j.id) codeLists.set(j.id, (j.codes ?? []).map((c) => c.code));
      }
  }
  const diagram = (file: string): string | undefined => {
    const p = join(indexRoot, file);
    return existsSync(p) ? readFileSync(p, "utf8") : undefined;
  };
  const hasProcess = (xml: string, id: string) => new RegExp(`<(?:bpmn:)?process\\s+id="${id}"`).test(xml);

  const byKind = new Map(bindings.map((b) => [b.contentKind, b]));
  for (const kind of contentKinds(root)) {
    const b = byKind.get(kind);
    if (!b) {
      fail(kind, "unbound", `content kind \`${kind}\` has no review binding: add one to schemas/review-binding.ts (bound to a process, or pending with the reason)`);
      continue;
    }
    if (!isBound(b)) {
      findings.push({ contentKind: kind, code: "pending", severity: "warn", message: `\`${kind}\` has no review/adjudication process yet: ${b.pending}` });
      continue;
    }
    for (const [what, ref] of [["review", b.review], ["adjudication", b.adjudication]] as const) {
      const xml = diagram(ref.file);
      if (!xml) fail(kind, "process-missing", `${what} diagram \`${ref.file}\` does not exist`);
      else if (!hasProcess(xml, ref.process)) fail(kind, "process-missing", `${what} diagram \`${ref.file}\` has no process \`${ref.process}\``);
    }
    const codes = codeLists.get(b.adjudication.codeList);
    if (!codes) fail(kind, "codes-missing", `code list \`${b.adjudication.codeList}\` is in neither this layer's nor the harness's code-lists/`);
    const xml = diagram(b.adjudication.file);
    if (xml && codes) {
      // The instance's own declaration of the answers it asks the shared adjudication for.
      const decl = [...xml.matchAll(/processes:adjudication\s+codes="([^"]+)"\s+list="([^"]+)"/g)].filter((m) => m[2] === b.adjudication.codeList);
      if (!decl.length) fail(kind, "codes-differ", `\`${b.adjudication.file}\` never asks the shared adjudication with list \`${b.adjudication.codeList}\``);
      for (const m of decl) {
        const declared = m[1]!.trim().split(/\s+/).sort().join(" ");
        if (declared !== [...codes].sort().join(" ")) fail(kind, "codes-differ", `\`${b.adjudication.file}\` declares \`${m[1]}\`, list \`${b.adjudication.codeList}\` holds \`${codes.join(" ")}\``);
      }
    }
    for (const s of b.submission) if (!SUBMISSION_KINDS[s]) fail(kind, "submission-missing", `submission kind \`${s}\` is not registered in schemas/submission-kinds.ts`);
    for (const s of b.skills) if (!skills.has(s)) fail(kind, "skill-missing", `skill \`${s}\` has no file in this layer or the harness`);
  }
  for (const b of bindings)
    if (!contentKinds(root).includes(b.contentKind)) fail(b.contentKind, "unbound", `binding for \`${b.contentKind}\`, which is not a content kind of this layer`);
  return findings;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const findings = checkReviewBindings();
  const failed = findings.filter((f) => f.severity === "fail" || (args.includes("--strict") && f.code === "pending"));
  if (args.includes("--json")) console.log(JSON.stringify({ findings }, null, 1));
  else {
    for (const f of findings) console[f.severity === "fail" ? "error" : "log"](`${f.severity === "fail" ? "✗" : "⚠"} ${f.contentKind}: ${f.message}`);
    const kinds = contentKinds(HERE);
    console.log(`${failed.length ? "✗" : "✓"} ${kinds.length} content kind(s): ${kinds.length - findings.filter((f) => f.code === "pending").length} bound to a review and adjudication process and a submission tool, ${findings.filter((f) => f.code === "pending").length} pending`);
  }
  process.exit(failed.length ? 1 : 0);
}
