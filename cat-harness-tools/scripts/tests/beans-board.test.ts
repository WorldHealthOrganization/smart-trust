/**
 * `beans-board.ts` draws the platform's own bean board for any checkout. Two
 * properties are checked: the projection is the shared one (same schema tag,
 * the edges resolved both ways), and the page mounts the shared renderer
 * against a RELATIVE data path, with nothing in an inlined script able to
 * close its element early.
 */
import { describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { BeanNode } from "../beans.ts";
import { beanNode, beanPage, boardPage, type BeanPageInput } from "../beans-board.ts";
import { BEAN_INDEX_SCHEMA, beanIndexOf } from "../lib/bean-index.ts";
import { HARNESS_ROOT } from "../lib/roots.ts";

function bean(id: string, over: Partial<BeanNode> = {}): BeanNode {
  return {
    id,
    file: `beans/defs/${id}--x.md`,
    title: `bean ${id}`,
    status: "todo",
    type: "task",
    priority: "normal",
    parent: "",
    blocking: [],
    createdAt: "2026-11-01T00:00:00Z",
    updatedAt: "2026-11-02T00:00:00Z",
    body: "body",
    ...over,
  };
}

describe("beanIndexOf", () => {
  test("carries the shared schema tag and resolves a block from either end", () => {
    const root = mkdtempSync(join(tmpdir(), "beans-board-"));
    const { document, edges } = beanIndexOf(
      [bean("a", { blocking: ["b"] }), bean("b"), bean("c", { declaredBlockedBy: ["a"] })],
      { repoRoot: root, repoWeb: "https://github.com/example/folio" },
    );
    expect(document.$schema).toBe(BEAN_INDEX_SCHEMA);
    expect(document.repoWeb).toBe("https://github.com/example/folio");
    const items = document.items as { id: string; blocking: string[]; blockedBy: string[] }[];
    expect(items.find((i) => i.id === "a")?.blocking.sort()).toEqual(["b", "c"]);
    expect(items.find((i) => i.id === "c")?.blockedBy).toEqual(["a"]);
    expect(edges.length).toBe(2);
  });
});

describe("boardPage", () => {
  const html = boardPage({ title: "Plans <and> work", repoWeb: "https://github.com/example/folio", harness: HARNESS_ROOT });

  test("mounts work-plan.js on beans only, reading the data relative to the page", () => {
    expect(html).toContain('<meta name="fa-beans-src" content="index.json">');
    expect(html).toContain('data-fa-workplan data-fa-workplan-only="beans"');
    expect(html).toContain("<title>Plans &lt;and&gt; work</title>");
  });

  test("no inlined script or stylesheet can close its element early", () => {
    // Two inlined scripts, two inlined stylesheets, and not one closing tag
    // more: an unescaped `</script` inside an inlined file would add one.
    expect(html.match(/<\/script/gi)?.length).toBe(2);
    expect(html.match(/<\/style/gi)?.length).toBe(2);
  });
});

describe("each bean has its own IRI (owner, 2026-11-29)", () => {
  const b: BeanPageInput = {
    id: "x-ab12", title: "A <bean>", status: "todo", type: "task", priority: "high", parent: "x-root",
    blocking: [], blockedBy: ["x-gone"], body: "Some **text**.\n\n<script>alert(1)</script>",
    source: "https://example.test/blob/b/x.md",
  };
  const title = (id: string) => (id === "x-root" ? "Root" : undefined);

  test("the JSON-LD node names the page's own path, and its neighbours as sibling paths", () => {
    const n = beanNode(b, title);
    expect(n["@id"]).toBe("./");
    expect(n["dcterms:identifier"]).toBe("x-ab12");
    expect((n["dcterms:isPartOf"] as { "@id": string })["@id"]).toBe("../x-root/");
  });

  test("the page renders the bean with no script, escapes its title and drops raw HTML from the body", () => {
    const html = beanPage(b, { boardTitle: "Work plan", harness: HARNESS_ROOT, title, children: [] });
    expect(html).toContain("<h1>A &lt;bean&gt;</h1>");
    expect(html).toContain("<strong>text</strong>");
    expect(html.split(`<section class="bb-body">`)[1]).not.toContain("alert");
    expect(html).not.toMatch(/<script>alert\(1\)<\/script>/);
    expect(html).toContain('<a href="../x-root/">Root</a>');
    expect(html).toContain("x-gone</code> (not in this store)");
    expect(html).toContain('<script type="application/ld+json">');
  });

  test("styles per-bean pages with workplan panels, status/type/priority pills, child progress, 4-row collapse, and collapsible progress logs", () => {
    const childMeta: Record<string, { title: string; status: string; type: string; priority: string }> = {
      "x-root": { title: "Root milestone", status: "in-progress", type: "milestone", priority: "high" },
      "x-c1": { title: "Child 1", status: "completed", type: "task", priority: "normal" },
      "x-c2": { title: "Child 2", status: "completed", type: "task", priority: "normal" },
      "x-c3": { title: "Child 3", status: "in-progress", type: "feature", priority: "high" },
      "x-c4": { title: "Child 4", status: "todo", type: "task", priority: "normal" },
      "x-c5": { title: "Child 5", status: "todo", type: "bug", priority: "high" },
      "x-c6": { title: "Child 6", status: "draft", type: "task", priority: "low" },
    };
    const epic: BeanPageInput = {
      id: "x-ep01",
      title: "Isolate module boundary",
      status: "in-progress",
      type: "epic",
      priority: "high",
      parent: "x-root",
      blocking: [],
      blockedBy: [],
      createdAt: "2026-11-27T12:00:00Z",
      updatedAt: "2026-12-01T20:43:00Z",
      body: [
        "Core specification with `src/boundary/`.",
        "Progress update (post-merge, 1): batch 1.",
        "Progress update (post-merge, 2): batch 2.",
        "Handover update (2026-12-01, 3): batch 3.",
        "Progress update (post-merge, 4): batch 4.",
        "Progress update (post-merge, 5): batch 5 <img src=x onerror=\"evil()\"> <script>evil()</script>.",
      ].join("\n\n"),
      source: "https://example.test/blob/b/beans/defs/x-ep01.md",
      edit: "https://example.test/edit/b/beans/defs/x-ep01.md",
    };
    const html = beanPage(epic, {
      boardTitle: "Work plan",
      harness: HARNESS_ROOT,
      title: (id) => childMeta[id]?.title,
      lookup: (id) => childMeta[id],
      children: ["x-c1", "x-c2", "x-c3", "x-c4", "x-c5", "x-c6"],
    });
    expect(html).toContain('class="fa-workplan bb-bean-view"');
    expect(html).toContain('class="bb-pill is-type is-epic">epic<');
    expect(html).toContain('class="bb-pill is-status is-in-progress">in progress<');
    expect(html).toContain('class="bb-pill is-priority is-prio-high">priority: high<');
    expect(html).toContain("2 of 6 closed · 1 in progress · 3 open");
    expect(html).toContain("33%");
    expect(html).toContain("Show all 6 (+2 more)");
    expect(html).toContain("Progress &amp; handover log (5)");
    expect(html).toContain("Show all 5 log entries (+1 more)");
    const renderedBody = html.split(`<section class="bb-body">`)[1];
    expect(renderedBody).not.toContain("<script");
    expect(renderedBody).not.toContain("onerror");
    expect(html.split("</head>")[1]).not.toContain("<script");
  });
});

describe("references in a bean body are links (owner, 2026-12-04)", () => {
  const input: BeanPageInput = {
    id: "qou-aaaa",
    title: "Epic",
    status: "in-progress",
    type: "epic",
    priority: "normal",
    parent: "",
    blocking: [],
    blockedBy: [],
    body:
      "Added child `qou-bbbb` and qou-cccc; not `hartwig-terwilliger2007`.\n\n" +
      "- **2026-12-02T06:41Z** (`merge-steward`): Landed `PR #10843` (`bef0fa0fc2de`, `QOU/Foo.lean`), see #77 and litlfred/other#5.",
  };
  const known = new Set(["qou-bbbb", "qou-cccc"]);
  const html = beanPage(input, {
    boardTitle: "Plans",
    harness: HARNESS_ROOT,
    title: (id) => (known.has(id) ? `bean ${id}` : undefined),
    children: ["qou-bbbb"],
    repoWeb: "https://github.com/example/folio",
    file: (p) => (p === "QOU/Foo.lean" ? "https://github.com/example/folio/blob/HEAD/lean/QOU/Foo.lean" : undefined),
  });

  test("bean ids in code and text link to their pages; unknown ids do not", () => {
    expect(html).toContain('<a href="../qou-bbbb/"><code>qou-bbbb</code></a>');
    expect(html).toContain('<a href="../qou-cccc/">qou-cccc</a>');
    expect(html).not.toContain('href="../hartwig-terwilliger2007/"');
  });

  test("PR, issue, commit and path references link to the forge", () => {
    expect(html).toContain('<a href="https://github.com/example/folio/pull/10843"><code>PR #10843</code></a>');
    expect(html).toContain('<a href="https://github.com/example/folio/commit/bef0fa0fc2de"><code>bef0fa0fc2de</code></a>');
    expect(html).toContain('href="https://github.com/example/folio/blob/HEAD/lean/QOU/Foo.lean"');
    expect(html).toContain('<a href="https://github.com/example/folio/issues/77">#77</a>');
    expect(html).toContain('<a href="https://github.com/litlfred/other/issues/5">litlfred/other#5</a>');
    expect(html).not.toContain('commit/merge-steward');
  });

  test("the id in a child or neighbour row is a link too", () => {
    expect(html).toMatch(/bb-rel-row.*<a href="\.\.\/qou-bbbb\/"><code>qou-bbbb<\/code><\/a><\/li>/);
  });
});
