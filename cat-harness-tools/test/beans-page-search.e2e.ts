/**
 * `/beans/` is a THEMED page and its work plan can be searched — issue #2418.
 *
 * Owner, 2026-10-07: *"https://litlfred.github.io/folio-assistant/beans/ (and
 * other pages) have no top search/folio/local on the display. also on beans/
 * visualizer no way to search within beans.... (separate search like public
 * comments)"*.
 *
 * ## What is real here and what is not
 *
 * Real: the COMMITTED generated page (`docs/en/cat-harness/beans/index.html`, written by
 * `state-visualizer.ts`), the real `kg-render.js`, `work-plan.js` and
 * `work-plan.css`, and the real bean projection.
 *
 * Not real: Jekyll. The page body is served in a minimal stand-in for the
 * layout carrying what the theme contributes to it: `fa-beans-src` AND
 * `fa-todo-src` from `head_custom.html` — both, because the layout puts both
 * on every page, and the container must still ask for beans only. The band
 * itself is `docs-ui.js`'s and is covered by its own specs; the unit test
 * asserts the page is on the layout that loads it.
 */
import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { AxeBuilder } from "@axe-core/playwright";

import { siteDirFor } from "../schemas/kg/cat-harness.ts";
import { beanPage, type BeanPageInput } from "../scripts/beans-board.ts";
import { HARNESS_ROOT } from "../scripts/lib/roots.ts";
import { declaredPagePath, firstPaintBlock, SCHEME_INK } from "./support/site-pages.ts";
import { overlayPath } from "../scripts/lib/layer-output.ts";

const ROOT = join(HARNESS_ROOT);
const SITE = join(ROOT, siteDirFor(ROOT));
const read = (rel: string) => readFileSync(overlayPath(join(SITE, rel)), "utf8");

const PAGE = readFileSync(overlayPath(declaredPagePath(ROOT, "beans")), "utf8").replace(/^---\n[\s\S]*?\n---\n/, "");
const CSS = read("assets/css/work-plan.css");
const KG = read("assets/js/kg-render.js");
const WP = read("assets/js/work-plan.js");
const INDEX = read("assets/beans/index.json");
const ITEMS = (JSON.parse(INDEX) as { items: { id: string; title: string }[] }).items;

function shell(): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Beans</title>
<meta name="fa-beans-src" content="/assets/beans/index.json">
<meta name="fa-todo-src" content="/assets/todos/index.json">
<style>${CSS}</style>
<!-- The theme's ground, from head_custom.html's own first-paint block: the
     scheme the board's inks resolve to and the ground under them are one, as
     on the site. An unstyled white page, or the dark ground under light inks,
     fails contrast for a reason no reader ever sees. -->
${firstPaintBlock(SITE)}${SCHEME_INK}</head><body>
<main class="main-content" id="main-content">
${PAGE}
</main>
<script>${KG}</script>
<script>${WP}</script></body></html>`;
}

let todoAsked = false;

async function open(p: Page, query = ""): Promise<void> {
  todoAsked = false;
  await p.route("http://site.test/**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/beans/") return route.fulfill({ contentType: "text/html", body: shell() });
    if (url.pathname === "/assets/beans/index.json") {
      return route.fulfill({ contentType: "application/json", body: INDEX });
    }
    if (url.pathname === "/assets/todos/index.json") todoAsked = true;
    return route.fulfill({ status: 404, body: "not found" });
  });
  await p.goto("http://site.test/beans/" + (query ? "?q=" + encodeURIComponent(query) : ""));
  await expect(p.locator("#fa-workplan-q")).toBeVisible();
}

/** A word that is in some titles and not in all of them, taken from the data. */
function probe(): { term: string; count: number } {
  const lower = ITEMS.map((b) => b.title.toLowerCase());
  for (const word of lower.join(" ").split(/[^a-z]+/).filter((w) => w.length >= 6)) {
    const count = lower.filter((t) => t.includes(word)).length;
    if (count > 0 && count < ITEMS.length) return { term: word, count };
  }
  throw new Error("no discriminating word in the bean titles");
}

test.describe("/beans/ — themed, beans only, and searchable (#2418)", () => {
  test("the board mounts from beans only, never asking for the todo index", async ({ page: p }) => {
    expect(ITEMS.length).toBeGreaterThan(0);
    await open(p);
    await expect(p.locator(".fa-workplan-board")).toHaveCount(1);
    expect(todoAsked).toBe(false);
    await expect(p.locator(".fa-workplan-failed")).toHaveCount(0);
  });

  test("typing narrows to the beans that match, and lists them", async ({ page: p }) => {
    const { term } = probe();
    await open(p);
    await p.locator("#fa-workplan-q").fill(term);
    const results = p.locator(".fa-workplan-results");
    await expect(results).toHaveCount(1);
    // Matched as the generator matches: every bean whose id/title/status/type/
    // preview carries the term, so the expected count is computed the same way.
    const all = JSON.parse(INDEX) as {
      items: { id: string; title: string; status: string; type: string; preview?: string }[];
    };
    const expected = all.items.filter((b) =>
      [b.id, b.title, b.status, b.type, b.preview].join(" ").toLowerCase().includes(term),
    ).length;
    await expect(results.locator(".fa-workplan-chart-title")).toContainText(String(expected));
    await expect(results.locator(".fa-workplan-bean-row")).toHaveCount(Math.min(expected, 200));
    // Focus stays in the field across the rebuild, so typing can go on.
    await expect(p.locator("#fa-workplan-q")).toBeFocused();
    // And the search is in the URL, so it can be linked.
    await expect.poll(() => new URL(p.url()).searchParams.get("q")).toBe(term);
  });

  test("a linked ?q= opens already searched", async ({ page: p }) => {
    const { term } = probe();
    await open(p, term);
    await expect(p.locator("#fa-workplan-q")).toHaveValue(term);
    await expect(p.locator(".fa-workplan-results")).toHaveCount(1);
  });

  test("no match says so rather than showing an empty list", async ({ page: p }) => {
    await open(p, "zzzz-no-bean-has-this-zzzz");
    await expect(p.locator(".fa-workplan-results .fa-workplan-chart-title")).toContainText(/No (bean|work item) matches/);
    await expect(p.locator(".fa-workplan-results .fa-workplan-bean-row")).toHaveCount(0);
  });

  test("multi-term search narrows results using logical AND", async ({ page: p }) => {
    const candidate = ITEMS.find((b) => b.title.split(/\s+/).filter((w) => w.length >= 4).length >= 2);
    expect(candidate).toBeDefined();
    const words = candidate!.title.split(/\s+/).filter((w) => w.length >= 4);
    const query = `${words[0]} ${words[1]}`;
    await open(p, query);
    const results = p.locator(".fa-workplan-results");
    await expect(results).toHaveCount(1);
    const shortId = candidate!.id.replace(/^folio-assistant-/, "");
    await expect(results.locator(".fa-workplan-bean-row")).toContainText([shortId]);
  });

  test("the searched page has no WCAG A/AA violations", async ({ page: p }) => {
    const { term } = probe();
    await open(p, term);
    const { violations } = await new AxeBuilder({ page: p })
      .include(".fa-workplan")
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(
      violations.map((v) => `${v.id} [${v.impact}] ×${v.nodes.length} — ${v.help}: ` +
        v.nodes.map((n) => `${n.target.join(" ")} (${n.failureSummary ?? ""})`).join("; ")),
    ).toEqual([]);
  });
});

test.describe("/beans/ & /beans/<id>/ — 4-row collapse, stuck badge filters, and per-bean page styling", () => {
  const STALE_DATE = "2026-01-01T00:00:00Z";
  const FRESH_DATE = new Date().toISOString();
  const FIXTURE_INDEX = JSON.stringify({
    $schema: "folio-bean-index/v1",
    repoWeb: "https://example.test/repo",
    fileWeb: "https://example.test/repo",
    fileRef: "cat/cat-harness/beans",
    items: [
      ...[1, 2, 3, 4, 5, 6].map((k) => ({
        id: `x-m00${k}`,
        title: `Goal ${k}: Milestone ${k}`,
        status: "todo",
        type: "milestone",
        priority: "high",
        parent: "",
        blocking: [],
        blockedBy: [],
        createdAt: FRESH_DATE,
        updatedAt: FRESH_DATE,
        file: `beans/defs/x-m00${k}.md`,
        page: `x-m00${k}/`,
      })),
      ...[1, 2, 3, 4, 5].map((k) => ({
        id: `x-s00${k}`,
        title: `No-expiry blocked story ${k}`,
        status: "todo",
        type: "task",
        priority: "normal",
        parent: "x-m001",
        blocking: [],
        blockedBy: ["x-m002"],
        createdAt: FRESH_DATE,
        updatedAt: FRESH_DATE,
        file: `beans/defs/x-s00${k}.md`,
        page: `x-s00${k}/`,
      })),
      {
        id: "x-c001",
        title: "Completed blocker",
        status: "completed",
        type: "task",
        priority: "normal",
        parent: "x-m001",
        blocking: ["x-u001"],
        blockedBy: [],
        createdAt: FRESH_DATE,
        updatedAt: FRESH_DATE,
        file: "beans/defs/x-c001.md",
        page: "x-c001/",
      },
      {
        id: "x-u001",
        title: "Unlifted blocked story",
        status: "todo",
        type: "task",
        priority: "high",
        parent: "x-m001",
        blocking: [],
        blockedBy: ["x-c001"],
        createdAt: FRESH_DATE,
        updatedAt: FRESH_DATE,
        file: "beans/defs/x-u001.md",
        page: "x-u001/",
      },
      {
        id: "x-old1",
        title: "Stale claimed story",
        status: "in-progress",
        type: "task",
        priority: "normal",
        parent: "x-m001",
        blocking: [],
        blockedBy: [],
        createdAt: STALE_DATE,
        updatedAt: STALE_DATE,
        file: "beans/defs/x-old1.md",
        page: "x-old1/",
      },
    ],
    findings: [
      { kind: "blocker-closed", bean: "x-u001", detail: "still blocked by completed x-c001" },
      ...[1, 2, 3, 4, 5].map((k) => ({
        kind: "blocked-without-expiry",
        bean: `x-s00${k}`,
        detail: "blocked by x-m002 without an expiry date",
      })),
    ],
    plan: {
      coveredOpen: 7,
      openTotal: 7,
      orphanOpen: 0,
      duplicateIds: 0,
      milestones: [1, 2, 3, 4, 5, 6].map((k) => ({
        id: `x-m00${k}`,
        title: `Goal ${k}: Milestone ${k}`,
        file: `beans/defs/x-m00${k}.md`,
        page: `x-m00${k}/`,
        share: 0.25,
        closed: 1,
        open: 3,
        inProgress: 1,
        todo: 2,
        epics: 1,
        unclassified: 0,
      })),
    },
  });

  async function openFixture(p: Page): Promise<void> {
    await p.route("http://site.test/**", (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === "/beans/") return route.fulfill({ contentType: "text/html", body: shell() });
      if (url.pathname === "/assets/beans/index.json") {
        return route.fulfill({ contentType: "application/json", body: FIXTURE_INDEX });
      }
      return route.fulfill({ status: 404, body: "not found" });
    });
    await p.goto("http://site.test/beans/");
    await expect(p.locator("[data-fa-findings]")).toBeVisible();
  }

  test("caps 'What is stuck' and other long blocks at 4 visible items with Show all / Show less, and filters stuck items by badge", async ({ page: p }) => {
    await openFixture(p);

    // 1. Milestones block: 6 milestones -> 4 visible by default + "Show all 6 (+2 more)"
    const msVisible = p.locator("#fa-workplan-milestones-list > li:visible");
    await expect(msVisible).toHaveCount(4);
    const msBtn = p.locator('[data-expand="milestones"]');
    await expect(msBtn).toHaveText("Show all 6 (+2 more)");
    await expect(msBtn).toHaveAttribute("aria-expanded", "false");
    await msBtn.click();
    await expect(msVisible).toHaveCount(6);
    await expect(msBtn).toHaveText("Show less");
    await expect(msBtn).toHaveAttribute("aria-expanded", "true");

    // 2. Tree root + expanded branch: 6 roots -> 4 visible; Goal 1 has 7 open children -> 4 visible
    await expect(p.locator("#fa-workplan-tree-root > .fa-workplan-tree-item:visible")).toHaveCount(4);
    await expect(p.locator('[data-expand="tree-root"]')).toHaveText("Show all 6 (+2 more)");
    await expect(p.locator('#fa-workplan-tree-x-m001 > .fa-workplan-tree-item:visible')).toHaveCount(4);
    await expect(p.locator('[data-expand="tree:x-m001"]')).toHaveText("Show all 7 (+3 more)");

    // 3. "What is stuck": 7 total findings (1 Block never lifted, 5 No expiry, 1 Untouched) -> 4 visible
    const stuckVisible = p.locator("#fa-workplan-findings-list > .fa-workplan-finding:visible");
    await expect(stuckVisible).toHaveCount(4);
    const stuckBtn = p.locator('[data-expand="findings"]');
    await expect(stuckBtn).toHaveText("Show all 7 (+3 more)");
    await stuckBtn.click();
    await expect(stuckVisible).toHaveCount(7);
    await expect(stuckBtn).toHaveText("Show less");
    await stuckBtn.click();
    await expect(stuckVisible).toHaveCount(4);

    // 4. Badge filter chips in "What is stuck"
    const allChip = p.locator('[data-finding-filter=""]');
    const unliftedChip = p.locator('[data-finding-filter="blocker-closed"]');
    const noExpiryChip = p.locator('[data-finding-filter="blocked-without-expiry"]');
    const staleChip = p.locator('[data-finding-filter="stale-in-progress"]');
    await expect(allChip).toContainText("All (7)");
    await expect(unliftedChip).toContainText("Block never lifted (1)");
    await expect(noExpiryChip).toContainText("No expiry (5)");
    await expect(staleChip).toContainText("Untouched (1)");

    // Filter to "Block never lifted" (1 item -> no Show more button)
    await unliftedChip.click();
    await expect(unliftedChip).toHaveAttribute("aria-pressed", "true");
    await expect(stuckVisible).toHaveCount(1);
    await expect(p.locator('[data-expand="findings"]')).toHaveCount(0);

    // Filter to "No expiry" (5 items -> 4 visible + "Show all 5 (+1 more)")
    await noExpiryChip.click();
    await expect(noExpiryChip).toHaveAttribute("aria-pressed", "true");
    await expect(stuckVisible).toHaveCount(4);
    await expect(p.locator('[data-expand="findings"]')).toHaveText("Show all 5 (+1 more)");

    // Clicking active badge chip again resets back to All (7)
    await noExpiryChip.click();
    await expect(allChip).toHaveAttribute("aria-pressed", "true");
    await expect(p.locator('[data-expand="findings"]')).toHaveText("Show all 7 (+3 more)");

    // Axe WCAG 2.2 AA check in both dark and light schemes with badge chips & Show more buttons active
    for (const scheme of ["dark", "light"] as const) {
      await p.evaluate((s) => document.documentElement.setAttribute("data-fa-scheme", s), scheme);
      const { violations } = await new AxeBuilder({ page: p })
        .include(".fa-workplan")
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(
        violations.map((v) => `${scheme}:${v.id}: ${v.nodes.map((n) => `${n.target.join(" ")} (${n.failureSummary ?? ""})`).join("; ")}`),
      ).toEqual([]);
    }
  });

  test("restyled /beans/<id>/ page passes WCAG 2.2 AA in both dark and light schemes and collapses >4 children via native disclosure", async ({ page: p }) => {
    const meta: Record<string, { title: string; status: string; type: string; priority: string }> = {
      "x-root": { title: "Goal 1: Module Boundary", status: "in-progress", type: "milestone", priority: "high" },
      ...[1, 2, 3, 4, 5, 6].reduce((acc, k) => ({
        ...acc,
        [`x-c${k}`]: {
          title: `Batch ${k} boundary slice`,
          status: k <= 3 ? "completed" : k === 4 ? "in-progress" : "todo",
          type: "task",
          priority: "high",
        },
      }), {}),
    };
    const sample: BeanPageInput = {
      id: "x-ep01",
      title: "Isolate every boundary module under src/boundary/",
      status: "in-progress",
      type: "epic",
      priority: "high",
      parent: "x-root",
      blocking: ["x-c5"],
      blockedBy: [],
      createdAt: "2026-11-27T10:00:00Z",
      updatedAt: "2026-12-01T20:43:00Z",
      body: [
        "## Scope\n\nEvery module lives under `src/boundary/`.\n\n| Batch | Drops |\n|---|---:|\n| B1 | 23 |",
        "Progress update (1): landed batch 1.",
        "Progress update (2): landed batch 2.",
        "Progress update (3): landed batch 3.",
        "Progress update (4): landed batch 4.",
        "Progress update (5): landed batch 5.",
      ].join("\n\n"),
      source: "https://example.test/blob/b/beans/defs/x-ep01.md",
      edit: "https://example.test/edit/b/beans/defs/x-ep01.md",
    };
    const beanHtml = beanPage(sample, {
      boardTitle: "Work plan",
      harness: HARNESS_ROOT,
      title: (id) => meta[id]?.title,
      lookup: (id) => meta[id],
      children: ["x-c1", "x-c2", "x-c3", "x-c4", "x-c5", "x-c6"],
    });
    await p.route("http://site.test/beans/x-ep01/", (route) =>
      route.fulfill({ contentType: "text/html", body: beanHtml }),
    );
    await p.goto("http://site.test/beans/x-ep01/");
    await expect(p.locator("h1")).toContainText("Isolate every boundary module");
    const childSection = p.locator('section[aria-label="Child work items"]');
    await expect(childSection.locator(".bb-rel-row:visible")).toHaveCount(4);
    await childSection.locator("summary.bb-more-btn").click();
    await expect(childSection.locator(".bb-rel-row:visible")).toHaveCount(6);

    for (const scheme of ["dark", "light"] as const) {
      await p.evaluate((s) => document.documentElement.setAttribute("data-fa-scheme", s), scheme);
      const { violations } = await new AxeBuilder({ page: p })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(
        violations.map((v) => `${scheme}:${v.id} [${v.impact}] — ${v.nodes.map((n) => n.failureSummary ?? "").join("; ")}`),
      ).toEqual([]);
    }
  });
});
