import { toolFactory } from "@litlfred/cat-harness-tools/schemas/tools/tool-folders.js";
import { defineTool } from "@litlfred/cat-harness-tools/schemas/tools/tool.js";

export default toolFactory((t) =>
  defineTool({
    id: "library-uncited",
    title: "Uncited library documents",
    description:
      "List the held documents that no block cites, in prose, in a manifest or in a Lean file, with those that share the most of the folio's own vocabulary first.",
    install: { none: true },
    invoke: { shell: "bun run folio-assistant-core/scripts/library-uncited.ts" },
    io: {
      inputs: [
        { name: "library", schema: t("RepoPath"), required: false, arg: { flag: "--library" }, description: "The library directory (default: library)." },
        { name: "content", schema: t("RepoPath"), required: false, arg: { flag: "--content" }, description: "The directory of the folio's blocks (default: folio)." },
        { name: "references", schema: t("RepoPath"), required: false, arg: { flag: "--references" }, description: "The folio's reference files (default: folio/references)." },
        { name: "json", schema: t("Flag"), required: false, arg: { flag: "--json" }, description: "Print every uncited document as JSON." },
      ],
      outputs: [
        { name: "queue", schema: t("Text"), description: "The best 40 (`--top` changes that): score, id, title, number of extracted statements and the shared words that weigh the most." },
      ],
    },
    satisfies: ["paper-relevance-triage"],
    requires: { runtime: ["bun"], network: false },
    selection: {
      when: "Choosing which held paper to read next, or counting the works a library holds and nothing uses.",
      limits: "The score is shared vocabulary, a place to start reading and not a judgement. An entry held only by its result index is not ranked.",
      cost: "A second for a thousand documents; no network and no model.",
    },
  }),
);
