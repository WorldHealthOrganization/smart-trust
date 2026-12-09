/**
 * Glossary terms defined by an external knowledge graph the layer declares.
 *
 * A layer's declaration may list `externalGraphs`: knowledge graphs outside
 * the harness stack, such as a Lean library, that its nodes refer into. Each
 * names `termLinks` files mapping a term slug to `{ source, decl }`. A term
 * whose link names one of the graph's `sources` and carries a `decl` is
 * defined there, so the paper using it before its own glossary entry is not a
 * forward reference. The rule follows from the declaration alone, for any
 * paper of any layer (owner, qou thread, 2026-12-03).
 */
import { existsSync, readFileSync } from "fs";
import { isAbsolute, join, resolve } from "path";
import { findInstanceRoot, readDeclaration } from "../schemas/kg/cat-harness.js";

interface TermLink {
  source?: unknown;
  decl?: unknown;
}

/** Slugs linked, with a declaration, into an external graph the layer of `dir` declares. */
export function externallyLinkedTerms(dir: string): Set<string> {
  const terms = new Set<string>();
  const root = findInstanceRoot(dir);
  if (root === undefined) return terms;
  let decl: { externalGraphs?: { termLinks?: { path: string; sources: string[] }[] }[] } | undefined;
  try {
    decl = readDeclaration(root) as typeof decl;
  } catch {
    // A malformed declaration is reported by the checks that own it.
    return terms;
  }
  for (const graph of decl?.externalGraphs ?? []) {
    for (const tl of graph.termLinks ?? []) {
      const file = isAbsolute(tl.path) ? tl.path : resolve(join(root, tl.path));
      if (!existsSync(file)) continue;
      let links: Record<string, TermLink> = {};
      try {
        links = (JSON.parse(readFileSync(file, "utf-8")) as { links?: Record<string, TermLink> }).links ?? {};
      } catch {
        continue;
      }
      const sources = new Set(tl.sources);
      for (const [slug, l] of Object.entries(links)) {
        if (typeof l?.decl === "string" && l.decl.length > 0 && typeof l.source === "string" && sources.has(l.source)) {
          terms.add(slug);
        }
      }
    }
  }
  return terms;
}
