/**
 * The QA page's "Further QA of this instance" links name only pages that are
 * drawn (qou site build, 2026-11-30: `health/folio-assistant-sci/` and
 * `attestations/cat-harness-tools/` were linked, and no writer draws them,
 * because those layers declare no such directory).
 */
import { describe, expect, test } from "bun:test";
import { qaPageInputsOf } from "../state-visualizer.ts";

const declared = [
  { id: "health", subgraphs: "instance", coversKinds: ["health"] },
  { id: "attestations", subgraphs: "instance", coversKinds: ["attestations"] },
  { id: "lsi", title: "Indexing evidence" },
];
const v = { sections: ["health", "attestations", "lsi"] };
const s = { name: "sci", instanceRoot: "/nonexistent" };

describe("qaPageInputsOf — section links", () => {
  test("a per-instance section is linked only for an instance it draws", () => {
    const drawn = (o: { id: string }) => new Set(o.id === "health" ? ["core"] : ["sci", "core"]);
    expect(qaPageInputsOf(v, s, declared, drawn).sections.map((x) => x.href)).toEqual(["../../attestations/sci/", "../../lsi/"]);
  });
  test("without the predicate every section is linked, as before", () => {
    expect(qaPageInputsOf(v, s, declared).sections.map((x) => x.href)).toEqual(["../../health/sci/", "../../attestations/sci/", "../../lsi/"]);
  });
});
