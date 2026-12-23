import { describe, expect, test } from "bun:test";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  checkVoiceAgentAuditUpdate,
  checkVoiceNoInternalDiscussion,
  checkVoiceSubjectAudience,
  resolveSubjectAudience,
} from "./qa-checkers-voice.ts";

function withFixture(fn: (root: string) => void): void {
  const root = mkdtempSync(join(tmpdir(), "neg-voice-"));
  try {
    fn(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

describe("negative voice and subject audience checkers", () => {
  test("fails on agent-to-author, agent-to-editor, and agent-to-coder internal discussions", () => {
    withFixture((root) => {
      const ch = join(root, "paper", "algebra");
      mkdirSync(ch, { recursive: true });
      const aMd = join(ch, "author-leak.md");
      const aTs = join(ch, "author-leak.ts");
      writeFileSync(aTs, `export default remark({ label: "rem:a", title: "Module decomposition" });\n`);
      writeFileSync(aMd, `Per owner ruling, the module splits over any commutative ring.\n`);
      expect(checkVoiceNoInternalDiscussion({ md: aMd, ts: aTs }).result).toBe("fail");

      const eMd = join(ch, "editor-leak.md");
      const eTs = join(ch, "editor-leak.ts");
      writeFileSync(eTs, `export default remark({ label: "rem:e", title: "Split remark" });\n`);
      writeFileSync(eMd, `This remark was moved out of chapter 3 during the editorial pass.\n`);
      expect(checkVoiceNoInternalDiscussion({ md: eMd, ts: eTs }).result).toBe("fail");

      const cMd = join(ch, "coder-leak.md");
      const cTs = join(ch, "coder-leak.ts");
      writeFileSync(cTs, `export default remark({ label: "rem:c", title: "Trace identity" });\n`);
      writeFileSync(cMd, `The producer script avoids float64 so unit tests pass in the CI gate.\n`);
      expect(checkVoiceNoInternalDiscussion({ md: cMd, ts: cTs }).result).toBe("fail");
    });
  });

  test("passes clean scholarly narrative with zero internal discussion", () => {
    withFixture((root) => {
      const ch = join(root, "paper", "algebra");
      mkdirSync(ch, { recursive: true });
      const md = join(ch, "clean.md");
      const ts = join(ch, "clean.ts");
      writeFileSync(ts, `export default theorem({ label: "thm:clean", title: "Ocneanu trace invariance" });\n`);
      writeFileSync(
        md,
        `For every braid word $w \\in B_n$, the Markov-normalised trace depends only on the link closure $\\widehat{w}$.\n`,
      );
      expect(checkVoiceNoInternalDiscussion({ md, ts }).result).toBe("pass");
      expect(checkVoiceAgentAuditUpdate({ md, ts }).result).toBe("pass");
    });
  });

  test("warns against agent audit updates in prose without failing clean blocks", () => {
    withFixture((root) => {
      const ch = join(root, "paper", "physics");
      mkdirSync(ch, { recursive: true });
      const md = join(ch, "audit-warn.md");
      const ts = join(ch, "audit-warn.ts");
      writeFileSync(ts, `export default remark({ label: "rem:w", title: "Binding residual" });\n`);
      writeFileSync(
        md,
        `The deuteron binding residual was updated after the audit and reconciled against the witness.\n`,
      );
      const res = checkVoiceAgentAuditUpdate({ md, ts });
      expect(res.result).toBe("warn");
      expect(res.hits.length).toBe(1);
    });
  });

  test("inherits audience down Paper -> Chapter -> Section -> Block and enforces subject register", () => {
    withFixture((root) => {
      const paperDir = join(root, "folio", "quantum-paper");
      const mathCh = join(paperDir, "braids");
      const physCh = join(paperDir, "leptons");
      const dhtCh = join(paperDir, "immunization-ops");
      mkdirSync(mathCh, { recursive: true });
      mkdirSync(physCh, { recursive: true });
      mkdirSync(dhtCh, { recursive: true });

      writeFileSync(
        join(paperDir, "quantum-paper.ts"),
        [
          `export default paper({`,
          `  title: "Test Paper",`,
          `  authors: ["Author"],`,
          `  audience: ["mathematician"],`,
          `  chapters: [`,
          `    chapterRef({ dir: "braids" }),`,
          `    chapterRef({ dir: "leptons", audience: ["physicist"] }),`,
          `    chapterRef({ dir: "immunization-ops", audience: ["digital-health-technician"] }),`,
          `  ],`,
          `});`,
        ].join("\n"),
      );

      writeFileSync(
        join(mathCh, "braids.ts"),
        `export default chapter({ title: "Braids", sections: [section({ title: "Intro", blocks: ["b1"] })] });\n`,
      );
      const b1Ts = join(mathCh, "b1.ts");
      const b1Md = join(mathCh, "b1.md");
      writeFileSync(b1Ts, `export default prose({ label: "intro-b1" });\n`);
      writeFileSync(b1Md, `The braid group $B_n$ acts by automorphisms of the free group.\n`);
      expect(resolveSubjectAudience(b1Md)).toEqual(["mathematician"]);
      expect(checkVoiceSubjectAudience({ md: b1Md, ts: b1Ts }).result).toBe("pass");

      // Second-person CLI/FHIR drift fails for mathematician/physicist
      const p1Ts = join(physCh, "p1.ts");
      const p1Md = join(physCh, "p1.md");
      writeFileSync(p1Ts, `export default remark({ label: "rem:p1" });\n`);
      writeFileSync(p1Md, `You should post the FHIR resource to the REST endpoint from your terminal.\n`);
      expect(resolveSubjectAudience(p1Md)).toEqual(["physicist"]);
      const physRes = checkVoiceSubjectAudience({ md: p1Md, ts: p1Ts });
      expect(physRes.result).toBe("fail");
      expect(physRes.metrics?.audience).toBe("physicist");

      // Digital health technician allows operational second-person workflow guidance,
      // while rejecting pure-math Lean/skein jargon or assistant self-narration.
      const d1Ts = join(dhtCh, "d1.ts");
      const d1Md = join(dhtCh, "d1.md");
      writeFileSync(d1Ts, `export default prose({ label: "ops-d1" });\n`);
      writeFileSync(
        d1Md,
        `Before cold-chain dispatch, you must verify the batch lot number in the immunization registry.\n`,
      );
      expect(resolveSubjectAudience(d1Md)).toEqual(["digital-health-technician"]);
      expect(checkVoiceSubjectAudience({ md: d1Md, ts: d1Ts }).result).toBe("pass");

      writeFileSync(d1Md, `The symmetric monoidal functor is sorry-free in Mathlib.\n`);
      expect(checkVoiceSubjectAudience({ md: d1Md, ts: d1Ts }).result).toBe("fail");
    });
  });
});
