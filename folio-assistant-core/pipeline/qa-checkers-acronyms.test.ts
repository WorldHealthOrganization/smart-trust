import { describe, expect, test } from "bun:test";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { checkAcronymInGlossary } from "./qa-checkers-acronyms";

// Convention `actionable-check-message`: the message names each acronym, its
// line and expansion, and the change that clears it.
describe("acronym-in-glossary message", () => {
  test("names every candidate, its line, its expansion and the action", () => {
    const dir = mkdtempSync(join(tmpdir(), "acr-"));
    mkdirSync(join(dir, "ch"));
    const md = join(dir, "ch", "b.md");
    writeFileSync(md, "The Navier Stokes (NS) equations.\n\nThen NS again and PBW bases.\n");
    const r = checkAcronymInGlossary({ md } as never);
    expect(r.result).toBe("warn");
    expect(r.notes).toContain('NS (line 1, the text expands it as "Navier Stokes")');
    expect(r.notes).toContain("PBW (line 3, no expansion in the text)");
    expect(r.notes).toContain("write it out in full at first use");
    expect(r.hits.map((h) => h.text).join("\n")).toContain('notation "NS" and prefLabel "Navier Stokes"');
  });
});
