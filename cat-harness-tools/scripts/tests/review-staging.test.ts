/**
 * The review page's staging list (owner, 2026-12-04: the main site's review
 * page "needs to show dynamically all the staging").
 */
import { describe, expect, test } from "bun:test";

import { reviewPageHtml } from "../gen-review-page.js";
import { mergeRows, prsWithoutPreview, rowsFromIndex, slugsFromListing, stagingSite, withStagingFacts } from "../review-staging.js";

describe("stagingSite — where the list is read from", () => {
  test("a project site's main review page", () => {
    expect(stagingSite("https://litlfred.github.io/qou/en/review/index.html", "../../")).toEqual({
      siteRoot: "https://litlfred.github.io/qou/", here: "en/review/", owner: "litlfred", repo: "qou",
    });
    expect(stagingSite("https://litlfred.github.io/qou/en/review/", "../../").siteRoot).toBe("https://litlfred.github.io/qou/");
  });

  test("opened inside a preview, the list is the main site's", () => {
    const s = stagingSite("https://o.github.io/r/branches/claude-x/en/review/", "../../");
    expect(s.siteRoot).toBe("https://o.github.io/r/");
    expect(s.repo).toBe("r");
  });

  test("a user site, a locale-less page, and a custom domain", () => {
    expect(stagingSite("https://o.github.io/en/review/", "../../").repo).toBe("o.github.io");
    expect(stagingSite("https://o.github.io/r/review/", "../").here).toBe("review/");
    const c = stagingSite("https://docs.example.org/en/review/", "../../");
    expect(c.owner).toBe("");
    expect(c.siteRoot).toBe("https://docs.example.org/");
  });
});

describe("the two sources, merged", () => {
  const index = { "@graph": [{ slug: "feat-a", branch: "feat/a", commit: "abcdef1234", pr: 12, builtAt: "2026-12-03T10:00:00Z" }, { slug: "../x" }] };
  const listing = [
    { type: "dir", name: "feat-a" }, { type: "dir", name: "feat-b" }, { type: "file", name: "index.jsonld" },
    { type: "dir", name: "_retired" }, { type: "dir", name: ".git" },
  ];

  test("the index's nodes; a node that names no single directory is left out", () => {
    expect(rowsFromIndex(index).map((r) => r.slug)).toEqual(["feat-a"]);
    expect(rowsFromIndex(null)).toEqual([]);
  });

  test("the listing's preview directories only", () => {
    expect(slugsFromListing(listing, "branches").map((r) => r.slug)).toEqual(["feat-a", "feat-b"]);
  });

  test("a preview in both is listed once, with the index's facts and staging.json filling the rest", () => {
    const rows = mergeRows([rowsFromIndex(index), slugsFromListing(listing, "branches")]);
    expect(rows.map((r) => r.slug)).toEqual(["feat-a", "feat-b"]);
    const b = withStagingFacts(rows[1]!, { branch: "feat/b", pr: "13", sha: "123", built: "2026-12-04T00:00:00Z" });
    expect(b).toMatchObject({ branch: "feat/b", pr: "13", sha: "123" });
    expect(mergeRows([[rows[0]!, b]]).map((r) => r.slug)).toEqual(["feat-b", "feat-a"]);
  });

  test("the open PRs with no preview, matched by number, branch or slug", () => {
    const rows = mergeRows([rowsFromIndex(index), [withStagingFacts(slugsFromListing(listing, "branches")[1]!, { branch: "feat/b" })]]);
    const prs = [
      { number: 12, title: "a", branch: "other", url: "" },
      { number: 13, title: "b", branch: "feat/b", url: "" },
      { number: 14, title: "c", branch: "feat/c", url: "" },
    ];
    expect(prsWithoutPreview(prs, rows).map((p) => p.number)).toEqual([14]);
  });
});

describe("the page", () => {
  const html = reviewPageHtml();
  test("lists the previews where there is no ChangeSet, never as markup", () => {
    expect(html).toContain('id="staging-sec"');
    expect(html).toContain("loadStaging();");
    expect(html).toContain('"branches/index.jsonld"');
    expect(html).toContain("/contents/");
    expect(html).not.toContain("innerHTML");
  });
});
