import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  FEATURE_BUILDS_HREF,
  README_BANNER,
  landingHtml,
  landingModel,
  readmeFindings,
  readmeMarkdown,
  rebaseLinks,
  siteFindings,
  sourcePointerProse,
  standardFiles,
  standardPageBody,
} from "./standard-pages.ts";

const cfg = { repo: "o/r", branch: "main" };
const repo = () => mkdtempSync(join(tmpdir(), "std-pages-"));

describe("standardFiles", () => {
  test("presentFilesFound: present files are found, absent ones are not, .github counts", () => {
    const r = repo();
    writeFileSync(join(r, "CONTRIBUTING.md"), "# Contributing\n");
    writeFileSync(join(r, "LICENSE"), "CC BY 4.0\n");
    mkdirSync(join(r, ".github"));
    writeFileSync(join(r, ".github", "SECURITY.md"), "Report privately.\n");
    const f = standardFiles(r);
    expect(f.map((x) => x.id)).toEqual(["contributing", "security", "license"]);
    expect(f.find((x) => x.id === "security")!.source).toBe(".github/SECURITY.md");
    expect(f[0]!.href).toBe("about/contributing/");
  });
  test("noneNoSection: no standard file, no section on the landing", () => {
    const r = repo();
    const m = landingModel(r, { documents: [], also: [], buildType: "full" });
    expect(landingHtml(m, { preambleHtml: "", docList: "", reviewHref: "review/index.html", cfg })).not.toContain("About this repository");
  });
});

describe("standard page", () => {
  test("pageHasChrome: a rendered page links its source through edit, source and feedback", async () => {
    const r = repo();
    writeFileSync(join(r, "CONTRIBUTING.md"), "# Contributing\n\nSee [the contributors](CONTRIBUTORS.md) and [the paper](folio/x.md).\n");
    writeFileSync(join(r, "CONTRIBUTORS.md"), "- a\n");
    const files = standardFiles(r);
    const html = await standardPageBody(r, files[0]!, files, cfg);
    expect(html).toContain('href="https://github.com/o/r/edit/main/CONTRIBUTING.md"');
    expect(html).toContain('href="https://github.com/o/r/blob/main/CONTRIBUTING.md"');
    expect(html).toContain("issues/new?");
    expect(html).toContain('href="../contributors/"');
    expect(html).toContain('href="https://github.com/o/r/blob/main/folio/x.md"');
  });
  test("plainTextPre: a file that is not Markdown is shown as text", async () => {
    const r = repo();
    writeFileSync(join(r, "LICENSE"), "A <b> license\n");
    const files = standardFiles(r);
    expect(await standardPageBody(r, files[0]!, files, cfg)).toContain("<pre class=\"fa-standard-text\">A &lt;b&gt; license");
  });
  test("absoluteLinksKept: absolute links and anchors are untouched", () => {
    expect(rebaseLinks('<a href="https://x.org/">x</a><a href="#y">y</a>', "CONTRIBUTING.md", [], cfg)).toBe('<a href="https://x.org/">x</a><a href="#y">y</a>');
  });
});

describe("landing", () => {
  test("mainLinksFeatureBuilds: a full build links the feature builds, not the review page", () => {
    const m = landingModel(repo(), { documents: [], also: [], buildType: "full" });
    const html = landingHtml(m, { preambleHtml: "", docList: "", reviewHref: "review/index.html", cfg });
    expect(html).not.toContain("What changed from main");
    expect(html).toContain(`href="${FEATURE_BUILDS_HREF}"`);
  });
  test("previewLinksReview: a preview links what changed from main", () => {
    const m = landingModel(repo(), { documents: [], also: [], buildType: "preview" });
    const html = landingHtml(m, { preambleHtml: "", docList: "", reviewHref: "review/index.html", cfg });
    expect(html).toContain('href="review/index.html">What changed from main');
  });
  test("preambleChrome: the preamble carries edit chrome for INDEX.md", () => {
    const r = repo();
    writeFileSync(join(r, "INDEX.md"), "Hello\n");
    const m = landingModel(r, { documents: [], also: [], buildType: "full" });
    expect(landingHtml(m, { preambleHtml: "<div>Hello</div>", docList: "", reviewHref: "r", cfg })).toContain("edit/main/INDEX.md");
  });
  test("preambleLinksRebased: INDEX.md links to a standard file go to its page, other paths to GitHub", () => {
    const r = repo();
    writeFileSync(join(r, "INDEX.md"), "x\n");
    writeFileSync(join(r, "CONTRIBUTING.md"), "x\n");
    const m = landingModel(r, { documents: [], also: [], buildType: "full" });
    const html = landingHtml(m, { preambleHtml: '<a href="CONTRIBUTING.md">c</a><a href="ACCURACY.md">a</a>', docList: "", reviewHref: "r", cfg });
    expect(html).toContain('href="about/contributing/"');
    expect(html).toContain('href="https://github.com/o/r/blob/main/ACCURACY.md"');
  });
});

describe("README", () => {
  test("readmeMirrorsLanding: README carries the banner, the preamble, the documents and the standard files", () => {
    const r = repo();
    writeFileSync(join(r, "INDEX.md"), "Intro text.\n");
    writeFileSync(join(r, "CONTRIBUTING.md"), "x\n");
    const m = landingModel(r, { documents: [{ title: "Doc", page: "en/doc/index.html" }], also: [], buildType: "full", repo: "o/r" });
    const md = readmeMarkdown(m);
    expect(md.startsWith(README_BANNER)).toBe(true);
    expect(md).toContain("Intro text.");
    expect(md).toContain("[Doc](https://o.github.io/r/en/doc/)");
    expect(md).toContain("[Contributing](CONTRIBUTING.md)");
  });
  test("linkTextEscaped: backslashes and brackets in a title are escaped in README links", () => {
    const m = landingModel(repo(), { documents: [{ title: "A\\B [x]", page: "en/doc/index.html" }], also: [], buildType: "full", repo: "o/r" });
    expect(readmeMarkdown(m)).toContain("[A\\\\B \\[x\\]](https://o.github.io/r/en/doc/)");
  });
  test("handWrittenFlagged: a hand-written README is flagged with the action", () => {
    const r = repo();
    writeFileSync(join(r, "README.md"), "# Mine\n");
    const f = readmeFindings(r, `${README_BANNER}\n# X\n`);
    expect(f[0]!.message).toContain("hand-written");
    expect(f[0]!.action).toContain("INDEX.md");
  });
  test("staleFlaggedAtLine: a stale README names the first differing line", () => {
    const r = repo();
    writeFileSync(join(r, "README.md"), `${README_BANNER}\n# X\nold\n`);
    expect(readmeFindings(r, `${README_BANNER}\n# X\nnew\n`)[0]!.line).toBe(3);
  });
  test("currentClean: a current README has no finding", () => {
    const r = repo();
    writeFileSync(join(r, "README.md"), `${README_BANNER}\n`);
    expect(readmeFindings(r, `${README_BANNER}\n`)).toEqual([]);
  });
});

describe("QA", () => {
  test("sourcePointerFound: source-pointer prose is found with its line", () => {
    const f = sourcePointerProse("INDEX.md", "Hi\n*This preamble is the file `INDEX.md` at the repository root. Edit it to change this text.*\n");
    expect(f).toHaveLength(1);
    expect(f[0]!.line).toBe(2);
  });
  test("siteMissingPageAndLink: a present file with no page and no link gives two findings", () => {
    const r = repo();
    writeFileSync(join(r, "LICENSE"), "x\n");
    const site = mkdtempSync(join(tmpdir(), "site-"));
    writeFileSync(join(site, "index.html"), "<h1>Documents</h1>");
    expect(siteFindings(site, standardFiles(r)).map((f) => f.check)).toEqual(["standard-page-rendered", "standard-page-linked"]);
  });
  test("siteComplete: a built page and a landing link clear it", () => {
    const r = repo();
    writeFileSync(join(r, "LICENSE"), "x\n");
    const site = mkdtempSync(join(tmpdir(), "site-"));
    mkdirSync(join(site, "about", "license"), { recursive: true });
    writeFileSync(join(site, "about", "license", "index.html"), "x");
    writeFileSync(join(site, "index.html"), '<a href="about/license/">License</a>');
    expect(siteFindings(site, standardFiles(r))).toEqual([]);
  });
});
