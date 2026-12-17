import { describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { BibReviewSchema, emptyLog, FAIR_USE_QUOTE_MAX, ProvenanceSnapshotSchema, recordReview, summarizeLog, type BibReview } from "./bib-review.ts";
import { applyReview, newReferenceInput } from "../scripts/bib-review.ts";
import { bibReviewScript, sharedHelpersJs } from "../scripts/bib-review-runtime.ts";
import { checkReviewBindings, contentKinds } from "../scripts/check-review-bindings.ts";
import { REVIEW_BINDINGS } from "./review-binding.ts";

const base = { $schema: "folio-bib-review/v1", content: "doc", block: "prose:1-a", key: "who2021" } as const;
const at = (n: number) => `2026-12-${String(n).padStart(2, "0")}T10:00:00Z`;
const facts = (number: number, association = "COLLABORATOR", day = number) => ({ number, login: `u${number}`, association, at: at(day) });

describe("bib-review: reference review on a block", () => {
  test("contractRules", () => {
    const ok = (r: unknown) => BibReviewSchema.safeParse(r).success;
    expect(ok({ ...base, action: "adjudicate", verdict: "supports", actor: [{ kind: "person" }] })).toBe(true);
    expect(ok({ ...base, action: "adjudicate", actor: [{ kind: "person" }] })).toBe(false); // no verdict
    expect(ok({ ...base, action: "adjudicate", verdict: "wrong-reference", actor: [{ kind: "person" }] })).toBe(false); // no reason
    expect(ok({ ...base, action: "feedback", verdict: "supports", feedback: "x", actor: [{ kind: "person" }] })).toBe(false); // verdict on feedback
    expect(ok({ ...base, action: "adjudicate", verdict: "supports", actor: [{ kind: "system" }] })).toBe(false); // only person or agent
    const at = "2026-12-10T09:30:00Z";
    expect(ok({ ...base, action: "provenance", actor: [{ kind: "agent" }], provenance: { page: 3, head: "q", retrieved: at } })).toBe(true);
    const add = { $schema: "folio-bib-review/v1", content: "doc", block: "prose:1-a", action: "add-reference", actor: [{ kind: "person" }] };
    expect(ok({ ...add, key: "k1" })).toBe(true);
    expect(ok({ ...add, reference: { citation: "Smith 2020" } })).toBe(true);
    expect(ok({ ...add, reference: { dc: { title: ["A report"] } } })).toBe(true);
    expect(ok({ ...add, reference: { dc: { creator: ["Smith"] } } })).toBe(false); // nothing to find it by
    expect(ok({ ...add, key: "k1", reference: { citation: "x" } })).toBe(false); // both
  });

  test("standingFromAssociation", () => {
    const r = { ...base, action: "feedback", feedback: "x", actor: [{ kind: "person" }] } as BibReview;
    let log = recordReview(emptyLog("doc"), r, facts(1, "NONE"));
    log = recordReview(log, r, facts(2, "OWNER"));
    expect(log.entries.map((e) => e.standing)).toEqual(["proposed", "adjudicated"]);
    // An edited issue replaces its entry.
    log = recordReview(log, { ...r, feedback: "y" }, facts(1, "NONE"));
    expect(log.entries.length).toBe(2);
    expect(() => recordReview(log, { ...r, content: "other" }, facts(3))).toThrow();
  });

  test("summaryStatusAndDispute", () => {
    const v = (verdict: string, kind: "person" | "agent", feedback = "why") => ({ ...base, action: "adjudicate", verdict, feedback, actor: [{ kind }] }) as BibReview;
    let log = recordReview(emptyLog("doc"), v("supports", "agent"), facts(1));
    expect(summarizeLog(log).blocks["prose:1-a"]!.refs.who2021!.status).toBe("agent");
    log = recordReview(log, v("supports", "person"), facts(2));
    const s1 = summarizeLog(log).blocks["prose:1-a"]!.refs.who2021!;
    expect(s1.status).toBe("person+agent");
    expect(s1.disputed).toBeUndefined();
    log = recordReview(log, v("does-not-support", "agent"), facts(3));
    const s2 = summarizeLog(log).blocks["prose:1-a"]!.refs.who2021!;
    expect(s2.disputed).toBe(true);
    expect(s2.verdict).toBe("does-not-support");
    // A proposal never counts as adjudicated.
    const p = summarizeLog(recordReview(emptyLog("doc"), v("supports", "person"), facts(4, "NONE"))).blocks["prose:1-a"]!.refs.who2021!;
    expect(p.status).toBe("proposed");
  });

  test("provenanceLocatesNotCopies", () => {
    const at = "2026-12-10T09:30:00Z";
    const ok = (p: unknown) => ProvenanceSnapshotSchema.safeParse(p).success;
    expect(ok({ page: 2, head: "The first words", tail: "the last words", length: 4200, retrieved: at, fixity: { sha256: "b".repeat(64) } })).toBe(true);
    expect(ok({ page: 2, head: "x", retrieved: at, access: "open", quote: "A short open passage." })).toBe(true);
    expect(ok({ page: 2, head: "x", retrieved: at, quote: "A short passage of a source that is not open." })).toBe(false); // not open: never quoted
    expect(ok({ page: 2, head: "x", retrieved: at, access: "open", quote: "y".repeat(FAIR_USE_QUOTE_MAX + 1) })).toBe(false); // too long for fair use
    expect(ok({ page: 2, head: "x" })).toBe(false); // when was it read?
    expect(ok({ page: 2, retrieved: at })).toBe(false); // nothing to find it by
    expect(ok({ page: 2, head: "x", retrieved: at, fixity: {} })).toBe(false); // fixity says which copy
    expect(ok({ page: 3, toPage: 2, head: "x", retrieved: at })).toBe(false);
    expect(ok({ page: 2, head: "x", retrieved: at, access: "open", store: "private" })).toBe(false); // open sources are public
    expect(ProvenanceSnapshotSchema.parse({ page: 2, head: "x", retrieved: at }).access).toBe("restricted"); // not open until said
  });

  test("provenancePrefersAdjudicated", () => {
    const pv = (page: number) => ({ ...base, action: "provenance", provenance: { page, head: `p${page}`, retrieved: "2026-12-10T09:30:00Z" }, actor: [{ kind: "person" }] }) as BibReview;
    let log = recordReview(emptyLog("doc"), pv(5), facts(1, "COLLABORATOR"));
    log = recordReview(log, pv(9), facts(2, "NONE"));
    expect(summarizeLog(log).blocks["prose:1-a"]!.refs.who2021!.provenance).toMatchObject({ page: 5, standing: "adjudicated" });
  });

  test("applyWritesLogAndNewReference", () => {
    const root = mkdtempSync(join(tmpdir(), "bibrev-"));
    mkdirSync(join(root, "folio", "doc"), { recursive: true });
    writeFileSync(join(root, "folio", "doc", "doc.ts"), "export default { slug: 'doc', title: 'Doc', chapters: [] };\n");
    const add: BibReview = {
      $schema: "folio-bib-review/v1", content: "doc", block: "prose:1-a", action: "add-reference", actor: [{ kind: "person" }],
      reference: { citation: "WHO. Digital health report.", dc: { title: ["Digital health report"], creator: ["World Health Organization"], date: ["2024"], identifier: ["doi:10.1000/abc"] }, pdf: "https://example.org/r.pdf" },
      ingest: "deep",
    };
    const r = applyReview(root, add, facts(11, "MEMBER"));
    expect(r.code).toBe(0);
    expect(r.wrote[0]).toBe("folio/doc/bib-review.json");
    const refFile = r.wrote.find((w) => w.endsWith(".jsonld"))!;
    const node = JSON.parse(readFileSync(join(root, refFile), "utf8"));
    expect(node.title).toBe("Digital health report");
    expect(node.DOI).toBe("10.1000/abc");
    expect(node.sources[0]).toMatchObject({ format: "application/pdf", access: "open" });
    expect(r.summary).toContain("l1-document-ingestion");
    expect(r.summary).toMatch(/\\cite\{[a-z0-9]+\}/); // the new reference's own key, not a placeholder
    // A proposal records, and writes no reference.
    const p = applyReview(root, { ...add, reference: { citation: "Other 2020" } }, facts(12, "NONE"));
    expect(p.wrote).toEqual(["folio/doc/bib-review.json"]);
    expect(applyReview(root, { ...add, content: "nope" }, facts(13)).code).toBe(3);
    expect(existsSync(join(root, "folio", "doc", "bib-review.json"))).toBe(true);
  });

  test("dublinCoreAndFreeTextBecomeReference", () => {
    const i = newReferenceInput({ citation: "@article{k, title={T}}" });
    expect(i.raw).toContain("@article");
    const j = newReferenceInput({ citation: "Smith J. A paper. 2020.", dc: { identifier: ["ISBN 978-92-4-000000-1", "https://x.org/p"] } });
    expect(j.title).toBe("Smith J. A paper. 2020.");
    expect(j.URL).toBe("https://x.org/p");
  });

  test("pageRuntimeSharesHelpers", () => {
    const js = sharedHelpersJs();
    for (const f of ["function bibReviewTitle", "function bibReviewSummary", "function renderSubmission", "function searchIndex"]) expect(js).toContain(f);
    expect(bibReviewScript({ repo: "", content: "doc" })).toBe("");
    const s = bibReviewScript({ repo: "o/r", content: "d</script>" });
    expect(s.match(/<\/script>/g)!.length).toBe(1);
    // The page's body builder is the workflow's: same text for the same record.
    const fn = new Function(`${js}; return { t: bibReviewTitle, s: bibReviewSummary, r: renderSubmission };`)();
    const rec = { ...base, action: "adjudicate", verdict: "supports", actor: [{ kind: "person" }] } as BibReview;
    expect(fn.t(rec)).toBe("[bib review] supports [doc]: who2021 — prose:1-a");
    expect(fn.r("bib-review", fn.s(rec, { url: "u" }), rec)).toContain('"verdict": "supports"');
  });
});

describe("review bindings: every content kind has a review and adjudication process and a tool", () => {
  test("everyContentKindBound", () => {
    const findings = checkReviewBindings();
    expect(findings.filter((f) => f.severity === "fail")).toEqual([]);
    expect(contentKinds(join(import.meta.dir, ".."))).toContain("references");
  });

  test("checkFailsOnGaps", () => {
    const without = REVIEW_BINDINGS.filter((b) => b.contentKind !== "references");
    expect(checkReviewBindings({ bindings: without }).some((f) => f.code === "unbound" && f.contentKind === "references")).toBe(true);
    const broken = REVIEW_BINDINGS.map((b) =>
      b.contentKind === "references" && "review" in b ? { ...b, submission: ["nope"], adjudication: { ...b.adjudication, codeList: "adjudication-criterion" } } : b,
    );
    const codes = checkReviewBindings({ bindings: broken }).map((f) => f.code);
    expect(codes).toContain("submission-missing");
    expect(codes).toContain("codes-differ");
  });
});
