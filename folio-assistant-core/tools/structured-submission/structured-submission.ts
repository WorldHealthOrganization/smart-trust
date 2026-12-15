import { toolFactory } from "@litlfred/cat-harness-tools/schemas/tools/tool-folders.js";
import { defineTool } from "@litlfred/cat-harness-tools/schemas/tools/tool.js";

export default toolFactory((t) =>
  defineTool({
    id: "structured-submission",
    title: "Structured submission over GitHub issues",
    description:
      "The transport of a structured submission (`schemas/structured-submission.ts`): carries one record of a registered kind (`bib-review`, `block-feedback`, `translation-adjudication`; `schemas/submission-kinds.ts`) to a repository's issues, or reads one back. With `--kind` and `--record` it prints the plan a page follows (a prefilled new-issue URL, or copy-then-open past GitHub's URL limit), or with `--create` files it with `gh issue create`, the body written to a file. With `--event` it reads a workflow's `issues` event into `{ kind, from, record, issue }`, the filer taken from `author_association`. GitHub is only the transport: the record and its kind are the contract. Governed by the `structured-submission` skill.",
    install: { none: true },
    invoke: { shell: "bun run folio-assistant-core/scripts/github-issue-transport.ts" },
    io: {
      inputs: [
        { name: "kind", schema: t("NodeId"), required: false, arg: { flag: "--kind" }, description: "The submission kind. With `--event`, restricts the read to that kind." },
        { name: "record", schema: t("RepoPath"), required: false, arg: { flag: "--record" }, description: "A JSON file holding the record. It must meet the kind's contract, or the call exits 1 with the reason." },
        { name: "repo", schema: t("RepoFullName"), required: false, arg: { flag: "--repo" }, description: "`owner/name` to file in. Default `GITHUB_REPOSITORY`." },
        { name: "url", schema: t("Url"), required: false, arg: { flag: "--url" }, description: "The page the record is about, shown to the issue's reader." },
        { name: "create", schema: t("Flag"), required: false, arg: { flag: "--create" }, description: "File it now with `gh` instead of printing the plan." },
        { name: "event", schema: t("RepoPath"), required: false, arg: { flag: "--event" }, description: "A workflow's event file: read the submission back instead of filing one. Exits 3 when it is not a readable submission." },
      ],
      outputs: [
        { name: "plan", schema: t("RepoPath"), description: "JSON on stdout: `{ mode, url, title, body }` to file, or `{ kind, from, record, issue }` read back." },
      ],
    },
    satisfies: ["structured-submission"],
    requires: { runtime: ["bun"], network: false },
    selection: {
      when: "A person or an agent has a record of a registered kind (feedback on a block, a reference review, a translation review) to hand to a folio's process, or a workflow must read one off an issue.",
      limits: "Only registered kinds. Without `--create` it writes nothing to GitHub. A form filed on GitHub is read through the kind's form field paths; a form edited by hand may not validate, and is then refused with the reason.",
      cost: "Milliseconds, and one `gh` call with `--create`.",
    },
  }),
);
