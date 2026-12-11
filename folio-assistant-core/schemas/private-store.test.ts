import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { checkPrivateStore, ledgerPaths } from "../scripts/check-private-store.ts";
import { applyReview } from "../scripts/bib-review.ts";
import { BibReviewSchema } from "./bib-review.ts";
import { PRIVATE_COPY_TAG, PRIVATE_STORE_TAG, PrivateCopySchema, PrivateStoreSchema, storePathFor } from "./private-store.ts";

const pdf = Buffer.from("%PDF-1.4 a third party's work");
const digest = createHash("sha256").update(pdf).digest("hex");
const store = { $schema: PRIVATE_STORE_TAG, repo: "o/folio-private" };
const copy = {
  $schema: PRIVATE_COPY_TAG,
  store: "o/folio-private",
  path: "library/smith2020/smith2020.pdf",
  sha256: digest,
  retrieved: "2026-12-10T09:30:00Z",
  licence: { status: "unknown" },
  by: "owner",
};

function folio(files: Record<string, string | Buffer>): string {
  const root = mkdtempSync(join(tmpdir(), "private-store-"));
  for (const [p, c] of Object.entries(files)) {
    mkdirSync(join(root, p, ".."), { recursive: true });
    writeFileSync(join(root, p), typeof c === "string" ? c : c);
  }
  return root;
}
const kinds = (r: ReturnType<typeof checkPrivateStore>) => r.findings.map((f) => f.kind).sort();

describe("private document store", () => {
  test("recordsDeclareStoreAndPointer", () => {
    expect(PrivateStoreSchema.parse(store).layout).toBe("mirror");
    expect(PrivateStoreSchema.safeParse({ ...store, layout: "flat" }).success).toBe(false); // flat needs its root
    expect(PrivateStoreSchema.safeParse({ ...store, repo: "not a repo" }).success).toBe(false);
    expect(PrivateCopySchema.safeParse(copy).success).toBe(true);
    expect(PrivateCopySchema.safeParse({ ...copy, path: "../escape.pdf" }).success).toBe(false);
    expect(PrivateCopySchema.safeParse({ ...copy, retrieved: undefined }).success).toBe(false); // which copy, exactly
    // an ingested part is located, never copied
    expect(PrivateCopySchema.safeParse({ ...copy, ingested: [{ page: 4, head: "first words", purpose: "statement s-3", at: "2026-12-10T10:00:00Z" }] }).success).toBe(true);
    expect(PrivateCopySchema.safeParse({ ...copy, ingested: [{ page: 4, quote: "the whole passage", purpose: "x", at: "2026-12-10T10:00:00Z" }] }).success).toBe(false);
    expect(storePathFor({ layout: "mirror" }, "library/a/a.pdf")).toBe("library/a/a.pdf");
    expect(storePathFor({ layout: "flat", root: "held" }, "library/a/a.pdf")).toBe("held/a/a.pdf");
  });

  test("checkHoldsFolioToStore", () => {
    const ok = folio({ "private-store.json": JSON.stringify(store), "library/smith2020/private-copy.json": JSON.stringify(copy), "library/smith2020/referenced.json": "{}" });
    expect(checkPrivateStore({ root: ok }).findings).toEqual([]);
    // the copy is held privately AND committed publicly
    const leak = folio({ "private-store.json": JSON.stringify(store), "library/smith2020/private-copy.json": JSON.stringify(copy), "library/smith2020/smith2020.pdf": pdf });
    expect(kinds(checkPrivateStore({ root: leak }))).toEqual(["public-copy"]);
    // a pointer with no store declared, or another store
    expect(kinds(checkPrivateStore({ root: folio({ "library/smith2020/private-copy.json": JSON.stringify(copy) }) }))).toEqual(["no-store"]);
    expect(kinds(checkPrivateStore({ root: folio({ "private-store.json": JSON.stringify({ ...store, repo: "o/other" }), "library/smith2020/private-copy.json": JSON.stringify(copy) }) }))).toEqual(["other-store"]);
    // a PDF committed publicly with an unknown licence
    const unknown = folio({ "library/x/x.pdf": pdf, "library/x/licence.json": JSON.stringify({ status: "unknown" }) });
    expect(checkPrivateStore({ root: unknown }).findings.map((f) => [f.kind, f.level])).toEqual([["licence-unknown-public", "warn"]]);
  });

  test("checkVerifiesStoreCheckoutAndLedger", () => {
    const root = folio({ "private-store.json": JSON.stringify(store), "library/smith2020/private-copy.json": JSON.stringify(copy) });
    const held = folio({ "library/smith2020/smith2020.pdf": pdf });
    expect(checkPrivateStore({ root, store: held }).findings).toEqual([]);
    const changed = folio({ "library/smith2020/smith2020.pdf": Buffer.from("%PDF-1.4 a revised edition") });
    expect(kinds(checkPrivateStore({ root, store: changed }))).toEqual(["digest-differs"]);
    expect(kinds(checkPrivateStore({ root, store: folio({}) }))).toEqual(["missing-in-store"]);
    const ledger = join(root, "uploads", "PDFS-IN-PRIVATE.md");
    mkdirSync(join(root, "uploads"), { recursive: true });
    writeFileSync(ledger, "# PDFs held privately\n\n- `library/smith2020/smith2020.pdf`\n- `uploads/hales3.pdf`\n- `library/x/licence.json`\n");
    expect(ledgerPaths("- `uploads/a b.pdf`\n- `x/licence.json`")).toEqual(["uploads/a b.pdf"]);
    expect(checkPrivateStore({ root, ledger }).findings.map((f) => f.path)).toEqual(["uploads/hales3.pdf"]);
  });

  test("deepIngestOfRestrictedSourceGoesThroughStore", () => {
    const root = folio({ "private-store.json": JSON.stringify(store), "folio/doc/doc.ts": "export default { slug: 'doc', title: 'Doc', chapters: [] };\n" });
    const review = {
      $schema: "folio-bib-review/v1",
      action: "provenance",
      content: "doc",
      block: "prose:1-a",
      key: "smith2020",
      actor: [{ kind: "person" }],
      provenance: { page: 4, toPage: 5, head: "The first words", tail: "the last words", length: 3800, retrieved: "2026-12-10T09:30:00Z", fixity: { sha256: digest } },
      ingest: "deep",
    };
    const r = applyReview(root, BibReviewSchema.parse(review), { number: 7, login: "owner", association: "OWNER", at: "2026-12-10T10:00:00Z" });
    expect(r.code).toBe(0);
    expect(r.summary).toContain("PRIVATE document store (`o/folio-private`)");
    expect(r.summary).toContain("p. 4–5");
    expect(r.summary).not.toContain("l1-document-ingestion");
  });
});
