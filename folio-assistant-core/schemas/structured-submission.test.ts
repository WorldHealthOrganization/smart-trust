import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { issueBody as harnessTranslationIssueBody } from "@litlfred/cat-harness-tools/scripts/lib/translation-adjudication.ts";

import { issueFormYaml, parseSubmission, submissionBody } from "./structured-submission.ts";
import { bibReviewKind, blockErrorKind, blockFeedbackKind, blockReproducerKind, blockQuestionKind, blockSuggestionKind, kindOfIssue, panelForm, panelKinds, translationAdjudicationKind } from "./submission-kinds.ts";
import { defaultBlockActions } from "../scripts/build-document-site.ts";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import type { BibReview } from "./bib-review.ts";
import { fromIssueEvent, ghCreateArgs, issueUrl, MAX_ISSUE_URL } from "../scripts/github-issue-transport.ts";
import { staleForms } from "../scripts/issue-forms.ts";

const review: BibReview = {
  $schema: "folio-bib-review/v1",
  action: "adjudicate",
  content: "dpi-h-ra",
  block: "prose:2-1-a8e0",
  source: "folio/dpi-h-ra/ch2/p.md",
  key: "who2021",
  verdict: "partially-supports",
  actor: [{ kind: "agent", name: "bib-qa" }, { kind: "person" }],
  feedback: "Only the first half of the claim is on p. 12.",
  provenance: {
    page: 12,
    head: "Digital public infrastructure",
    tail: "shared systems.",
    quote: "Digital public infrastructure  is a set of shared systems.",
    access: "open",
    retrieved: "2026-12-10T09:30:00Z",
    fixity: { sha256: "a".repeat(64) },
    regions: [{ x: 0.1, y: 0.2, w: 0.5, h: 0.02 }],
  },
};

describe("structured submission: one contract, GitHub as the transport", () => {
  test("recordRoundTrips", () => {
    const body = submissionBody(bibReviewKind, review, { url: "https://o.github.io/r/doc/#prose" });
    expect(body).toContain("```json bib-review");
    expect(body).toContain("**Verdict:** partially-supports");
    expect(body).toContain("> Digital public infrastructure is a set of shared systems.");
    const p = parseSubmission(bibReviewKind, body);
    expect(p.ok && p.from).toBe("record");
    expect(p.ok && p.record).toEqual(review);
  });

  test("invalidRecordRefused", () => {
    expect(() => submissionBody(bibReviewKind, { ...review, verdict: undefined })).toThrow();
    const body = "```json bib-review\n" + JSON.stringify({ ...review, feedback: undefined, verdict: "does-not-support" }) + "\n```";
    const p = parseSubmission(bibReviewKind, body);
    expect(p.ok).toBe(false);
    expect(!p.ok && p.error).toContain("says why");
    expect(parseSubmission(bibReviewKind, "no record here").ok).toBe(false);
    expect(parseSubmission(bibReviewKind, body + "\n" + body).ok).toBe(false);
  });

  test("formReadBackIntoRecord", () => {
    // GitHub renders a submitted form as ### sections.
    const body = [
      "### Content", "", "dpi-h-ra", "", "### Block", "", "prose:2-1-a8e0", "", "### Source", "", "_No response_", "",
      "### What is this?", "", "add-reference", "", "### Reference key", "", "_No response_", "", "### Verdict", "", "_No response_", "",
      "### Reviewed by", "", "- [x] person", "- [ ] agent", "", "### Feedback", "", "The block quotes this report.", "",
      "### Provenance: page", "", "4", "", "### Provenance: is the source open?", "", "restricted", "",
      "### Provenance: retrieved", "", "2026-12-10T09:30:00Z", "", "### Provenance: first words", "", "Shared digital systems", "",
      "### New reference: citation", "", "WHO (2024) Digital public infrastructure for health.", "",
      "### New reference: dc:creator", "", "World Health Organization", "", "### New reference: dc:identifier", "", "https://iris.who.int/handle/10665/1", "doi:10.1000/xyz", "",
      "### New reference: dc:date", "", "2024", "", "### Take into the knowledge graph", "", "deep",
    ].join("\n");
    const p = parseSubmission(bibReviewKind, body);
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    expect(p.from).toBe("form");
    expect(p.record.actor).toEqual([{ kind: "person" }]);
    expect(p.record.provenance).toEqual({ page: 4, head: "Shared digital systems", access: "restricted", retrieved: "2026-12-10T09:30:00Z" });
    expect(p.record.reference?.dc?.identifier).toEqual(["https://iris.who.int/handle/10665/1", "doi:10.1000/xyz"]);
    expect(p.record.reference?.citation).toContain("WHO (2024)");
    expect(p.record.ingest).toBe("deep");
  });

  test("formsGeneratedFromKinds", () => {
    expect(staleForms()).toEqual([]);
    const committed = readFileSync(join(import.meta.dir, "..", "templates", "issue-forms", "block-feedback.yml"), "utf8");
    expect(committed).toBe(issueFormYaml(blockFeedbackKind));
    // The ids the harness's feedback link prefills, and the review sheet reads, are kept.
    for (const id of ["content", "section", "block", "url", "source", "type", "comment"]) expect(committed).toMatch(new RegExp(`^    id: ${id}$`, "m"));
  });

  test("feedbackKindsFromForms", () => {
    // Each panel kind is read back from its own form, by its own contract.
    const q = parseSubmission(blockQuestionKind, ["### Content", "", "doc", "", "### Block", "", "prose:x", "", "### Your question", "", "Why does q > 1?", "", "### What you read or tried", "", "_No response_"].join("\n"));
    expect(q.ok && q.record).toEqual({ content: "doc", block: "prose:x", question: "Why does q > 1?" });
    const e = parseSubmission(blockErrorKind, ["### Section", "", "Introduction", "", "### What kind of error?", "", "Typo or wording", "", "### What is wrong", "", "teh"].join("\n"));
    expect(e.ok && e.record).toEqual({ section: "Introduction", category: "Typo or wording", what: "teh" });
    // One reproducer kind whatever the language: the language is a tag.
    expect(panelForm(blockReproducerKind).filter((f) => f.mono).map((f) => f.id)).toEqual(["code", "output"]);
    const r = parseSubmission(blockReproducerKind, ["### Block", "", "prop:x", "", "### Language", "", "Rust", "", "### What is wrong", "", "off by one", "", "### Code that shows it", "", "fn main() {}", "", "### Command and output", "", "cargo run"].join("\n"));
    expect(r.ok && r.record).toEqual({ block: "prop:x", language: "Rust", problem: "off by one", code: "fn main() {}", output: "cargo run" });
    expect(parseSubmission(blockErrorKind, "### What kind of error?\n\nNot a category\n\n### What is wrong\n\nx").ok).toBe(false);
    // The panel offers a button for each kind whose form the folio installed, in order.
    expect(panelKinds().map((k) => k.name)).toEqual(["block-question", "block-error", "block-reproducer", "block-feedback"]);
    const root = mkdtempSync(join(tmpdir(), "fk-"));
    expect(defaultBlockActions(root, { repo: "o/r" }).feedbackKinds).toBeUndefined();
    mkdirSync(join(root, ".github", "ISSUE_TEMPLATE"), { recursive: true });
    for (const k of [blockErrorKind, blockQuestionKind]) writeFileSync(join(root, ".github", "ISSUE_TEMPLATE", `${k.name}.yml`), issueFormYaml(k));
    const kinds = defaultBlockActions(root, { repo: "o/r" }).feedbackKinds!;
    expect(kinds.map((k) => k.name)).toEqual(["block-question", "block-error"]);
    expect(kinds[0]).toMatchObject({ template: "block-question.yml", title: "Question", heading: "❓ Ask a question" });
    expect(kinds[0]!.fields).toEqual(["content", "section", "block", "url", "source", "question", "tried"]);
    // A folio's own form joins the panel from .github/feedback-panel.json, in order.
    writeFileSync(join(root, ".github", "ISSUE_TEMPLATE", "lean-counterexample.yml"), "name: L\nbody:\n  - type: input\n    id: declaration\n");
    writeFileSync(join(root, ".github", "feedback-panel.json"), JSON.stringify([{ form: "lean-counterexample.yml", heading: "∀ Lean counterexample", explain: "x", word: "Lean counterexample", order: 15, prefill: { declaration: "block" } }]));
    const withOwn = defaultBlockActions(root, { repo: "o/r" }).feedbackKinds!;
    expect(withOwn.map((k) => k.name)).toEqual(["block-question", "lean-counterexample", "block-error"]);
    expect(withOwn[1]).toMatchObject({ fields: ["declaration"], prefill: { declaration: "block" } });
    // The panel draws each form itself: the kind's own, or the folio's read from its YAML.
    expect(kinds[0]!.form!.find((f) => f.id === "question")).toMatchObject({ type: "textarea", required: true });
    expect(withOwn[1]!.form).toEqual([{ id: "declaration", label: "declaration", type: "input" }]);
    writeFileSync(join(root, ".github", "feedback-panel.json"), JSON.stringify([{ form: "x.yml" }]));
    expect(() => defaultBlockActions(root, { repo: "o/r" })).toThrow();
  });

  test("suggestionFromEditor", () => {
    // The ✍ editor's change is a kind of its own, with no panel button.
    expect(panelKinds().map((k) => k.name)).not.toContain("block-suggestion");
    const s = parseSubmission(blockSuggestionKind, ["### Block", "", "prose:x", "", "### Suggested change", "", "```diff", "-old", "+new", "```", "", "### Why", "", "Clearer."].join("\n"));
    expect(s.ok && s.record).toEqual({ block: "prose:x", change: "-old\n+new", why: "Clearer." });
    expect(issueFormYaml(blockSuggestionKind)).toContain("render: diff");
    // The page config names its form only once the folio installed it.
    const root = mkdtempSync(join(tmpdir(), "sg-"));
    expect(defaultBlockActions(root, { repo: "o/r" }).suggestTemplate).toBeUndefined();
    mkdirSync(join(root, ".github", "ISSUE_TEMPLATE"), { recursive: true });
    writeFileSync(join(root, ".github", "ISSUE_TEMPLATE", "block-suggestion.yml"), issueFormYaml(blockSuggestionKind));
    expect(defaultBlockActions(root, { repo: "o/r" }).suggestTemplate).toBe("block-suggestion.yml");
  });

  test("harnessTranslationRecordReadable", () => {
    const payload = { schema: "translation-adjudication/v1", repository: "o/r", layer: "dpi-h-ra", translations: "translations/", items: [{ locale: "fr", catalogue: "translations/fr/a.po", verdict: "acceptable" }] };
    const body = harnessTranslationIssueBody(payload as never);
    const p = parseSubmission(translationAdjudicationKind, body);
    expect(p.ok).toBe(true);
    expect(p.ok && (p.record as { layer: string }).layer).toBe("dpi-h-ra");
  });

  test("transportPlans", () => {
    const plan = issueUrl("o/r", bibReviewKind, review);
    expect(plan.mode).toBe("url");
    const u = new URL(plan.url);
    expect(u.searchParams.get("labels")).toBe("bib-review");
    expect(u.searchParams.get("title")).toBe("[bib review] partially-supports [dpi-h-ra]: who2021 — prose:2-1-a8e0");
    const long = issueUrl("o/r", bibReviewKind, { ...review, feedback: "x".repeat(5000) });
    expect(long.mode).toBe("paste");
    expect(long.url.length).toBeLessThanOrEqual(MAX_ISSUE_URL);
    expect(() => issueUrl("not a repo", bibReviewKind, review)).toThrow();
    const gh = ghCreateArgs("o/r", bibReviewKind, review);
    expect(gh.args.slice(0, 4)).toEqual(["issue", "create", "--repo", "o/r"]);
    expect(gh.args).toContain("--body-file");
    expect(readFileSync(gh.bodyFile, "utf8")).toContain("```json bib-review");
  });

  test("filerFromTransportNotBody", () => {
    const body = submissionBody(bibReviewKind, review);
    const ev = { issue: { number: 7, title: "[bib review] x", labels: [], body, user: { login: "ana" }, author_association: "CONTRIBUTOR", created_at: "2026-12-10T10:00:00Z" } };
    const r = fromIssueEvent(ev);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.kind.name).toBe("bib-review");
    expect(r.issue).toEqual({ number: 7, login: "ana", association: "CONTRIBUTOR", at: "2026-12-10T10:00:00Z" });
    expect(kindOfIssue({ labels: [{ name: "feedback" }] })?.name).toBe("block-feedback");
    expect(fromIssueEvent({ issue: { number: 1, title: "hello", body: "" } }).ok).toBe(false);
  });
});
