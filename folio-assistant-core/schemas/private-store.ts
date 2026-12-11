/**
 * A folio's PRIVATE document store: where the copies it may not redistribute
 * are held, and how a public library entry points at one.
 *
 * Owner, 2026-12-10: *"If a user has a private non-open access / not covered
 * under fair use [document] then they should keep the remote document in
 * their private document store. We need better processes around setting up a
 * private document store: there is one, litlfred/qou-private, for
 * litlfred/qou. Their documents that are not open access reusable are stored
 * in a private [repository], and only used when deeply ingesting particular
 * bits."*
 *
 * Until now the link was prose: qou's `qou.json` names the private
 * repository in a description, a hand-kept ledger
 * (`uploads/PDFS-IN-QOU-PRIVATE.md`) lists what moved, and the per-entry
 * pointer (`source.private_location`) was dropped because the strict
 * `pdf-structure/v1` schema refused it. Two small records replace all three:
 *
 * - `private-store.json` at the folio's root declares the store
 *   ({@link PrivateStoreSchema}): which repository, that it mirrors the
 *   folio's own paths, and the notice its licence must carry;
 * - `private-copy.json` beside a library entry ({@link PrivateCopySchema})
 *   says that the entry's copy is held there, at which path, with which
 *   SHA-256, retrieved when and from where, under what licence status, and
 *   which parts of it (located, never copied) were ingested deeply into the
 *   public folio.
 *
 * Its own file, not a key on `structure.json` or `manifest.jsonld`, so no
 * strict schema of another layer has to know about it. `check:private-store`
 * (`scripts/check-private-store.ts`) holds a folio to both, and to the one
 * rule that matters most: no copy that is held privately is also committed
 * publicly. Skill `private-document-store`; process
 * `processes/library/private-document-store.bpmn`.
 *
 * @module folio-assistant-core/schemas/private-store
 * @graphNode schema
 */
import { z } from "zod";

import { PageRegionSchema } from "./bib-review.ts";

export const PRIVATE_STORE_TAG = "folio-private-store/v1" as const;
export const PRIVATE_COPY_TAG = "folio-private-copy/v1" as const;
/** At the folio's root. */
export const PRIVATE_STORE_FILE = "private-store.json" as const;
/** Beside a library entry (`library/<slug>/`). */
export const PRIVATE_COPY_FILE = "private-copy.json" as const;

const RepoSchema = z.string().regex(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/, "owner/name");
const Sha256Schema = z.string().regex(/^[0-9a-f]{64}$/);
const RelPathSchema = z
  .string()
  .min(1)
  .max(500)
  .refine((p) => !p.startsWith("/") && !p.split("/").includes(".."), "a path inside the store, relative to its root");

export const PrivateStoreSchema = z
  .object({
    $schema: z.literal(PRIVATE_STORE_TAG),
    /** The private repository, `owner/name` (by convention `<folio>-private`). */
    repo: RepoSchema,
    /**
     * `mirror`: a copy is held at the SAME path as its public entry
     * (`library/<slug>/<file>.pdf`), as qou-private does. `flat`: under
     * {@link root} by slug.
     */
    layout: z.enum(["mirror", "flat"]).default("mirror"),
    /** For `flat`: the folder copies are held under. */
    root: RelPathSchema.optional(),
    /** Where new third-party files are dropped before they are reviewed and ingested. */
    inbox: RelPathSchema.default("uploads/"),
    /**
     * What the store's README and LICENSE must say: its contents are third
     * parties' works held for private study and review, NOT under the folio's
     * own licence. qou-private carries qou's CC BY 4.0 LICENSE unchanged,
     * which says the opposite.
     */
    notice: z.string().min(20).max(2000).default(
      "This repository holds third parties' works that the public folio may not redistribute, for private study and review only. They are NOT covered by the folio's own licence; each stays under its rights holder's terms.",
    ),
    /** Who may read it: GitHub logins or `@org/team`; everyone else sees only the public folio. */
    readers: z.array(z.string().min(1).max(100)).max(200).optional(),
  })
  .strict()
  .superRefine((s, ctx) => {
    if (s.layout === "flat" && !s.root) ctx.addIssue({ code: "custom", path: ["root"], message: "a flat store names the folder its copies are under" });
  });
export type PrivateStore = z.infer<typeof PrivateStoreSchema>;

/** A located part of a privately held copy that was ingested deeply into the public folio. */
export const IngestedPartSchema = z
  .object({
    page: z.number().int().positive(),
    toPage: z.number().int().positive().optional(),
    regions: z.array(PageRegionSchema).max(40).optional(),
    /** First and last words, to re-find it; never the passage itself. */
    head: z.string().trim().min(1).max(60).optional(),
    tail: z.string().trim().min(1).max(60).optional(),
    /** Why this part, and what in the public folio it became (a statement id, a block label). */
    purpose: z.string().trim().min(1).max(500),
    /** When it was ingested, ISO 8601. */
    at: z.string().datetime({ offset: true }),
  })
  .strict();

export const PrivateCopySchema = z
  .object({
    $schema: z.literal(PRIVATE_COPY_TAG),
    /** The store, as `private-store.json` names it. */
    store: RepoSchema,
    /** The copy's path in the store. */
    path: RelPathSchema,
    sha256: Sha256Schema,
    bytes: z.number().int().positive().optional(),
    /** Where the copy was retrieved from, when it came from the web. */
    from: z.string().url().optional(),
    /** When it was retrieved, ISO 8601: with sha256, which copy, exactly. */
    retrieved: z.string().datetime({ offset: true }),
    /**
     * Why it is private: the licence status (`cat-harness-tools`'
     * `source-licence` record says the same, beside the entry, when there is
     * one). `unknown` is private too: an unanswered licence is not a licence.
     */
    licence: z
      .object({
        status: z.enum(["stated", "unknown"]),
        /** SPDX id or URL, when stated (and then not an open one). */
        id: z.string().min(1).max(200).optional(),
      })
      .strict(),
    /** Who put it in the store, and when. */
    by: z.string().min(1).max(100),
    /** The parts ingested deeply into the public folio, located, never copied. */
    ingested: z.array(IngestedPartSchema).max(500).default([]),
  })
  .strict();
export type PrivateCopy = z.infer<typeof PrivateCopySchema>;

/** Where a library entry's copy belongs in the store, by its layout. */
export function storePathFor(store: Pick<PrivateStore, "layout" | "root">, publicPath: string): string {
  const p = publicPath.replace(/^\/+/, "");
  if (store.layout === "flat") return `${(store.root ?? "").replace(/\/?$/, "/")}${p.split("/").slice(-2).join("/")}`;
  return p;
}
