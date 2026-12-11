import { toolFactory } from "@litlfred/cat-harness-tools/schemas/tools/tool-folders.js";
import { defineTool } from "@litlfred/cat-harness-tools/schemas/tools/tool.js";

export default toolFactory((t) =>
  defineTool({
    id: "bib-review",
    title: "Record a reference review",
    description:
      "Records a `bib-review` submission (a verdict, feedback, a provenance snapshot, or a missing reference on one block's reference) in the document's `bib-review.json`, adjudicated or proposed by the filer's `author_association`, and, for an adjudicated new work, writes its `folio-reference/v1` node from its Dublin Core and free text. `summary` prints a document's review state per block as the page shows it; `check` validates every log. The `layer-bib-review` workflow calls `apply`. Governed by the `bib-review` skill; process `reference-adjudication.bpmn`.",
    install: { none: true },
    invoke: { shell: "bun run folio-assistant-core/scripts/bib-review.ts" },
    io: {
      inputs: [
        { name: "command", schema: t("Slug"), required: true, arg: { positional: 0 }, description: "`apply`, `summary` or `check`." },
        { name: "root", schema: t("RepoPath"), required: false, arg: { flag: "--root" }, description: "The folio's root. Default: the working directory." },
        { name: "event", schema: t("RepoPath"), required: false, arg: { flag: "--event" }, description: "`apply`: the workflow's `issues` event file." },
        { name: "summary", schema: t("RepoPath"), required: false, arg: { flag: "--summary" }, description: "`apply`: where to write the summary posted on the issue." },
        { name: "doc", schema: t("DocId"), required: false, arg: { flag: "--doc" }, description: "`summary`: the document's slug." },
      ],
      outputs: [
        { name: "log", schema: t("RepoPath"), description: "`apply`: `folio/<doc>/bib-review.json` and any new reference node; exits 0 when it wrote, 3 with nothing to record (the reason in the summary), 2 on a fault." },
      ],
    },
    satisfies: ["bib-review"],
    requires: { runtime: ["bun"], network: false },
    selection: {
      when: "A reference review was filed on a folio's document and must be recorded, or an agent needs a document's reference review state.",
      limits: "Never judges: it records what the filer said, with the standing GitHub gives them. It never overwrites an existing reference node, and does not edit the block's citation (that is a content change).",
      cost: "Milliseconds; local files only.",
    },
  }),
);
