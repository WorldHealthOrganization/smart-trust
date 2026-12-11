/**
 * GitHub issues as the TRANSPORT of a structured submission — and nothing
 * more. What a record is, and what a process does with it, are the
 * contract's (`schemas/structured-submission.ts`) and the process's; this
 * module only carries a record to a repository's issues and back.
 *
 * Three ways onto the transport, one record:
 * - a page: {@link issueUrl}, a prefilled new-issue URL, or, past GitHub's
 *   URL limit, a short URL and the body to paste (copy-then-open);
 * - an agent: {@link ghCreateArgs}, `gh issue create` with the body in a file
 *   (never on a command line: free text is never a command-line word);
 * - a person on GitHub: the kind's issue form (`scripts/issue-forms.ts`).
 *
 * And one way off it: {@link fromIssueEvent} reads a workflow's `issues`
 * event into the kind, the record, and the facts the process needs about who
 * filed it — read from GitHub (`author_association`), never from the body.
 *
 * Tool `structured-submission`; skill `structured-submission`.
 */
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { parseSubmission, submissionBody, type IssueFacts, type SubmissionKind } from "../schemas/structured-submission.ts";
import { SUBMISSION_KINDS, kindOfIssue } from "../schemas/submission-kinds.ts";

/** GitHub's practical limit on a new-issue URL. */
export const MAX_ISSUE_URL = 7500;
const REPO_RE = /^[\w.-]+\/[\w.-]+$/;

export type IssuePlan =
  | { mode: "url"; url: string; title: string; body: string }
  /** Too long for a URL: open `url` (title only) and paste `body`. */
  | { mode: "paste"; url: string; title: string; body: string };

/** How a page files a record: a prefilled URL, or copy-then-open. */
export function issueUrl<T>(repo: string, kind: SubmissionKind<T>, record: T, ctx: { url?: string } = {}): IssuePlan {
  if (!REPO_RE.test(repo)) throw new Error(`not an owner/name repository: ${repo}`);
  const title = kind.recordTitle(kind.schema.parse(record));
  const body = submissionBody(kind, record, ctx);
  const base = `https://github.com/${repo}/issues/new?`;
  const url = base + new URLSearchParams({ title, body, labels: kind.label }).toString();
  if (url.length <= MAX_ISSUE_URL) return { mode: "url", url, title, body };
  return { mode: "paste", url: base + new URLSearchParams({ title, body: "(Paste the record from your clipboard here.)", labels: kind.label }).toString(), title, body };
}

/** How an agent files a record: `gh` arguments, the body written to a file. */
export function ghCreateArgs<T>(repo: string, kind: SubmissionKind<T>, record: T, ctx: { url?: string; dir?: string } = {}): { args: string[]; bodyFile: string } {
  if (!REPO_RE.test(repo)) throw new Error(`not an owner/name repository: ${repo}`);
  const dir = ctx.dir ?? mkdtempSync(join(tmpdir(), "submission-"));
  const bodyFile = join(dir, `${kind.name}.md`);
  writeFileSync(bodyFile, `${submissionBody(kind, record, ctx)}\n`);
  return { args: ["issue", "create", "--repo", repo, "--title", kind.recordTitle(kind.schema.parse(record)), "--label", kind.label, "--body-file", bodyFile], bodyFile };
}

export type FromIssue<T = unknown> =
  | { ok: true; kind: SubmissionKind<T>; record: T; from: "record" | "form"; issue: IssueFacts }
  | { ok: false; kind?: SubmissionKind<T>; error: string; issue?: IssueFacts };

/** A workflow's `issues` event, read into its kind, record and filer. */
export function fromIssueEvent(event: unknown, only?: string): FromIssue {
  const issue = (event as { issue?: Record<string, unknown> })?.issue;
  if (!issue) return { ok: false, error: "the event carries no issue" };
  const user = issue.user as { login?: string } | undefined;
  const facts: IssueFacts = {
    number: Number(issue.number),
    login: String(user?.login ?? ""),
    association: String(issue.author_association ?? "NONE"),
    at: String(issue.created_at ?? new Date().toISOString()),
  };
  const kind = only ? SUBMISSION_KINDS[only] : kindOfIssue(issue as { title?: string; labels?: { name?: string }[] });
  if (!kind) return { ok: false, error: only ? `no submission kind \`${only}\`` : "the issue is not a structured submission of any known kind", issue: facts };
  const p = parseSubmission(kind, issue.body as string | undefined);
  if (!p.ok) return { ok: false, kind, error: p.error, issue: facts };
  return { ok: true, kind, record: p.record, from: p.from, issue: facts };
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const opt = (n: string) => {
    const i = args.indexOf(`--${n}`);
    return i >= 0 ? args[i + 1] : undefined;
  };
  if (args.includes("--help") || args.length === 0) {
    console.log(
      "usage: bun run folio-assistant-core/scripts/github-issue-transport.ts --kind <name> --record <file.json> --repo <owner/name> [--url <page url>] [--create]\n" +
        "       bun run folio-assistant-core/scripts/github-issue-transport.ts --event <event.json> [--kind <name>]\n" +
        `kinds: ${Object.keys(SUBMISSION_KINDS).join(", ")}`,
    );
    process.exit(0);
  }
  if (opt("event")) {
    const r = fromIssueEvent(JSON.parse(readFileSync(opt("event")!, "utf8")), opt("kind"));
    console.log(JSON.stringify(r.ok ? { kind: r.kind.name, from: r.from, record: r.record, issue: r.issue } : { kind: r.kind?.name, error: r.error, issue: r.issue }, null, 1));
    process.exit(r.ok ? 0 : 3);
  }
  const kind = SUBMISSION_KINDS[opt("kind") ?? ""];
  if (!kind) {
    console.error(`✗ --kind must be one of: ${Object.keys(SUBMISSION_KINDS).join(", ")}`);
    process.exit(2);
  }
  const record = JSON.parse(readFileSync(opt("record") ?? "/dev/stdin", "utf8"));
  const parsed = kind.schema.safeParse(record);
  if (!parsed.success) {
    console.error(`✗ the record is not a valid ${kind.name}: ${parsed.error.issues.map((i) => `${i.path.join(".") || "record"}: ${i.message}`).join("; ")}`);
    process.exit(1);
  }
  const repo = opt("repo") ?? process.env.GITHUB_REPOSITORY ?? "";
  if (args.includes("--create")) {
    const { args: gh } = ghCreateArgs(repo, kind, parsed.data, { url: opt("url") });
    const r = Bun.spawnSync(["gh", ...gh], { stdout: "inherit", stderr: "inherit" });
    process.exit(r.exitCode ?? 1);
  }
  const plan = issueUrl(repo, kind, parsed.data, { url: opt("url") });
  console.log(JSON.stringify(plan, null, 1));
}
