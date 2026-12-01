import { describe, expect, test } from "bun:test";
import { oneCopyPerLanguage } from "../lib/harness-rail.ts";

/** Owner, 2026-11-29: "lots of repeats on LHS" — one Pages row per document, not one per language. */
describe("oneCopyPerLanguage", () => {
  const doc = (l: string) => ({ label: "Deformation Theory", href: `../../../${l}/leitner2005/` });
  const pages = [
    { label: "Documents", href: "../../../en/documents/" },
    ...["en", "es", "ru", "fr", "zh", "ar"].map(doc),
    { label: "UI", href: "../../../ui/x/" },
  ];

  test("keeps the reader's language", () => {
    expect(oneCopyPerLanguage(pages, "ru").map((p) => p.href)).toEqual([
      "../../../en/documents/", "../../../ru/leitner2005/", "../../../ui/x/",
    ]);
  });

  test("falls back to English, and to the base of a regional tag", () => {
    expect(oneCopyPerLanguage(pages, "de").filter((p) => p.label === "Deformation Theory")[0]!.href).toBe("../../../en/leitner2005/");
    expect(oneCopyPerLanguage(pages, "zh-CN").filter((p) => p.label === "Deformation Theory")[0]!.href).toBe("../../../zh/leitner2005/");
  });

  test("a lone two-letter directory is not a language", () => {
    expect(oneCopyPerLanguage([{ label: "UI", href: "../ui/x/" }], "en")).toHaveLength(1);
  });

  test("the current page's own copy wins, and children are deduplicated too", () => {
    const out = oneCopyPerLanguage([{ ...doc("fr"), current: true }, doc("en"), { label: "P", href: "../p/", children: [doc("en"), doc("es")] }], "en");
    expect(out.map((p) => p.href)).toEqual(["../../../fr/leitner2005/", "../p/"]);
    expect(out[1]!.children!.map((p) => p.href)).toEqual(["../../../en/leitner2005/"]);
  });
});
