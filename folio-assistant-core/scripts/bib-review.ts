/**
 * Reference review, recorded: the `bib-review` workflow's step that turns
 * one `bib-review` submission into the document's log, and the build's step
 * that publishes the log's summary beside the page.
 *
 * Skill `bib-review`; process `processes/library/reference-adjudication.bpmn`
 * (a specialisation of the harness's `adjudication.bpmn`); the record is a
 * `structured-submission` of kind `bib-review`, carried by GitHub issues.
 *
 *   bun run folio-assistant-core/scripts/bib-review.ts apply --root <folio> --event <event.json> [--summary <out.md>]
 *   bun run folio-assistant-core/scripts/bib-review.ts summary --root <folio> --doc <slug>
 *   bun run folio-assistant-core/scripts/bib-review.ts check --root <folio>
 *
 * `apply` exits 0 when it wrote something (the workflow then opens a pull
 * request), 3 when there is nothing to record (the summary says why, and is
 * posted on the issue), 2 on a fault.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

import { instanceDirectoryForGraph } from "@litlfred/cat-harness-tools/schemas/kg/cat-harness.ts";

import {
  BIB_REVIEW_FILE,
  BibReviewLogSchema,
  emptyLog,
  recordReview,
  summarizeLog,
  type BibReview,
  type BibReviewLog,
  type BibReviewSummary,
} from "../schemas/bib-review.ts";
import { buildStandaloneReference, ReferenceKeySchema, type StandaloneReferenceInput } from "../schemas/reference.ts";
import type { IssueFacts } from "../schemas/structured-submission.ts";
import { documentManifests } from "./build-document-site.ts";
import { privateStoreOf } from "./check-private-store.ts";
import { fromIssueEvent } from "./github-issue-transport.ts";

/** Where a document's review log lives. */
export function logPathFor(root: string, slug: string): string | undefined {
  const d = documentManifests(root).find((m) => m.slug === slug);
  return d ? join(dirname(d.path), BIB_REVIEW_FILE) : undefined;
}

export function readLog(path: string, slug: string): BibReviewLog {
  if (!existsSync(path)) return emptyLog(slug);
  return BibReviewLogSchema.parse(JSON.parse(readFileSync(path, "utf8")));
}

/** A document's log, summarised for its page; `undefined` when it has none. */
export function documentSummary(root: string, slug: string): BibReviewSummary | undefined {
  const p = logPathFor(root, slug);
  return p && existsSync(p) ? summarizeLog(readLog(p, slug)) : undefined;
}

/** A new work, as `buildStandaloneReference` takes it: Dublin Core first, the free text filling what it leaves. */
export function newReferenceInput(r: NonNullable<BibReview["reference"]>): StandaloneReferenceInput {
  const dc = r.dc ?? {};
  const first = (xs?: string[]) => xs?.find((x) => x.trim());
  const ids = dc.identifier ?? [];
  const doi = ids.map((i) => i.trim().replace(/^(?:doi:|https?:\/\/(?:dx\.)?doi\.org\/)/i, "")).find((i) => /^10\.\d{4,9}\//.test(i));
  const isbn = ids.map((i) => i.replace(/^isbn:?\s*/i, "")).find((i) => /^[\d-]{10,17}[\dX]?$/i.test(i.replace(/\s/g, "")));
  const url = ids.find((i) => /^https?:\/\//.test(i) && !/doi\.org\//.test(i));
  const raw = r.citation && /^\s*[@{[]/.test(r.citation) ? r.citation : undefined;
  return {
    ...(r.key ? { key: r.key } : {}),
    ...(raw ? { raw } : {}),
    ...(first(dc.title) ? { title: first(dc.title) } : !raw && r.citation ? { title: r.citation.replace(/\s+/g, " ").slice(0, 300) } : {}),
    ...(dc.creator?.length ? { authors: dc.creator } : {}),
    ...(first(dc.date) ? { issued: first(dc.date) } : {}),
    ...(first(dc.publisher) ? { publisher: first(dc.publisher) } : {}),
    ...(first(dc.language) ? { language: first(dc.language) } : {}),
    ...(doi ? { DOI: doi } : {}),
    ...(isbn ? { ISBN: isbn } : {}),
    ...(url ? { URL: url } : {}),
    ...(r.citation && !raw ? { note: `As cited by the reviewer: ${r.citation.replace(/\s+/g, " ").slice(0, 500)}` } : {}),
    provenance: "authored",
  };
}

export interface ApplyResult {
  wrote: string[];
  summary: string;
  code: 0 | 2 | 3;
}

/** One issue's review, recorded. Pure apart from the files it names in `wrote`. */
export function applyReview(root: string, review: BibReview, issue: IssueFacts): ApplyResult {
  const path = logPathFor(root, review.content);
  if (!path) return { wrote: [], code: 3, summary: `Nothing recorded: this repository has no document \`${review.content}\`.` };
  const log = recordReview(readLog(path, review.content), review, issue);
  const entry = log.entries.find((e) => e.issue === issue.number)!;
  const wrote: string[] = [];
  let newKey: string | undefined;
  writeFileSync(path, `${JSON.stringify(log, null, 1)}\n`);
  wrote.push(relative(root, path));
  const lines = [
    `Recorded #${issue.number} in \`${relative(root, path)}\` as **${entry.standing}** (${issue.association.toLowerCase()} @${issue.login}).`,
    entry.standing === "proposed" ? "Only an owner, member or collaborator's review is adjudicated; this one is kept as a proposal beside the others." : "",
  ];
  // A new work, adjudicated: its reference node, so the block can cite it.
  if (review.action === "add-reference" && review.reference && entry.standing === "adjudicated") {
    const built = buildStandaloneReference(newReferenceInput(review.reference));
    newKey = built.node.id;
    const node = review.reference.pdf
      ? { ...built.jsonldNode, sources: [{ url: review.reference.pdf, kind: "pinned", format: "application/pdf", access: "open" as const, label: "open-access PDF (from the review)" }] }
      : built.jsonldNode;
    const dir = (() => {
      try {
        return instanceDirectoryForGraph(root, "references");
      } catch {
        return undefined;
      }
    })() ?? join(root, "references");
    const file = join(dir, `${built.node.id}.jsonld`);
    if (existsSync(file)) lines.push(`A reference \`${built.node.id}\` already exists at \`${relative(root, file)}\`; it was not overwritten. Check it is the same work.`);
    else {
      mkdirSync(dir, { recursive: true });
      writeFileSync(file, `${JSON.stringify(node, null, 2)}\n`);
      wrote.push(relative(root, file));
      lines.push(`New reference node \`${built.node.id}\` at \`${relative(root, file)}\`.`);
    }
  }
  if (review.action === "add-reference" && entry.standing === "adjudicated")
    lines.push(`To finish: cite it in \`${review.block}\`${review.source ? ` (\`${review.source}\`)` : ""} with \`\\cite{${review.key ?? newKey ?? "<key>"}}\`.`);
  if (review.ingest === "deep") {
    const restricted = review.provenance ? review.provenance.access !== "open" : review.reference?.pdf === undefined;
    const store = privateStoreOf(root);
    lines.push(
      restricted
        ? `Asked to ingest the source deeply. It is not recorded as open, so its copy is held in the folio's PRIVATE document store${store ? ` (\`${store.repo}\`)` : " (none is declared yet: see the `private-document-store` skill)"}, never in the public library: ingest only the located part${review.provenance ? ` (p. ${review.provenance.page}${review.provenance.toPage ? `–${review.provenance.toPage}` : ""})` : ""}, in the folio's own words or a sentence-or-two excerpt, and add it to the entry's \`private-copy.json\` \`ingested\` list.`
        : "Asked to ingest the source deeply: run the `l1-document-ingestion` skill on it once its copy is held (`library/<slug>/`).",
    );
  }
  return { wrote, code: 0, summary: lines.filter(Boolean).join("\n\n") };
}

if (import.meta.main) {
  const [cmd, ...args] = process.argv.slice(2);
  const opt = (n: string) => {
    const i = args.indexOf(`--${n}`);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const root = resolve(opt("root") ?? process.cwd());
  if (cmd === "apply") {
    const say = (code: number, text: string) => {
      if (opt("summary")) writeFileSync(opt("summary")!, `${text}\n`);
      console.log(text);
      process.exit(code);
    };
    const r = fromIssueEvent(JSON.parse(readFileSync(opt("event")!, "utf8")), "bib-review");
    if (!r.ok) say(3, `Nothing recorded from this issue: ${r.error}.`);
    else {
      try {
        const out = applyReview(root, r.record as BibReview, r.issue);
        say(out.code, out.summary);
      } catch (e) {
        say(2, `The review could not be recorded: ${(e as Error).message}`);
      }
    }
  } else if (cmd === "summary") {
    console.log(JSON.stringify(documentSummary(root, opt("doc") ?? "") ?? null, null, 1));
  } else if (cmd === "check") {
    let bad = 0;
    for (const d of documentManifests(root)) {
      const p = join(dirname(d.path), BIB_REVIEW_FILE);
      if (!existsSync(p)) continue;
      const r = BibReviewLogSchema.safeParse(JSON.parse(readFileSync(p, "utf8")));
      if (!r.success || r.data.content !== d.slug) {
        bad++;
        console.error(`✗ ${relative(root, p)}: ${r.success ? `content is \`${r.data.content}\`, not \`${d.slug}\`` : r.error.issues[0]?.message}`);
      }
      else for (const e of r.data.entries) if (e.review.key && !ReferenceKeySchema.safeParse(e.review.key).success) bad++;
    }
    if (bad) process.exit(1);
    console.log("✓ every reference-review log is valid");
  } else {
    console.log("usage: bib-review.ts apply --root <folio> --event <event.json> [--summary <out.md>] | summary --root <folio> --doc <slug> | check --root <folio>");
    process.exit(cmd ? 2 : 0);
  }
}
