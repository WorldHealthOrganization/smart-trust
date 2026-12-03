/**
 * The figure node's `need` and `spec` (folio-assistant-core's
 * Process_VisualDevelopment): optional, strict, and kept apart from the
 * caption. A figure with neither still validates, so no existing figure
 * changes.
 */
import { describe, expect, test } from "bun:test";
import { FigureSchema } from "./constraints.ts";

const base = { kind: "figure", file: "figures/hecke-orbit.svg", caption: "The powers of V lie on an ellipse." };

const need = {
  audience: "referee",
  purpose: "see that the orbit closes only at q = 1",
  point: "The powers of V turn by θ and lie on an ellipse that becomes a triangle at q = 1.",
  placement: "ch3/hecke-orbit",
  medium: ["print", "web"],
  kind: "math",
};

const spec = {
  sources: [{ ref: "ch3/hecke-orbit" }],
  parameters: { q: ["1", "6/5", "4/3", "3/2"] },
  mustShow: ["the q = 1 triangle as a grey ghost in every panel"],
  invariants: [{ name: "2cosθ", expected: "-(1+h^2)", computedBy: "gen/orbit.py" }],
  claims: [{ text: "the orbit lies in the plane A + B + C = 1", status: "proved", ref: "ch3/hecke-orbit" }],
};

describe("figure need and spec", () => {
  test("a figure with neither still validates", () => {
    expect(FigureSchema.safeParse(base).success).toBe(true);
  });

  test("a figure with both validates", () => {
    expect(FigureSchema.safeParse({ ...base, need, spec }).success).toBe(true);
  });

  test("an empty mustShow is refused: a spec that asserts nothing checks nothing", () => {
    expect(FigureSchema.safeParse({ ...base, spec: { ...spec, mustShow: [] } }).success).toBe(false);
  });

  test("an unknown kind is refused", () => {
    expect(FigureSchema.safeParse({ ...base, need: { ...need, kind: "chart" } }).success).toBe(false);
  });

  test("an unknown claim status is refused", () => {
    const claims = [{ ...spec.claims[0], status: "measured" }];
    expect(FigureSchema.safeParse({ ...base, spec: { ...spec, claims } }).success).toBe(false);
  });

  test("need is strict: a stray field is refused", () => {
    expect(FigureSchema.safeParse({ ...base, need: { ...need, caption: "x" } }).success).toBe(false);
  });
});

describe("figure-spec-conformance: the QA criterion that reads a figure against its spec", () => {
  test("is adjudicated (agent or human), scoped to figures, and warns rather than blocks", async () => {
    const { QA_CRITERIA_REGISTRY } = await import("../pipeline/qa-criteria-registry.ts");
    const def = QA_CRITERIA_REGISTRY.find((c) => c.id === "figure-spec-conformance");
    expect(def).toBeDefined();
    expect(def!.automated).toBe(false);
    expect(def!.applies_to).toEqual(["figure"]);
    expect(def!.default_severity).toBe("minor");
    expect(def!.description).toContain("never FAILS");
  });
});
