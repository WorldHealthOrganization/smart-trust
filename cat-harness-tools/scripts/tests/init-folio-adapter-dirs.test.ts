/**
 * `initDirectories` on a content adapter's declaration: the directories a new
 * folio of that type declares beside `folio/`, named by the layer that ships
 * the adapter (owner, 2026-12-05: `init-folio` declares `glossary/` for a new
 * paper folio, through the adapter's declaration, since the `glossary` kind is
 * core's and this layer may not name it).
 */
import { describe, test, expect, afterEach } from "bun:test";
import { mkdtempSync, rmSync, existsSync, readFileSync, mkdirSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";

import { initDirectoriesFor, BUILTIN_ADAPTERS, type BuiltinAdapterDeclaration } from "../../src/builtin-adapters";
import { ContentAdapterDeclarationSchema, instanceDeclarationFilename } from "../../schemas/kg/cat-harness.js";
import { initFolio } from "../init-folio";

const dir = (id: string, path = `${id}/`) => ({ id, path, graphTypologies: [id], description: `the ${id}` });
const adapter = (contentType: string, over: Partial<BuiltinAdapterDeclaration> = {}): BuiltinAdapterDeclaration => ({
  contentType,
  instance: `layer-${contentType}`,
  root: `/x/${contentType}`,
  module: "a.ts",
  className: "A",
  ...over,
});

describe("initDirectoriesFor", () => {
  test("a specialisation inherits its base's directories, the base's first", () => {
    const adapters = [
      adapter("paper", { extends: "document", initDirectories: [dir("lean")] }),
      adapter("document", { initDirectories: [dir("glossary")] }),
    ];
    expect(initDirectoriesFor("document", adapters).map((d) => d.id)).toEqual(["glossary"]);
    expect(initDirectoriesFor("paper", adapters).map((d) => d.id)).toEqual(["glossary", "lean"]);
  });

  test("an id listed by both keeps the base's entry: a specialisation cannot move it", () => {
    const adapters = [
      adapter("paper", { extends: "document", initDirectories: [dir("glossary", "terms/")] }),
      adapter("document", { initDirectories: [dir("glossary")] }),
    ];
    expect(initDirectoriesFor("paper", adapters)).toEqual([dir("glossary")]);
  });

  test("no adapter, no declared directories, an unknown type, or an extends cycle give none and do not hang", () => {
    expect(initDirectoriesFor(undefined, [adapter("document", { initDirectories: [dir("glossary")] })])).toEqual([]);
    expect(initDirectoriesFor("document", [adapter("document")])).toEqual([]);
    expect(initDirectoriesFor("thesis", [adapter("document", { initDirectories: [dir("glossary")] })])).toEqual([]);
    const cyc = [adapter("a", { extends: "b", initDirectories: [dir("x")] }), adapter("b", { extends: "a", initDirectories: [dir("y")] })];
    expect(initDirectoriesFor("a", cyc).map((d) => d.id).sort()).toEqual(["x", "y"]);
  });
});

describe("ContentAdapterDeclarationSchema.initDirectories", () => {
  const base = { contentType: "document", module: "adapters/document/index.ts", className: "D" };
  test("accepts a folio-relative directory with its kinds", () => {
    expect(ContentAdapterDeclarationSchema.safeParse({ ...base, initDirectories: [dir("glossary")] }).success).toBe(true);
  });
  test.each([
    ["no trailing slash", { ...dir("glossary"), path: "glossary" }],
    ["absolute", { ...dir("glossary"), path: "/glossary/" }],
    ["escaping", { ...dir("glossary"), path: "../glossary/" }],
    ["no kinds", { ...dir("glossary"), graphTypologies: [] }],
    ["an unknown field", { ...dir("glossary"), dependents: "reproduce" }],
  ])("refuses an entry that is %s", (_why, entry) => {
    expect(ContentAdapterDeclarationSchema.safeParse({ ...base, initDirectories: [entry] }).success).toBe(false);
  });
});

describe("initFolio writes the adapter's directories", () => {
  const made: string[] = [];
  afterEach(() => {
    while (made.length) rmSync(made.pop()!, { recursive: true, force: true });
  });

  test("the declaration lists, after folio/, exactly what this checkout's adapters declare, and each exists on disk", () => {
    const base = mkdtempSync(join(tmpdir(), "folio-init-adapter-dirs-"));
    made.push(base);
    const d = join(base, "folio");
    mkdirSync(d);
    initFolio({
      targetDir: d,
      contentType: "document",
      slug: "adapter-dirs",
      title: "Adapter Dirs",
      authors: ["A. Author"],
      link: "sibling",
      assistantPath: "folio-assistant",
      skipVcs: true,
    });
    const decl = JSON.parse(readFileSync(join(d, instanceDeclarationFilename("adapter-dirs")), "utf-8"));
    const ids: string[] = decl.directories.map((x: { id: string }) => x.id);
    const want = initDirectoriesFor("document", BUILTIN_ADAPTERS).map((x) => x.id);
    expect(ids.slice(0, 1 + want.length)).toEqual(["folio", ...want]);
    for (const x of initDirectoriesFor("document", BUILTIN_ADAPTERS)) expect(existsSync(join(d, x.path))).toBe(true);
  });
});
