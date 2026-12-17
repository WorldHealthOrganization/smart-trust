/**
 * Each content node is served at its IRI, `<iriBase>v<major>/<@id>` (IRI fix
 * 1A, a; owner 2026-11-18), as `<@id>/index.html` and `<@id>/index.jsonld`,
 * and every copy the site publishes names that IRI.
 */
import { afterAll, describe, expect, test } from "bun:test";
import jsonld from "jsonld";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { FOLIO_BASE } from "@litlfred/cat-harness-tools/schemas/kg/jsonld.js";

import { writeNodeIris } from "../build-document-site.ts";
import { atCurrentBase, graphDocument, nodeIri, sharedContext, nodeIriFiles, nodePage, nodeServedFiles, nodeSitePath } from "./node-iri-files.ts";

const site = "https://example.org/folio/";
const node = (id: string, base = `${site}v0/`, extra: Record<string, unknown> = {}) =>
  `${JSON.stringify({ "@context": ["https://example.org/folio/ns/context/v1.jsonld", { "@base": base }], "@id": id, ...extra }, null, 2)}\n`;

describe("nodeIri", () => {
  test("a relative @id resolves against the context's @base", () => {
    expect(nodeIri(node("papers/doc/blocks/a"))).toBe(`${site}v0/papers/doc/blocks/a`);
  });
  test("an absolute @id is itself, without its fragment", () => {
    expect(nodeIri(node("https://other.example/x#frag"))).toBe("https://other.example/x");
  });
  test("no @id, a blank node or text that is not JSON has none", () => {
    expect(nodeIri(JSON.stringify({ "@context": [] }))).toBeUndefined();
    expect(nodeIri(node("_:b0"))).toBeUndefined();
    expect(nodeIri("not json")).toBeUndefined();
  });
});

describe("nodeSitePath", () => {
  test("an IRI under the site is its path there", () => {
    expect(nodeSitePath(`${site}v0/library/e/sections/s1`, site)).toBe("v0/library/e/sections/s1");
    expect(nodeSitePath(`${site}v0/library/e/sections/s1`, "https://example.org/folio")).toBe("v0/library/e/sections/s1");
  });
  test("another site's IRI, a directory or the site itself is not a node path here", () => {
    expect(nodeSitePath("https://example.org/other/v0/x", site)).toBeUndefined();
    expect(nodeSitePath(`${site}v0/x/`, site)).toBeUndefined();
    expect(nodeSitePath(site, site)).toBeUndefined();
  });
});

describe("nodeIriFiles", () => {
  test("each node at its IRI: a page at <path>/index.html linking where it is read, and the node beside it", () => {
    const text = node("papers/doc/blocks/a");
    const { files, collisions } = nodeIriFiles([{ text, source: "a.jsonld", page: "en/doc/#a" }], site);
    expect(collisions).toEqual([]);
    expect([...files.keys()].sort()).toEqual(["v0/papers/doc/blocks/a/index.html", "v0/papers/doc/blocks/a/index.jsonld"]);
    expect(files.get("v0/papers/doc/blocks/a/index.jsonld")).toBe(text);
    const html = files.get("v0/papers/doc/blocks/a/index.html")!;
    expect(html).toContain('href="../../../../../en/doc/#a"');
    expect(html).toContain('href="index.jsonld"');
    expect(html).toContain('<script type="application/ld+json">');
  });
  test("a node and a node under its IRI are served side by side", () => {
    const { files } = nodeIriFiles([{ text: node("library/e"), source: "e" }, { text: node("library/e/sections/s"), source: "s" }], site);
    expect([...files.keys()].sort()).toEqual(["v0/library/e/index.html", "v0/library/e/index.jsonld", "v0/library/e/sections/s/index.html", "v0/library/e/sections/s/index.jsonld"]);
  });
  test("a node of another site is left out", () => {
    expect(nodeIriFiles([{ text: node("x", FOLIO_BASE), source: "x.jsonld" }], site).files.size).toBe(0);
  });
  test("two different nodes at one IRI are a collision; the same node twice is not", () => {
    const a = node("library/e/s", undefined, { title: "one" });
    const b = node("library/e/s", undefined, { title: "two" });
    expect(nodeIriFiles([{ text: a, source: "1" }, { text: a, source: "2" }], site).collisions).toEqual([]);
    expect(nodeIriFiles([{ text: a, source: "1" }, { text: b, source: "2" }], site).collisions).toEqual([`${site}v0/library/e/s: published by both 1 and 2, with different content`]);
  });
});

describe("nodePage", () => {
  test("escapes the IRI and keeps </ out of the embedded script", () => {
    const html = nodePage(`${site}v0/x<y`, "v0/x", node("x", undefined, { note: "</script><b>" }));
    expect(html).toContain("x&lt;y");
    expect(html).not.toContain("</script><b>");
    expect(html).not.toContain("canonical");
  });
  test("is a page about the node: its label, its types and its properties", () => {
    const html = nodePage(`${site}v0/papers/doc/blocks/a`, "v0/papers/doc/blocks/a", node("papers/doc/blocks/a", undefined, { "@type": ["doco:Section"], label: "prose:a", kind: "prose", see: "https://example.org/x" }));
    expect(html).toContain("<h1>prose:a</h1>");
    expect(html).toContain("<code>doco:Section</code>");
    expect(html).toContain("<dt>kind</dt><dd>prose</dd>");
    expect(html).toContain('<a href="https://example.org/x">');
  });
  test("a block's own text is shown, its links moved from the document page to this one (owner, 2026-12-01)", () => {
    const rel = "v0/papers/doc/blocks/a";
    const html = nodePage(`${site}${rel}`, rel, node("papers/doc/blocks/a", undefined, { label: "prose:a" }), "en/doc/#prose:a", {
      html: '<p>See <a href="#prose:b">b</a>, <img src="media/f.svg"> and <a href="https://example.org/y">y</a>.</p>',
      htmlDir: "en/doc",
      sourceUrl: "https://github.com/o/r/blob/main/folio/doc/a.md",
      head: '<script src="katex.js"></script>\n',
    });
    expect(html).toContain('<section class="fa-node-text">');
    // An in-page link names a block of the document: it goes to the document page.
    expect(html).toContain('href="../../../../../en/doc/#prose:b"');
    expect(html).toContain('src="../../../../../en/doc/media/f.svg"');
    expect(html).toContain('href="https://example.org/y"');
    expect(html).toContain('Source: <a href="https://github.com/o/r/blob/main/folio/doc/a.md">');
    expect(html.indexOf('<script src="katex.js">')).toBeLessThan(html.indexOf("</head>"));
  });
  test("without text, the page is as before", () => {
    const rel = "v0/papers/doc/blocks/a";
    const n = node("papers/doc/blocks/a", undefined, { label: "prose:a" });
    expect(nodePage(`${site}${rel}`, rel, n, "en/doc/#prose:a", {})).toBe(nodePage(`${site}${rel}`, rel, n, "en/doc/#prose:a"));
    expect(nodePage(`${site}${rel}`, rel, n)).not.toContain("fa-node-text");
  });
});

describe("nodeServedFiles", () => {
  test("a node path is served from its directory's index.html, with the node as index.jsonld", () => {
    expect(nodeServedFiles("v0/papers/doc/blocks/a")).toEqual({ html: "v0/papers/doc/blocks/a/index.html", jsonld: "v0/papers/doc/blocks/a/index.jsonld" });
  });
});

describe("graphDocument", () => {
  test("each member's @id is the IRI nodeIri mints for it, its fragment kept", () => {
    const g = JSON.parse(graphDocument([node("papers/doc/blocks/a"), node("papers/doc/blocks/b#x"), node("https://other.example/c")])) as { "@graph": Array<Record<string, unknown>> };
    expect(g["@graph"].map((n) => n["@id"])).toEqual([`${site}v0/papers/doc/blocks/a`, `${site}v0/papers/doc/blocks/b#x`, "https://other.example/c"]);
  });
  test("the members' shared context is written once, at the top, and no member repeats it", () => {
    const g = JSON.parse(graphDocument([node("papers/doc/blocks/a"), node("papers/doc/blocks/b")])) as Record<string, unknown> & { "@graph": Array<Record<string, unknown>> };
    expect(g["@context"]).toEqual(["https://example.org/folio/ns/context/v1.jsonld", { "@base": `${site}v0/` }]);
    expect(g["@graph"].every((n) => !("@context" in n))).toBe(true);
  });
  test("a member's IRI is the same whether its @base is read from the context or not", () => {
    const g = JSON.parse(graphDocument([node("papers/doc/blocks/a")])) as { "@graph": Array<{ "@id": string }> };
    // Resolved against the graph file's own URL, as a reader that ignores the context does.
    expect(new URL(g["@graph"][0]!["@id"], `${site}doc/graph.jsonld`).href).toBe(nodeIri(node("papers/doc/blocks/a"))!);
  });
  test("a blank node keeps its @id", () => {
    const g = JSON.parse(graphDocument([node("_:b0")])) as { "@graph": Array<{ "@id": string }> };
    expect(g["@graph"][0]!["@id"]).toBe("_:b0");
  });
  test("members that cannot share a context each keep their own", () => {
    const g = JSON.parse(graphDocument([node("papers/doc/blocks/a"), node("papers/doc/blocks/b", `${site}v1/`)])) as Record<string, unknown> & { "@graph": Array<Record<string, unknown>> };
    expect("@context" in g).toBe(false);
    expect(g["@graph"].map((n) => (n["@context"] as unknown[])[1])).toEqual([{ "@base": `${site}v0/` }, { "@base": `${site}v1/` }]);
  });

  // The hoisting must not change one triple: the graph expands to exactly the
  // members expanded one by one, each under its own context.
  test("the shared-context graph expands to the same RDF as its members, each under its own context", async () => {
    const ctxUrl = "https://example.org/folio/ns/context/v1.jsonld";
    const layerContext = {
      "@context": {
        "@version": 1.1,
        "@protected": true,
        dcterms: "http://purl.org/dc/terms/",
        "cat-harness": "https://example.org/cat-harness/v0/ns/",
        "folio-assistant-core": "https://example.org/folio-assistant-core/v0/ns/",
        title: "dcterms:title",
        uses: { "@id": "cat-harness:uses", "@type": "@id", "@container": "@set" },
      },
    };
    const documentLoader = async (url: string) => {
      if (url !== ctxUrl) throw new Error(`no network in this test: ${url}`);
      return { contextUrl: null, documentUrl: url, document: layerContext };
    };
    const member = (id: string, prefix: [string, string], type: string, uses: string[]) =>
      `${JSON.stringify({ "@context": [ctxUrl, { "@base": `${site}v0/`, [prefix[0]]: prefix[1] }], "@id": id, "@type": [type], title: id, uses }, null, 2)}\n`;
    const texts = [
      member("papers/doc/blocks/a", ["folio-assistant-core", "https://example.org/folio-assistant-core/v0/ns/"], "folio-assistant-core:Remark", ["papers/doc/blocks/b"]),
      member("papers/doc/blocks/b", ["folio-assistant-sci", "https://example.org/folio-assistant-sci/v0/ns/"], "folio-assistant-sci:Proposition", ["papers/doc/blocks/a", "papers/doc/blocks/a#p"]),
    ];
    const graph = JSON.parse(graphDocument(texts)) as Record<string, unknown>;
    expect(Array.isArray(graph["@context"])).toBe(true);
    const nquads = async (doc: unknown) => (await jsonld.toRDF(doc as never, { format: "application/n-quads", documentLoader } as never)) as unknown as string;
    const sorted = (s: string) => s.split("\n").filter(Boolean).sort();
    const before = (await Promise.all(texts.map((t) => nquads(JSON.parse(t))))).flatMap(sorted).sort();
    const after = sorted(await nquads(graph));
    expect(after.length).toBeGreaterThan(0);
    expect(after).toEqual(before);
  });
});

describe("sharedContext", () => {
  const url = "https://example.org/folio/ns/context/v1.jsonld";
  test("one layer context and one @base, with every member's prefixes", () => {
    expect(sharedContext([[url, { "@base": "b/", p: "P" }], [url, { "@base": "b/", q: "Q" }]])).toEqual([url, { "@base": "b/", p: "P", q: "Q" }]);
  });
  test("no shared context when a URL, a @base or a prefix differs, or a member has no @base", () => {
    expect(sharedContext([[url, { "@base": "b/" }], ["https://other/ctx", { "@base": "b/" }]])).toBeUndefined();
    expect(sharedContext([[url, { "@base": "b/" }], [url, { "@base": "c/" }]])).toBeUndefined();
    expect(sharedContext([[url, { "@base": "b/", p: "P" }], [url, { "@base": "b/", p: "Q" }]])).toBeUndefined();
    expect(sharedContext([[url, { "@base": "b/" }], [url, { p: "P" }]])).toBeUndefined();
    expect(sharedContext([url])).toBeUndefined();
    expect(sharedContext([])).toBeUndefined();
  });
});

describe("atCurrentBase", () => {
  test("a node off the old shared base, or not JSON, is returned unchanged", () => {
    const text = node("x");
    expect(atCurrentBase(text, "/nowhere/x.jsonld")).toBe(text);
    expect(atCurrentBase("not json", "/nowhere/x.jsonld")).toBe("not json");
  });
  test("a node on the old shared base, in no layer, keeps it", () => {
    const text = node("x", FOLIO_BASE);
    expect(atCurrentBase(text, join(tmpdir(), "no-layer", "x.jsonld"))).toBe(text);
  });
});

describe("writeNodeIris", () => {
  const roots: string[] = [];
  afterAll(() => roots.forEach((r) => rmSync(r, { recursive: true, force: true })));
  const repo = (decl: Record<string, unknown>) => {
    const r = mkdtempSync(join(tmpdir(), "node-iris-"));
    roots.push(r);
    writeFileSync(join(r, "folio.json"), JSON.stringify({ $schema: "cat-harness-declaration/1.0.0", name: "folio", ...decl }));
    return r;
  };
  test("writes each node under the site the folio's iriBase names", () => {
    const r = repo({ iriBase: site, version: "0.1.0" });
    const out = join(r, "_site");
    expect(writeNodeIris(r, out, [{ text: node("papers/doc/blocks/a"), source: "a", page: "en/doc/#a" }])).toEqual([]);
    expect(existsSync(join(out, "v0", "papers", "doc", "blocks", "a", "index.jsonld"))).toBe(true);
    expect(readFileSync(join(out, "v0", "papers", "doc", "blocks", "a", "index.html"), "utf-8")).toContain("en/doc/#a");
  });
  test("a folio declaring no iriBase serves no node IRI, and writes nothing", () => {
    const r = repo({});
    const out = join(r, "_site");
    expect(writeNodeIris(r, out, [{ text: node("papers/doc/blocks/a"), source: "a" }])).toEqual([]);
    expect(existsSync(out)).toBe(false);
  });
});
