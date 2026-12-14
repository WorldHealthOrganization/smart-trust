/**
 * The emitters' write boundary for per-instance JSON-LD contexts — bean
 * `folio-assistant-63q4`, owner 2026-10-15: an emitted document names
 * `<iriBase>ns/context/v1.jsonld`, the context of the layer its file sits
 * in, in place of the shared `ns/content/v1.jsonld`.
 *
 * ## Why this is here and not only in cat-harness
 *
 * cat-harness#257 adds the same rule to `schemas/content/content-context.ts`
 * (`instanceContext`, `instanceDocumentContext`, `atInstanceContext`). This
 * layer's checks run against cat-harness `main`, which does not have it yet,
 * so the emitters importing it could not typecheck until that merged. The
 * rule is three lines, and the duplicate is deliberate and temporary: once
 * cat-harness#257 is on the pin, the emitters import from there and this
 * module goes. `instance-document-context.test.ts` pins the two to the same
 * answers in the meantime by testing the same cases.
 *
 * @module pipeline/instance-document-context
 * @covers schemas
 */
import { dirname, resolve, sep } from "node:path";

import { layerRootsIn, readDeclaration } from "../schemas/kg/cat-harness.js";
import { CONTENT_CONTEXT_URL, FOLIO_BASE, instanceKgBase, rebased } from "../schemas/kg/jsonld.js";
import { ownPrefixTable } from "../schemas/kg/graph-typology-registry.js";
import { instanceNamespaceOf, ownNamespace } from "../schemas/kg/namespaces.js";

import { HARNESS_ROOT } from "../scripts/lib/roots.ts";

/** Where a layer's own context lives, relative to its `iriBase`. */
export const INSTANCE_CONTEXT_PATH = "ns/context/v1.jsonld";

/** A layer's context URL from its declared `iriBase` (with or without the trailing `/`). */
export function instanceContextUrl(iriBase: string): string {
  return `${iriBase.endsWith("/") ? iriBase : `${iriBase}/`}${INSTANCE_CONTEXT_PATH}`;
}

/** One layer, as the write boundary reads it. */
export interface InstanceContextDecl {
  root: string;
  name: string;
  iriBase?: string;
  /** The declared `version`, whose major the layer's `@base` is minted under ({@link instanceKgBase}). */
  version?: string;
  /** The declared `stub`, the layer's prefix (its `name` when absent). */
  stub?: string;
  /** The declared `needs`: the layers whose prefixes the layer's context binds too. */
  needs?: string[];
}

/** Every layer under `checkoutRoot`, with its declared `iriBase`. */
export function instancesIn(checkoutRoot: string): InstanceContextDecl[] {
  return layerRootsIn(checkoutRoot).flatMap((root) => {
    const decl = readDeclaration(root);
    if (decl === undefined) return [];
    // `iriBase` is declared (`CatHarnessSchema`) but not named by the
    // declaration TYPE; read structurally, as `releaseIris` does.
    const { iriBase, version, stub, needs } = decl as { iriBase?: unknown; version?: unknown; stub?: unknown; needs?: unknown };
    return [{
      root: resolve(root),
      name: decl.name,
      ...(typeof iriBase === "string" ? { iriBase } : {}),
      ...(typeof version === "string" ? { version } : {}),
      ...(typeof stub === "string" ? { stub } : {}),
      ...(Array.isArray(needs) ? { needs: needs.filter((n): n is string => typeof n === "string") } : {}),
    }];
  });
}

let checkoutInstances: InstanceContextDecl[] | undefined;

/**
 * The layers of the checkout this layer sits in, read once — the same
 * checkout cat-harness's `content-context` reads from its own location.
 */
function defaultInstances(): InstanceContextDecl[] {
  if (checkoutInstances === undefined) checkoutInstances = instancesIn(resolve(dirname(HARNESS_ROOT)));
  return checkoutInstances;
}

/**
 * A layer's own namespace, if it has one: the own-prefix table first
 * (`ownPrefixTable`: the harness's stub spellings — it is how `bootstrap`
 * reaches `cat-bootstrap`'s namespace — and the content layer's, derived from
 * its declaration since folio-assistant#2598), then the `own-namespaces` code
 * list by code.
 */
export function defaultOwnNamespace(stub: string): string | undefined {
  const known = ownPrefixTable()[stub];
  if (known !== undefined) return known;
  try {
    return ownNamespace(stub);
  } catch {
    return undefined;
  }
}

/**
 * A layer's namespace as its generated context binds it: {@link
 * defaultOwnNamespace}, else the one its documents' emitters bind the prefix
 * to (`documentContext` → `instancePrefixes` → `instanceNamespace`), its own
 * release `<iriBase>v<major>/ns/`. Without that fallback a layer neither
 * table names (the science layer, for one) was left out of every context that needs
 * it, and each document carried the prefix inline (the content core's issue 908).
 */
export function layerNamespace(
  stub: string,
  decls: readonly { name: string; stub?: string; iriBase?: string; version?: string }[],
): string | undefined {
  const known = defaultOwnNamespace(stub);
  if (known !== undefined) return known;
  const d = decls.find((x) => (x.stub ?? x.name) === stub);
  if (d?.iriBase === undefined) return undefined;
  try {
    return instanceNamespaceOf(d);
  } catch {
    return undefined;
  }
}

/**
 * The layer prefixes `owner`'s generated context binds whenever its documents
 * use them: its own and those of every layer it needs, transitively, each to
 * {@link layerNamespace}. `gen-instance-contexts` flattens the same `needs`.
 */
export function layerPrefixesOf(owner: InstanceContextDecl, instances: readonly InstanceContextDecl[]): Map<string, string> {
  const byName = new Map(instances.map((d) => [d.name, d]));
  const out = new Map<string, string>();
  const seen = new Set<string>();
  const stack = [owner.name];
  while (stack.length > 0) {
    const name = stack.pop()!;
    if (seen.has(name)) continue;
    seen.add(name);
    const d = name === owner.name ? owner : byName.get(name);
    if (d === undefined) continue;
    const stub = d.stub ?? d.name;
    const ns = layerNamespace(stub, instances);
    if (ns !== undefined) out.set(stub, ns);
    stack.push(...(d.needs ?? []));
  }
  return out;
}

/** `local` without the prefix bindings `bound` already makes, identically. */
function withoutBound(local: unknown, bound: ReadonlyMap<string, string>): unknown {
  if (local === null || typeof local !== "object" || Array.isArray(local)) return local;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(local as Record<string, unknown>)) if (k.startsWith("@") || bound.get(k) !== v) out[k] = v;
  return out;
}

/**
 * `doc` as it should be WRITTEN at `outputPath`: a document naming the shared
 * content context by URL names its own layer's context instead. Everything
 * else about the context — its other local bindings, and the key order — is
 * kept, since `--check` compares bytes.
 *
 * The local `@base` moves too when it is the shared {@link FOLIO_BASE},
 * which no site serves: to the layer's own release, `<iriBase>v<major>/`
 * ({@link instanceKgBase}; IRI fix 1A, owner 2026-11-18). Any other `@base`,
 * the docs site's for one, is the emitter's choice and is kept.
 *
 * A local binding of a layer prefix the layer's context binds to the same
 * namespace ({@link layerPrefixesOf}: the layer's own and every layer it
 * needs) is dropped: the layer context defines it once, for every document
 * (the content core's issue 908, owner 2026-11-29).
 *
 * - A document naming any other context is returned unchanged.
 * - A path inside NO layer (a staged entry) is returned unchanged: no
 *   layer publishes it yet, and promotion regenerates it.
 * - A path inside a layer that declares no `iriBase` THROWS: its document
 *   would otherwise name a context nobody publishes, or silently keep the
 *   shared one.
 */
export function atInstanceContext<T extends Record<string, unknown>>(
  doc: T,
  outputPath: string,
  instances: readonly InstanceContextDecl[] = defaultInstances(),
): T {
  const ctx = doc["@context"];
  const names = Array.isArray(ctx) ? ctx[0] === CONTENT_CONTEXT_URL : ctx === CONTENT_CONTEXT_URL;
  if (!names) return doc;
  const abs = resolve(outputPath);
  let owner: InstanceContextDecl | undefined;
  for (const d of instances) {
    if ((abs === d.root || abs.startsWith(d.root + sep)) && (owner === undefined || d.root.length > owner.root.length)) owner = d;
  }
  if (owner === undefined) return doc;
  if (owner.iriBase === undefined) {
    throw new Error(`instance-document-context: ${owner.name} declares no iriBase, so ${outputPath} has no context URL (<iriBase>${INSTANCE_CONTEXT_PATH}) — declare one in ${owner.name}.json`);
  }
  const url = instanceContextUrl(owner.iriBase);
  let base: string;
  try {
    base = instanceKgBase(owner.iriBase, owner.version);
  } catch (e) {
    throw new Error(`instance-document-context: ${owner.name} has no release to base ${outputPath} under: ${(e as Error).message}`);
  }
  const out: Record<string, unknown> = {};
  const bound = layerPrefixesOf(owner, instances);
  for (const [k, v] of Object.entries(doc)) out[k] = k === "@context" ? (Array.isArray(v) ? [url, ...v.slice(1).map((c) => withoutBound(rebased(c, base), bound))] : url) : v;
  return out as T;
}

/**
 * The transitions the emitters' output is in, which a `--check` lets through
 * as AWAITING REGENERATION: whether `committed` is `regenerated` but for
 *
 * - still carrying the shared {@link FOLIO_BASE} where `regenerated` carries
 *   the layer's release base (IRI fix 1A, owner 2026-11-18), and/or
 * - still binding, in its local context, prefixes `regenerated` no longer
 *   binds there because the layer context binds them (the content core's issue 908,
 *   owner 2026-11-29).
 *
 * Both rewrite every emitted file in every layer, and the layers regenerate
 * when they re-pin, not when this layer merges. Until then a `--check` that
 * called each such file stale would be red over thousands of files no PR here
 * can change. So these count as awaiting regeneration and pass; any other
 * difference is stale as before, and a write (no `--check`) always writes the
 * new form.
 *
 * REMOVE once every layer's committed output carries its own base and no
 * layer prefix inline.
 */
export function awaitingRebase(committed: string | undefined, regenerated: string): boolean {
  if (committed === undefined || committed === regenerated) return false;
  let c: Record<string, unknown>;
  let r: Record<string, unknown>;
  try {
    c = JSON.parse(committed) as Record<string, unknown>;
    r = JSON.parse(regenerated) as Record<string, unknown>;
  } catch {
    return false;
  }
  const cc = c["@context"];
  const rc = r["@context"];
  if (!Array.isArray(cc) || !Array.isArray(rc) || cc.length !== rc.length) return false;
  const plain = (x: unknown): x is Record<string, unknown> => x !== null && typeof x === "object" && !Array.isArray(x);
  const moved = cc.map((x, i) => {
    const y = rc[i];
    if (!plain(x) || !plain(y)) return x;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(x)) {
      if (k === "@base" && v === FOLIO_BASE && typeof y["@base"] === "string" && /^https?:\/\/.+\/v(?:0|[1-9]\d*)\/$/.test(y["@base"])) out[k] = y["@base"];
      else if (k.startsWith("@") || k in y) out[k] = v;
    }
    return out;
  });
  if (JSON.stringify(moved) === JSON.stringify(cc)) return false;
  return `${JSON.stringify({ ...c, "@context": moved }, null, 2)}\n` === regenerated;
}

/** The line a `--check` prints for the files {@link awaitingRebase} let through, or nothing. */
export function awaitingRebaseNote(tool: string, count: number): string | undefined {
  if (count === 0) return undefined;
  return `${tool} --check: ${count} file(s) differ only by the old shared @base (${FOLIO_BASE}) or by layer prefixes the layer context now binds, and await regeneration; run ${tool} to write them`;
}

/** {@link atInstanceContext} over a serialised document (`JSON.stringify(doc, null, 2) + "\n"`, the emitters' one format). */
export function serialisedAtInstanceContext(content: string, outputPath: string, instances?: readonly InstanceContextDecl[]): string {
  if (!content.includes(CONTENT_CONTEXT_URL)) return content;
  const doc = JSON.parse(content) as Record<string, unknown>;
  const next = atInstanceContext(doc, outputPath, instances);
  return next === doc ? content : `${JSON.stringify(next, null, 2)}\n`;
}
