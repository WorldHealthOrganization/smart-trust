#!/usr/bin/env bun
/**
 * check:private-store — hold a folio to its private document store.
 *
 * A folio whose library holds works it may not redistribute declares a store
 * (`private-store.json`, `folio-private-store/v1`) and points each such entry
 * at its held copy (`library/<slug>/private-copy.json`,
 * `folio-private-copy/v1`). This check reads both (schemas/private-store.ts)
 * and reports:
 *
 * | finding | level | what |
 * |---|---|---|
 * | `store-invalid` / `copy-invalid` | fail | a record does not meet its schema |
 * | `no-store` | fail | an entry points at a private copy, and the folio declares no store |
 * | `other-store` | fail | an entry points at a store the folio did not declare |
 * | `public-copy` | fail | the copy held privately is ALSO committed in the public entry (same SHA-256, or any PDF beside the pointer) |
 * | `missing-in-store` / `digest-differs` | fail | with `--store <checkout>`: the pointer's path is not in the store, or its bytes are not the ones recorded |
 * | `licence-unknown-public` | warn | a PDF is committed publicly while the entry's `licence.json` says `unknown` |
 * | `ledger-only` | warn | with `--ledger <md>`: a file the prose ledger says moved has no pointer yet |
 *
 * `--strict` makes the warnings fail. Nothing is fetched; the store is read
 * only through a checkout the caller already has (access to it is the
 * owner's to grant — skill `private-document-store`).
 *
 *   bun run cat check:private-store [--root <folio>] [--store <checkout>] [--ledger <md>] [--strict] [--json]
 *
 * @module folio-assistant-core/scripts/check-private-store
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

import { PRIVATE_COPY_FILE, PRIVATE_STORE_FILE, PrivateCopySchema, PrivateStoreSchema, type PrivateStore } from "../schemas/private-store.ts";

export interface StoreFinding {
  kind: "store-invalid" | "copy-invalid" | "no-store" | "other-store" | "public-copy" | "missing-in-store" | "digest-differs" | "licence-unknown-public" | "ledger-only";
  level: "fail" | "warn";
  path: string;
  detail: string;
}

const sha256 = (file: string) => createHash("sha256").update(readFileSync(file)).digest("hex");
const readJson = (file: string): unknown => JSON.parse(readFileSync(file, "utf8"));
const issues = (e: { issues: { path: PropertyKey[]; message: string }[] }) => e.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`).join("; ");

function entries(root: string): string[] {
  const lib = join(root, "library");
  if (!existsSync(lib)) return [];
  return readdirSync(lib)
    .map((d) => join(lib, d))
    .filter((d) => statSync(d).isDirectory());
}

/** The documents a prose ledger lists: every backticked path to a PDF, DjVu, EPUB, Office file or scan. */
export function ledgerPaths(md: string): string[] {
  return [...md.matchAll(/`([^`\s][^`]*\.(?:pdf|djvu|epub|docx?|pptx?|xlsx?|tiff?|png|jpe?g))`/gi)].map((m) => m[1]!);
}

/** The folio's declared private document store, when it has a valid one. */
export function privateStoreOf(root: string): PrivateStore | undefined {
  const f = join(root, PRIVATE_STORE_FILE);
  if (!existsSync(f)) return undefined;
  const p = PrivateStoreSchema.safeParse(readJson(f));
  return p.success ? p.data : undefined;
}

export interface CheckOptions {
  root: string;
  /** A checkout of the private store, to verify paths and digests. */
  store?: string;
  /** A prose ledger of moved files, to report what has no pointer yet. */
  ledger?: string;
}

export function checkPrivateStore(o: CheckOptions): { store?: PrivateStore; copies: number; findings: StoreFinding[] } {
  const findings: StoreFinding[] = [];
  const add = (f: StoreFinding) => findings.push(f);
  let store: PrivateStore | undefined;
  const storeFile = join(o.root, PRIVATE_STORE_FILE);
  if (existsSync(storeFile)) {
    const p = PrivateStoreSchema.safeParse(readJson(storeFile));
    if (p.success) store = p.data;
    else add({ kind: "store-invalid", level: "fail", path: PRIVATE_STORE_FILE, detail: issues(p.error) });
  }
  let copies = 0;
  const pointed = new Set<string>();
  for (const dir of entries(o.root)) {
    const rel = relative(o.root, dir);
    const files = readdirSync(dir);
    const pdfs = files.filter((f) => /\.pdf$/i.test(f));
    const ptr = join(dir, PRIVATE_COPY_FILE);
    if (existsSync(ptr)) {
      copies++;
      const p = PrivateCopySchema.safeParse(readJson(ptr));
      const at = join(rel, PRIVATE_COPY_FILE);
      if (!p.success) {
        add({ kind: "copy-invalid", level: "fail", path: at, detail: issues(p.error) });
        continue;
      }
      const c = p.data;
      pointed.add(c.path);
      if (!store) add({ kind: "no-store", level: "fail", path: at, detail: `points at ${c.store}, and the folio has no ${PRIVATE_STORE_FILE}` });
      else if (store.repo.toLowerCase() !== c.store.toLowerCase()) add({ kind: "other-store", level: "fail", path: at, detail: `points at ${c.store}; the folio's store is ${store.repo}` });
      for (const f of files) {
        if (f === PRIVATE_COPY_FILE) continue;
        const abs = join(dir, f);
        if (!statSync(abs).isFile()) continue;
        if (/\.pdf$/i.test(f) || sha256(abs) === c.sha256)
          add({ kind: "public-copy", level: "fail", path: join(rel, f), detail: `held privately (${c.store}:${c.path}) and committed here too: remove it from the public folio` });
      }
      if (o.store) {
        const held = join(o.store, c.path);
        if (!existsSync(held)) add({ kind: "missing-in-store", level: "fail", path: at, detail: `${c.path} is not in the store checkout` });
        else if (sha256(held) !== c.sha256) add({ kind: "digest-differs", level: "fail", path: at, detail: `${c.path} in the store is not the copy recorded (sha256 ${c.sha256.slice(0, 12)}…): coordinates recorded against it may no longer hold` });
      }
      continue;
    }
    const lic = join(dir, "licence.json");
    if (pdfs.length && existsSync(lic)) {
      const status = (readJson(lic) as { status?: string }).status;
      if (status === "unknown")
        add({ kind: "licence-unknown-public", level: "warn", path: join(rel, pdfs[0]!), detail: "committed publicly with an unknown licence: an unanswered licence is not a licence; move it to the private store and leave a pointer" });
    }
  }
  if (o.ledger && existsSync(o.ledger)) {
    for (const p of ledgerPaths(readFileSync(o.ledger, "utf8")))
      if (!pointed.has(p)) add({ kind: "ledger-only", level: "warn", path: p, detail: `listed in ${relative(o.root, o.ledger)} only: no ${PRIVATE_COPY_FILE} points at it (give its library entry one, with its sha256, when it is ingested or next touched)` });
  }
  return { store, copies, findings };
}

if (import.meta.main) {
  const argv = process.argv.slice(2);
  const opt = (k: string) => {
    const i = argv.indexOf(k);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const root = opt("--root") ?? process.cwd();
  const r = checkPrivateStore({ root, store: opt("--store"), ledger: opt("--ledger") });
  const strict = argv.includes("--strict");
  const failing = r.findings.filter((f) => f.level === "fail" || strict);
  if (argv.includes("--json")) console.log(JSON.stringify(r, null, 2));
  else {
    for (const f of r.findings) console.log(`${f.level === "fail" || strict ? "✗" : "⚠"} ${f.kind}: ${f.path} — ${f.detail}`);
    console.log(
      `${failing.length ? "✗" : "✓"} ${r.store ? `private store ${r.store.repo}` : "no private store declared"}; ${r.copies} entr${r.copies === 1 ? "y" : "ies"} held there; ${r.findings.length} finding(s)`,
    );
  }
  process.exit(failing.length ? 1 : 0);
}
