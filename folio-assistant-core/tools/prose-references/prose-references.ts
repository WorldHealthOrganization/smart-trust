import { toolFactory } from "@litlfred/cat-harness-tools/schemas/tools/tool-folders.js";
import { defineTool } from "@litlfred/cat-harness-tools/schemas/tools/tool.js";

export default toolFactory((t) =>
  defineTool({
    id: "prose-references",
    title: "Prose references",
    description:
      "List where a paper's prose names another chapter, section or annex without a link, and where a block uses a term before the block that introduces it. It edits nothing and never proposes a uses[] edge.",
    install: { none: true },
    invoke: { shell: "bun run folio-assistant-core/scripts/prose-references.ts" },
    io: {
      inputs: [
        { name: "paper", schema: t("RepoPath"), required: true, arg: { flag: "--paper" }, description: "The paper's directory, which holds its manifest under the same name." },
        { name: "json", schema: t("Flag"), required: false, arg: { flag: "--json" }, description: "Print the findings as JSON." },
      ],
      outputs: [
        { name: "findings", schema: t("Text"), description: "Each finding with its file and line; for a term, also the block that introduces it. `--audit unlinked` or `--audit forward` runs one check alone; `--lookup` and `--preview` name the chapters that introduce nothing or may look ahead." },
      ],
    },
    satisfies: ["content-block-conventions"],
    requires: { runtime: ["bun"], network: false },
    selection: {
      when: "Chapters were moved or renumbered, or a paper is read for whether each idea is introduced before it is used.",
      limits: "Only definition titles and defines[] slugs of two to five words are looked for, in those words, so a paraphrase or a one-word term is not seen.",
      cost: "A few seconds for a paper of six thousand blocks; no network and no model.",
    },
  }),
);
