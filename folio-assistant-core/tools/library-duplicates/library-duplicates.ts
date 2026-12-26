import { toolFactory } from "@litlfred/cat-harness-tools/schemas/tools/tool-folders.js";
import { defineTool } from "@litlfred/cat-harness-tools/schemas/tools/tool.js";

export default toolFactory((t) =>
  defineTool({
    id: "library-duplicates",
    title: "Library duplicates",
    description:
      "Propose pairs of library documents that hold the same work, such as a preprint and its published version, by comparing their extracted text. It decides, marks and deletes nothing.",
    install: { none: true },
    invoke: { shell: "bun run folio-assistant-core/scripts/library-duplicates.ts" },
    io: {
      inputs: [
        { name: "library", schema: t("RepoPath"), required: false, arg: { flag: "--library" }, description: "The library directory (default: library)." },
        { name: "json", schema: t("Flag"), required: false, arg: { flag: "--json" }, description: "Print the pairs as JSON." },
      ],
      outputs: [
        { name: "pairs", schema: t("Text"), description: "Each pair with its share of common text, or the length of its common opening. The least share is 0.15 (`--threshold` changes that)." },
      ],
    },
    satisfies: ["document-intake"],
    requires: { runtime: ["bun"], network: false },
    selection: {
      when: "Documents were added to a library, or a work seems to be held twice.",
      limits: "Papers by one author that repeat a setup can share as much text as two copies of one work, so every pair needs a reader. A scan with no section text is not compared.",
      cost: "A few seconds for a thousand documents; no network and no model.",
    },
  }),
);
