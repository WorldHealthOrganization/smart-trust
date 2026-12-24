import { toolFactory } from "@litlfred/cat-harness-tools/schemas/tools/tool-folders.js";
import { defineTool } from "@litlfred/cat-harness-tools/schemas/tools/tool.js";

export default toolFactory((t) =>
  defineTool({
    id: "library-question-scan",
    title: "Library question scan",
    description:
      "Rank every document the library holds, and every reference with no held copy, against a new question, by the words of their titles, briefs, narratives, candidate statements and notes. Each hit says whether the work is held in full, held by its result index only, or only cited.",
    install: { none: true },
    invoke: { shell: "bun run folio-assistant-core/scripts/library-question-scan.ts" },
    io: {
      inputs: [
        { name: "questions", schema: t("RepoPath"), required: true, arg: { flag: "--questions" }, description: "A file with one question a line, `label: words` allowed. In a shell, one question can be given in words instead." },
        { name: "library", schema: t("RepoPath"), required: false, arg: { flag: "--library" }, description: "The library directory (default: library)." },
        { name: "references", schema: t("RepoPath"), required: false, arg: { flag: "--references" }, description: "The folio's reference files (default: folio/references)." },
        { name: "json", schema: t("Flag"), required: false, arg: { flag: "--json" }, description: "Print the hits as JSON." },
      ],
      outputs: [
        { name: "hits", schema: t("Text"), description: "For each question, the best 12 documents (`--top` changes that): score, id, kind, title and the question's words found." },
      ],
    },
    satisfies: ["deep-document-research"],
    requires: { runtime: ["bun"], network: false },
    selection: {
      when: "A new question comes up and the folio already holds a library: before a search outside it, and for the plan and search steps of deep document research.",
      limits: "The score is closeness of topic by shared words, not relevance: open the top hits. It does not read the body of a document, so a point made only there is not found.",
      cost: "About a second for a thousand documents; no network and no model.",
    },
  }),
);
