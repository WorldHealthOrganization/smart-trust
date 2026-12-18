/**
 * The entries of a gettext `.po` catalogue, each with its source, its
 * translation and its state, for the page that shows a catalogue's strings.
 *
 * It splits and judges an entry exactly as `countCatalogue`
 * (`gen-translation-status.ts`) does — blocks separated by blank lines, the
 * header (`msgid ""`) skipped, `#, fuzzy` before filled, plurals judged on
 * `msgstr[n]`, continuation lines joined — so the rows a page lists are the
 * rows its counts count. `countCatalogue` is defined on top of it.
 *
 * @module scripts/lib/po-entries
 */

/** What a reader is told about one entry. Fuzzy wins over filled: present but unreviewed. */
export type PoState = "translated" | "fuzzy" | "untranslated";

export interface PoEntry {
  /** 1-based position among the catalogue's entries, header excluded. */
  n: number;
  msgctxt?: string;
  msgid: string;
  msgidPlural?: string;
  /** `msgstr`, or each `msgstr[n]` in order for a plural entry. */
  msgstr: string[];
  state: PoState;
  /** `#|` lines: the source a fuzzy entry was translated from. */
  previous?: string;
  /** `#:` references. */
  references: string[];
  /** `#.` extracted comments. */
  comments: string[];
}

/** A PO string literal's escapes, undone. */
export function unescapePo(s: string): string {
  return s.replace(/\\(.)/g, (_, c: string) => (c === "n" ? "\n" : c === "t" ? "\t" : c === "r" ? "\r" : c));
}

const QUOTED = /"((?:[^"\\]|\\.)*)"/;
const CONTINUATION = /^\s*"((?:[^"\\]|\\.)*)"\s*$/;

/** Every entry of a `.po` (or `.pot`) catalogue, in file order, header excluded. */
export function poEntries(text: string): PoEntry[] {
  const out: PoEntry[] = [];
  for (const block of text.split(/\n\s*\n/)) {
    const lines = block.split("\n");
    const valueAt = (i: number): string => {
      let v = QUOTED.exec(lines[i] ?? "")?.[1] ?? "";
      for (let j = i + 1; j < lines.length; j++) {
        const cont = CONTINUATION.exec(lines[j] ?? "");
        if (!cont) break;
        v += cont[1];
      }
      return unescapePo(v);
    };
    const valueOf = (keyword: RegExp): string | undefined => {
      const i = lines.findIndex((l) => keyword.test(l));
      return i === -1 ? undefined : valueAt(i);
    };

    const msgid = valueOf(/^\s*msgid\s/);
    if (msgid === undefined || msgid === "") continue;

    const fuzzy = lines.some((l) => /^#,/.test(l) && /\bfuzzy\b/.test(l));
    const pluralAt = lines.flatMap((l, i) => (/^\s*msgstr\[\d+\]/.test(l) ? [i] : []));
    const msgstr = pluralAt.length > 0 ? pluralAt.map(valueAt) : [valueOf(/^\s*msgstr\s/) ?? ""];
    const filled = msgstr.some((s) => s !== "");
    const prev = lines.filter((l) => /^#\|\s*msgid\s/.test(l) || /^#\|\s*"/.test(l));
    const previous = prev.length === 0 ? undefined : unescapePo(prev.map((l) => QUOTED.exec(l)?.[1] ?? "").join(""));

    out.push({
      n: out.length + 1,
      msgctxt: valueOf(/^\s*msgctxt\s/),
      msgid,
      msgidPlural: valueOf(/^\s*msgid_plural\s/),
      msgstr,
      state: fuzzy ? "fuzzy" : filled ? "translated" : "untranslated",
      previous,
      references: lines.filter((l) => l.startsWith("#:")).flatMap((l) => l.slice(2).trim().split(/\s+/)).filter(Boolean),
      comments: lines.filter((l) => l.startsWith("#.")).map((l) => l.slice(2).trim()),
    });
  }
  return out;
}
