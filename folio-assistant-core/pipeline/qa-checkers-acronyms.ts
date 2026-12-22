/**
 * The QA checker for criterion `acronym-in-glossary` (owner, 2026-10-31:
 * "make QA review identify acronyms for potential inclusion"). A block's
 * prose uses no acronym that is missing from every glossary its folio can
 * see. The rule is `schemas/acronyms.ts`.
 *
 * It WARNS and never fails: an acronym it names is a candidate for the
 * glossary, and only a person decides to add one.
 *
 * @module folio-assistant-core/pipeline/qa-checkers-acronyms
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, parse, relative, resolve } from "node:path";

import type { CheckerPaths, CheckerResult } from "@litlfred/cat-harness-tools/schemas/sdlc/block-qa.js";
import { abbreviationTable, findAcronyms, folioWords, inlineExpansions, lowerWords, missingAcronyms, visibleLabels } from "../schemas/acronyms.js";

/**
 * Criterion `acronym-in-glossary`. `n/a` when the block has no prose;
 * `pass` when every acronym is a glossary label (notation, prefLabel or
 * altLabel); `warn`, one hit per acronym at its first line, when one is not.
 */
export function checkAcronymInGlossary(paths: CheckerPaths): CheckerResult {
  const md = paths.md;
  if (!md || !existsSync(md)) return { result: "n/a", hits: [], notes: "no prose to read" };
  const text = readFileSync(md, "utf-8");
  const words = new Set([...lowerWords(text), ...folioWords(md)]);
  const missing = missingAcronyms(findAcronyms(text, words), visibleLabels(md));
  if (!missing.length) return { result: "pass", hits: [] };
  // Convention `actionable-check-message` (cat-harness): name each acronym,
  // its line, the expansion the text gives if any, and the change that clears it.
  const expansions = new Map([...abbreviationTable(text), ...inlineExpansions(text)]);
  const glossary = nearestGlossary(md);
  const where = glossary ? `a term in ${glossary}/` : "a term in a new glossary/<name>.glossary.json beside the folio (none is visible from this block)";
  const item = (h: { acronym: string; line: number }) => {
    const e = expansions.get(h.acronym);
    return `${h.acronym} (line ${h.line}${e ? `, the text expands it as "${e}"` : ", no expansion in the text"})`;
  };
  const shown = missing.slice(0, 10).map(item).join("; ");
  const rest = missing.length > 10 ? `; and ${missing.length - 10} more` : "";
  return {
    result: "warn",
    hits: missing.map((h) => {
      const e = expansions.get(h.acronym);
      return {
        file: md,
        line: h.line,
        text: `${h.acronym} is in no glossary this folio can see: add it as ${where} with notation "${h.acronym}"${e ? ` and prefLabel "${e}"` : ""}, or write it out in full at first use`,
      };
    }),
    notes:
      `Acronyms not in any glossary: ${shown}${rest}. ` +
      `For each, add ${where} (notation = the acronym, prefLabel = its expansion), or write it out in full at first use. ` +
      `If it is not an acronym (a symbol or a shouted word), add it as an altLabel of the term it names.`,
  };
}

/** The nearest `glossary/` directory above the block, relative to the working directory. */
function nearestGlossary(file: string): string | null {
  for (let d = dirname(resolve(file)); ; d = dirname(d)) {
    const g = join(d, "glossary");
    if (existsSync(g)) return relative(process.cwd(), g) || g;
    if (d === parse(d).root) return null;
  }
}

/** The dispatch table `qa-checkers/acronym-in-glossary.json` names. */
export const ACRONYM_CHECKERS: Record<string, (paths: CheckerPaths) => CheckerResult> = {
  "acronym-in-glossary": (p) => checkAcronymInGlossary(p),
};
