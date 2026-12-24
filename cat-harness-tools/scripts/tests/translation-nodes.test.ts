/**
 * Translation sources are nodes (owner, 2026-11-13, node-kind audit: every
 * listed node kind has an IRI, a JSON-LD document, a row and a page, no
 * waivers). Each `.po` and `.pot` is minted
 * `translationSource/<path under the directory>` by the export
 * (`lib/translation-nodes.ts`); the translation-status viewer writes a page
 * per layer listing every string set, and one per string set.
 */
import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { TRANSLATION_SOURCES_KIND, TRANSLATION_SUBJECT_KIND, translationNodes } from "../lib/translation-nodes.ts";
import { SUBJECT_KINDS, subjectIri } from "../lib/subject-iri.ts";
import { byStem, SOURCE_CSS, SOURCE_CSS_FILE, sourcePages, statusPage } from "../gen-translation-status.ts";
import { CLASS_GLOSSES } from "../../schemas/content/vocabulary.ts";

const made: string[] = [];
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});

const PO = `msgid ""\nmsgstr "Content-Type: text/plain; charset=UTF-8\\n"\n\nmsgid "Hello"\nmsgstr "Hola"\n\nmsgid "Bye"\nmsgstr ""\n`;

function layer(): string {
  const root = mkdtempSync(join(tmpdir(), "tr-nodes-"));
  made.push(root);
  writeFileSync(
    join(root, "acme.json"),
    JSON.stringify({ name: "acme", version: "0.1.0", directories: [{ id: "acme-translations", path: "translations/", graphTypologies: [TRANSLATION_SOURCES_KIND] }] }),
  );
  mkdirSync(join(root, "translations", "xx", "processes"), { recursive: true });
  writeFileSync(join(root, "translations", "xx", "processes", "x.po"), PO);
  writeFileSync(join(root, "translations", "xx", "processes", "x.pot"), PO);
  writeFileSync(join(root, "translations", "xx", "index.po"), PO);
  writeFileSync(join(root, "translations", "README.md"), "not a node");
  return root;
}

describe("a translation source's IRI", () => {
  test("is a subject kind kg-export may mint, ending kept, and its class is glossed", () => {
    expect(SUBJECT_KINDS).toContain(TRANSLATION_SUBJECT_KIND);
    expect(subjectIri("https://e.org/fa/acme/acme.jsonld", TRANSLATION_SUBJECT_KIND, "xx/processes/x.pot")).toBe(
      "https://e.org/fa/acme/translationSource/xx/processes/x.pot",
    );
    expect(CLASS_GLOSSES.TranslationSource?.gloss).toBeTruthy();
  });
});

describe("the sources a layer declares", () => {
  test("every .po and .pot is a node, with its id, stem and locale; a catalogue and its template share a stem", () => {
    const nodes = translationNodes(layer());
    expect(nodes.map((n) => [n.id, n.stem, n.locale, n.template, n.sourcePath])).toEqual([
      ["xx/index.po", "xx/index", "xx", false, "translations/xx/index.po"],
      ["xx/processes/x.po", "xx/processes/x", "xx", false, "translations/xx/processes/x.po"],
      ["xx/processes/x.pot", "xx/processes/x", "xx", true, "translations/xx/processes/x.pot"],
    ]);
    expect([...byStem(nodes).keys()]).toEqual(["xx/index", "xx/processes/x"]);
  });
});

describe("each string set is a row and a page", () => {
  const nodes = translationNodes(layer());
  const iri = (n: { id: string }) => `https://e.org/fa/acme/translationSource/${n.id}`;
  const { pages } = sourcePages("acme", nodes, iri, () => PO);

  test("the layer's page lists each string set, linking its page, its IRI and its JSON-LD", () => {
    const html = pages.get("")!;
    expect(html).toContain('<a href="xx/processes/x/"><code>xx/processes/x</code></a>');
    expect(html).toContain('href="https://e.org/fa/acme/translationSource/xx/processes/x.po.jsonld"');
  });

  test("a string set's page names its catalogue's JSON-LD as the alternate, and counts its strings", () => {
    const html = pages.get("xx/processes/x")!;
    expect(html).toContain('alternate_jsonld: "https://e.org/fa/acme/translationSource/xx/processes/x.po.jsonld"');
    expect(html).toContain("1 translated · 0 fuzzy · 1 untranslated of 2");
    expect(html).toContain('<a href="../../../">every acme catalogue</a>');
  });

  test("each page links the one shared stylesheet instead of inlining it", () => {
    expect(SOURCE_CSS_FILE).toBe("translation-sources.css");
    expect(SOURCE_CSS).toContain(".ts-node");
    expect(SOURCE_CSS).not.toContain("<style>");
    const layerHtml = pages.get("")!;
    expect(layerHtml).toContain('<link rel="stylesheet" href="../translation-sources.css">');
    expect(layerHtml).not.toContain("<style>");
    const setHtml = pages.get("xx/processes/x")!;
    expect(setHtml).toContain('<link rel="stylesheet" href="../../../../translation-sources.css">');
    expect(setHtml).not.toContain(".ts-node {");
  });

  test("the status page links each layer's page", () => {
    const html = statusPage({ locales: [], changedAt: "2026-11-16", scope: "acme/translations", layerPages: ["acme"] });
    expect(html).toContain('<a href="acme/">acme</a>');
  });
});

describe("a string set's page shows its strings, its stats and its languages", () => {
  const FUZZY = `msgid ""\nmsgstr ""\n\n#. a note\n#: src/a.md:3\nmsgid "Hello"\nmsgstr "Hola"\n\n#, fuzzy\n#| msgid "Good bye"\nmsgid "Bye"\nmsgstr "Adiós"\n\nmsgid "Cat & dog"\nmsgstr ""\n\nmsgid "one"\nmsgid_plural "many"\nmsgstr[0] "uno"\nmsgstr[1] "muchos"\n`;
  const root = mkdtempSync(join(tmpdir(), "tr-strings-"));
  made.push(root);
  writeFileSync(
    join(root, "acme.json"),
    JSON.stringify({ name: "acme", version: "0.1.0", directories: [{ id: "acme-translations", path: "translations/", graphTypologies: [TRANSLATION_SOURCES_KIND] }] }),
  );
  for (const l of ["es", "fr"]) mkdirSync(join(root, "translations", l), { recursive: true });
  writeFileSync(join(root, "translations", "es", "note.po"), FUZZY);
  writeFileSync(join(root, "translations", "fr", "note.po"), PO);
  writeFileSync(join(root, "translations", "fr", "other.po"), PO);
  // The shared template sits directly under the directory: no locale.
  writeFileSync(join(root, "translations", "note.pot"), PO);
  const nodes = translationNodes(root);
  const texts = new Map(nodes.map((n) => [n.id, n.locale === "es" ? FUZZY : PO]));
  const { pages } = sourcePages("acme", nodes, () => undefined, (n) => texts.get(n.id));
  const es = pages.get("es/note")!;

  test("every string, source and translation, each marked with its state", () => {
    expect(es).toContain('<tr id="s1" class="ts-st-translated">');
    expect(es).toContain("Hola");
    expect(es).toContain('<tr id="s2" class="ts-st-fuzzy">');
    expect(es).toContain("translated from an earlier source: Good bye");
    expect(es).toContain('<tr id="s3" class="ts-st-untranslated">');
    expect(es).toContain("Cat &amp; dog");
    expect(es).toContain("muchos");
    expect(es).toContain("<code>src/a.md:3</code>");
  });

  test("the stats", () => {
    expect(es).toContain('<div class="ts-stat ts-s-translated"><b>2</b>translated');
    expect(es).toContain('<div class="ts-stat ts-s-fuzzy"><b>1</b>fuzzy');
  });

  test("every language, with its coverage, linking its own page of the same strings", () => {
    expect(es).toContain('aria-current="page">Spanish (es)');
    expect(es).toContain('<a href="../../fr/note/" hreflang="fr">French (fr)<span class="ts-meta">50% · 1/2');
    expect(pages.get("fr/other")!).toContain("Spanish (es)<span class=\"ts-meta\">no catalogue");
  });

  test("a shared template is the string set's template, not a language", () => {
    expect(nodes.find((n) => n.id === "note.pot")!.locale).toBe("");
    expect(es).toContain('<a href="../../note/">Template (<code>.pot</code>)');
    expect(es).not.toContain("note.pot<span");
    const tpl = pages.get("note")!;
    expect(tpl).toContain('aria-current="page">Template (<code>.pot</code>)');
    expect(tpl).toContain('<a href="../es/note/" hreflang="es">Spanish (es)');
  });

  test("the layer's page shows each language's coverage and each string set by language", () => {
    const html = pages.get("")!;
    expect(html).toContain('<tr id="lang-fr"><th scope="row">French (fr)</th><td class="ts-num">2 / 2</td>');
    expect(html).toContain('<a href="es/note/" title="Spanish (es)">50%');
  });
});
