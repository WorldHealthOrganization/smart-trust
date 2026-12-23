import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  blockKind,
  checkRenderKindLabelOnce,
  checkRenderMathParses,
  checkRenderTexOutsideMath,
  checkRenderValueOutsideMath,
  checkRenderValueResolves,
  opensWithLabel,
  spans,
} from "./qa-checkers-render";
import { configureValueRegistry, getValueRegistry } from "./value-registry-di";

const dir = mkdtempSync(join(tmpdir(), "qa-render-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
let n = 0;
function block(md: string, ts = `export default conjecture({ label: "conj:x", title: "X" });\n`) {
  const base = join(dir, `b${n++}`);
  writeFileSync(`${base}.md`, md);
  writeFileSync(`${base}.ts`, ts);
  return { md: `${base}.md`, ts: `${base}.ts` };
}

describe("spans", () => {
  test("inline math may cross one line break, as remark-math reads it", () => {
    const s = spans("a $x\n+ y$ b");
    expect(s.map((x) => x.kind)).toEqual(["prose", "math", "prose"]);
  });
  test("a blank line ends a paragraph, so a lone $ there opens no math", () => {
    expect(spans("a $x\n\ny$ b").filter((x) => x.kind === "math")).toEqual([]);
  });
});

describe("render-value-outside-math", () => {
  test("fails a :val token inside $…$ (the electroweak-triangle block)", () => {
    const r = checkRenderValueOutsideMath(block("At $q_0 \\approx :val[ew_tri_q0_85dps]$, clause 1."));
    expect(r.result).toBe("fail");
    expect(r.hits[0]!.text).toContain(":val[ew_tri_q0_85dps]");
  });
  test("passes a token in prose and a Liquid reference in math", () => {
    expect(checkRenderValueOutsideMath(block("$q_0 \\approx$ :val[x] and $y = {{ a.b.c }}$")).result).toBe("pass");
  });
  test("a token in fenced code is not math", () => {
    expect(checkRenderValueOutsideMath(block("```\n$:val[x]$\n```")).result).toBe("pass");
  });
});

describe("render-value-resolves", () => {
  test("with no registry configured every :val fails: the site prints it raw", () => {
    // A test preload may already have configured one; the token fails either way.
    let configured = true;
    try {
      getValueRegistry();
    } catch {
      configured = false;
    }
    const r = checkRenderValueResolves(block("value :val[anything] here"));
    expect(r.result).toBe("fail");
    if (!configured) expect(r.notes).toContain("no value registry");
  });
  test("an unregistered name fails once a registry is configured", () => {
    configureValueRegistry({ WITNESSED_VALUES: {}, lookupValue: () => undefined, verifiedNames: () => [] });
    const r = checkRenderValueResolves(block("value :val[not_registered] here"));
    expect(r.result).toBe("fail");
    expect(r.hits[0]!.text).toContain(":val[not_registered]");
  });
  test("a block with no value reference passes", () => {
    expect(checkRenderValueResolves(block("plain $x$ prose")).result).toBe("pass");
  });
});

describe("render-tex-outside-math", () => {
  test("fails a control word left in prose", () => {
    const r = checkRenderTexOutsideMath(block("the desert \\alpha_s \\approx 0.1 undershoot"));
    expect(r.result).toBe("fail");
    expect(r.hits.map((h) => h.text).join()).toContain("\\alpha");
  });
  test("a nested $ inside \\text{} is math, as the site rewrites it", () => {
    expect(checkRenderTexOutsideMath(block("$a \\to \\text{boson $\\oplus$ fermion}$")).result).toBe("pass");
  });
  test("passes math, citations with options, refs and inline code", () => {
    const md = "In $\\alpha$, see \\cite[\\S 3]{k} and \\ref{x}; `\\foo` is code.";
    expect(checkRenderTexOutsideMath(block(md)).result).toBe("pass");
  });
});

describe("render-math-parses", () => {
  test("fails a span KaTeX cannot parse", () => {
    const r = checkRenderMathParses(block("bad $x_a_b$ here"));
    // n/a only where KaTeX is not installed; never a pass.
    expect(r.result === "fail" || r.result === "n/a").toBe(true);
  });
  test("does not fail the site's own rewrites or an unknown macro", () => {
    const r = checkRenderMathParses(block("$\\text{$n$-body}$ and $\\begin{psmallmatrix}1&0\\\\0&1\\end{psmallmatrix}$ and $\\qint{3}$"));
    expect(r.result === "pass" || r.result === "n/a").toBe(true);
  });
});

describe("render-kind-label-once", () => {
  test("fails a conjecture whose body opens with **Conjecture.**", () => {
    const r = checkRenderKindLabelOnce(block("**Conjecture.** Let $\\sigma$ be a Hecke generator."));
    expect(r.result).toBe("fail");
  });
  test("the builder names the kind, not a nested authorNote kind", () => {
    expect(blockKind(`export default conjecture({\n  authorNotes: [{ kind: "status" }],\n});`)).toBe("conjecture");
    expect(blockKind(`export default defineBlock({\n  kind: "theorem",\n});`)).toBe("theorem");
  });
  test("matches the lead-in forms and not a sentence that starts with the word", () => {
    expect(opensWithLabel("*Proof.* By induction", "Proof")).not.toBeNull();
    expect(opensWithLabel("**Proposition (the bound).** Let", "Proposition")).not.toBeNull();
    expect(opensWithLabel("Conjecture: every", "Conjecture")).not.toBeNull();
    expect(opensWithLabel("Conjectures of this kind are", "Conjecture")).toBeNull();
    expect(opensWithLabel("Proof theory studies", "Proof")).toBeNull();
  });
  test("passes a body that does not repeat the label", () => {
    expect(checkRenderKindLabelOnce(block("Let $\\sigma$ be a Hecke generator.")).result).toBe("pass");
  });
});
