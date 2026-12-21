/**
 * Structured submission: ONE way a reader, a reviewer or an agent hands a
 * structured record to a folio's process — feedback on a block, a reference
 * review, a translation review — whatever carries it.
 *
 * Owner, 2026-12-10: *"make sure we're using a common infrastructure for
 * handling templates for GitHub issue submission. It should be a process with
 * a skill and IO contract, and then GitHub issue is just the tool for
 * submission."*
 *
 * ## The three parts, kept apart
 *
 * | part | here | what it is |
 * |---|---|---|
 * | the **contract** | {@link SubmissionKind} | what one kind of record IS: its tag, its Zod schema (the IO contract, also published as JSON Schema), its title, the summary a person reads, and the form a person fills |
 * | the **record in transit** | {@link submissionBody} / {@link parseSubmission} | a readable summary, then the record as a fenced JSON block whose info string names the kind (`json <kind>`); only the block is authoritative |
 * | the **transport** | `scripts/github-issue-transport.ts` | GitHub issues: a prefilled new-issue URL for a browser (copy-then-open past the URL limit), `gh issue create` for an agent, and an issue form under `.github/ISSUE_TEMPLATE/` for someone who starts on GitHub |
 *
 * The process (`processes/content/structured-submission.bpmn`) and its skill
 * (`structured-submission`) say who does what with a record; the transport
 * is one Tool among the ones that could carry it.
 *
 * ## An issue form is generated from the kind, and parsed back into it
 *
 * {@link issueFormYaml} writes the kind's GitHub issue form, so a person who
 * opens an issue on GitHub rather than from a page fills the same fields.
 * GitHub renders a submitted form as `### <label>` sections and no fenced
 * record, so {@link parseSubmission} reads those sections back through the
 * form's field `path`s and validates the result with the same schema: two
 * ways in, one record.
 *
 * ## The kinds that predate it
 *
 * The block feedback form (`templates/issue-forms/block-feedback.yml`) is the
 * `block-feedback` kind's generated form, held equal by a test. Translation
 * review is the harness's (cat-harness-tools
 * `scripts/lib/translation-adjudication.ts`), which may not import this
 * layer; it already writes the same shape (summary, then a
 * `json translation-adjudication` fence), and `translation-adjudication` is
 * registered here by its fence so one parser reads every kind. A test holds
 * the harness's issue body readable by {@link parseSubmission}. The contract
 * moving down into the harness, so the harness's kinds can use it too, is
 * the next step; nothing here would change shape.
 *
 * @module folio-assistant-core/schemas/structured-submission
 * @graphNode schema
 */
import { z } from "zod";

export const STRUCTURED_SUBMISSION_TAG = "folio-structured-submission/v1" as const;

/** One field of a kind's form. `path` is where its value goes in the record (dots for nesting). */
export interface FormField {
  id: string;
  label: string;
  type: "input" | "textarea" | "dropdown" | "checkboxes" | "markdown";
  /** Where the field's value goes in the record. Absent: the field is for the person only (a heading, a note). */
  path?: string;
  description?: string;
  /** `dropdown` and `checkboxes`: the choices, as the record spells them. */
  options?: readonly string[];
  required?: boolean;
  /** `input` holding a number. */
  number?: boolean;
  /** The value is a list: one item per line (or per `;` on an input). */
  list?: boolean;
  /** `checkboxes`: each ticked option becomes `{ [checkboxKey]: option }` in an array at `path`. */
  checkboxKey?: string;
  /** `markdown`: the text shown. */
  value?: string;
  placeholder?: string;
  /** `textarea`: GitHub's syntax highlighting for the field. */
  render?: string;
  /** `textarea`: code or output, drawn monospace by the block panel (any language). */
  mono?: boolean;
}

/** What one kind of record is, and how it travels. */
export interface SubmissionKind<T = unknown> {
  /** The kind's name: the fence's info string is `json <name>`, the form's file `<name>.yml`. */
  name: string;
  /** The record's `$schema` tag, when the record carries one. */
  tag?: string;
  /** What a person filing it sees as the form's name, and its one-line description. */
  title: string;
  description: string;
  /** The issue label the transport adds, which the process's watcher listens for. */
  label: string;
  /** The issue title's prefix, and the title a form opens with. */
  titlePrefix: string;
  /** The IO contract. */
  schema: z.ZodType<T>;
  /** The issue's title for one record. */
  recordTitle(r: T): string;
  /** The lines a person reads above the record. */
  summary(r: T, ctx?: { url?: string }): string[];
  /** The form a person fills on GitHub. Absent: the kind is filed from pages and tools only. */
  form?: readonly FormField[];
  /** Fields a parsed form record gets that the form does not ask for (its `$schema`). */
  formDefaults?: Record<string, unknown>;
  /**
   * The kind as a button in a block's panel (✎ Improve), for a kind a reader
   * files about one block from its form. The panel shows one button per
   * such kind whose form the folio has installed (owner, 2026-12-11: "use
   * templates … a nicer interface to collect feedback … each feedback type
   * skill w/ contract, tool github issue"). Absent: no button.
   */
  panel?: {
    /** The button's heading, with its icon. */
    heading: string;
    /** One line under it on what the button does. */
    explain: string;
    /** The word the issue's title starts with (the title is `<word> [content]: section — block`). */
    word: string;
    /** The panel's order: lower first. */
    order: number;
  };
}

/** The fence a kind's record travels in. */
export const fenceOf = (kind: Pick<SubmissionKind, "name">): string => "```json " + kind.name;

/**
 * A record as an issue body: the summary, then the record. The record is
 * validated first, so nothing unreadable is ever sent.
 */
export function submissionBody<T>(kind: SubmissionKind<T>, record: T, ctx: { url?: string } = {}): string {
  const r = kind.schema.parse(record);
  return renderSubmission(kind.name, kind.summary(r, ctx), r);
}

/**
 * The body itself, from a kind's name, its summary lines and the record.
 * Pages run this same function (its source is embedded), so it names only
 * its arguments.
 */
export function renderSubmission(name: string, summary: readonly string[], record: unknown): string {
  const lines = summary.filter((l, i, a) => l !== "" || (i > 0 && a[i - 1] !== ""));
  return lines
    .concat([
      "",
      "<!-- What the " + name + " process records is the block below; the text above is for people. -->",
      "```json " + name,
      JSON.stringify(record, null, 1),
      "```",
    ])
    .join("\n");
}

/** Who filed a submission and when, as the transport reports it (never read from the record). */
export interface IssueFacts {
  number: number;
  login: string;
  /** GitHub's `author_association`: OWNER, MEMBER, COLLABORATOR, CONTRIBUTOR, NONE … */
  association: string;
  at: string;
}

export type Parsed<T> = { ok: true; record: T; from: "record" | "form" } | { ok: false; error: string };

/** Sets `value` at a dotted path, creating objects on the way. */
function setPath(target: Record<string, unknown>, path: string, value: unknown): void {
  const parts = path.split(".");
  let o = target;
  for (const p of parts.slice(0, -1)) o = (o[p] ??= {}) as Record<string, unknown>;
  o[parts[parts.length - 1]!] = value;
}

/** A submitted GitHub form: `### <label>` sections, `_No response_` when empty, `- [x] option` for a ticked box. */
export function formSections(body: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const part of body.replace(/\r\n/g, "\n").split(/^###\s+/m).slice(1)) {
    const nl = part.indexOf("\n");
    const label = (nl < 0 ? part : part.slice(0, nl)).trim().toLowerCase();
    const value = (nl < 0 ? "" : part.slice(nl + 1)).trim();
    out.set(label, value === "_No response_" ? "" : value);
  }
  return out;
}

/** The record a submitted form carries, before validation. */
export function recordFromForm(kind: SubmissionKind, body: string): Record<string, unknown> | undefined {
  if (!kind.form) return undefined;
  const sec = formSections(body);
  if (!sec.size) return undefined;
  const rec: Record<string, unknown> = { ...(kind.formDefaults ?? {}) };
  for (const f of kind.form) {
    if (!f.path) continue;
    const raw = sec.get(f.label.trim().toLowerCase());
    if (raw === undefined || raw === "") continue;
    if (f.type === "checkboxes") {
      const ticked = f.options?.filter((o) => new RegExp(`^- \\[[xX]\\] ${o.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*$`, "m").test(raw)) ?? [];
      if (ticked.length) setPath(rec, f.path, ticked.map((o) => (f.checkboxKey ? { [f.checkboxKey]: o } : o)));
      continue;
    }
    const v = f.type === "textarea" ? raw.replace(/^```\w*\n([\s\S]*?)\n```$/, "$1") : raw.replace(/^`(.*)`$/, "$1");
    if (f.type === "dropdown" && f.options && !f.options.includes(v)) continue;
    if (f.list) {
      const items = v.split(f.type === "textarea" ? /\n/ : /\n|;/).map((x) => x.replace(/^[-*]\s+/, "").trim()).filter(Boolean);
      if (items.length) setPath(rec, f.path, items);
      continue;
    }
    setPath(rec, f.path, f.number ? Number(v) : v);
  }
  return rec;
}

/**
 * The record an issue body carries: its one fenced record if it has one,
 * else the kind's submitted form, validated by the kind's schema either way.
 */
export function parseSubmission<T>(kind: SubmissionKind<T>, body: string | null | undefined): Parsed<T> {
  const text = String(body ?? "").replace(/\r\n/g, "\n");
  const open = new RegExp(`^${fenceOf(kind).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[ \\t]*$`, "gm");
  const starts = [...text.matchAll(open)];
  let raw: unknown;
  let from: "record" | "form" = "record";
  if (starts.length > 1) return { ok: false, error: `the issue has more than one ${kind.name} record` };
  if (starts.length === 1) {
    const at = starts[0]!.index! + starts[0]![0].length;
    const end = text.indexOf("\n```", at);
    if (end < 0) return { ok: false, error: `the ${kind.name} record is not closed` };
    try {
      raw = JSON.parse(text.slice(at, end));
    } catch (e) {
      return { ok: false, error: `the ${kind.name} record is not JSON: ${(e as Error).message}` };
    }
  } else {
    raw = recordFromForm(kind as SubmissionKind, text);
    from = "form";
    if (raw === undefined) return { ok: false, error: `the issue has no \`${fenceOf(kind)}\` record${kind.form ? " and is not the kind's form" : ""}` };
  }
  const r = kind.schema.safeParse(raw);
  if (!r.success) return { ok: false, error: r.error.issues.map((i) => `${i.path.join(".") || "record"}: ${i.message}`).join("; ") };
  return { ok: true, record: r.data, from };
}

// ── The issue form, generated ───────────────────────────────────────────────

/** A YAML double-quoted scalar. */
const yq = (s: string): string => JSON.stringify(s);
/** A YAML block scalar, indented. */
const yblock = (s: string, indent: string): string => `|\n${s.split("\n").map((l) => (l ? indent + l : "")).join("\n")}`;

/**
 * The kind's GitHub issue form (`.github/ISSUE_TEMPLATE/<name>.yml`).
 * GENERATED: change the kind, not the file.
 */
export function issueFormYaml(kind: SubmissionKind): string {
  if (!kind.form) throw new Error(`the ${kind.name} kind has no form`);
  const out = [
    `# GENERATED from the \`${kind.name}\` submission kind (folio-assistant-core`,
    `# schemas/structured-submission.ts registry). Do not edit: change the kind`,
    `# and run \`bun run folio-assistant-core/scripts/issue-forms.ts --write\`.`,
    `# A submitted form is read back into the same record (parseSubmission).`,
    `name: ${yq(kind.title)}`,
    `description: ${yq(kind.description)}`,
    `title: ${yq(kind.titlePrefix + " ")}`,
    `labels: [${yq(kind.label)}]`,
    "body:",
  ];
  for (const f of kind.form) {
    out.push(`  - type: ${f.type}`);
    if (f.type !== "markdown") out.push(`    id: ${f.id}`);
    out.push("    attributes:");
    if (f.type === "markdown") {
      out.push(`      value: ${yblock(f.value ?? f.label, "        ")}`);
      continue;
    }
    out.push(`      label: ${yq(f.label)}`);
    if (f.description) out.push(`      description: ${yq(f.description)}`);
    if (f.placeholder) out.push(`      placeholder: ${yq(f.placeholder)}`);
    if (f.render) out.push(`      render: ${f.render}`);
    if (f.type === "dropdown") out.push("      options:", ...f.options!.map((o) => `        - ${yq(o)}`));
    if (f.type === "checkboxes") out.push("      options:", ...f.options!.map((o) => `        - label: ${yq(o)}`));
    if (f.required) out.push("    validations:", "      required: true");
  }
  return `${out.join("\n")}\n`;
}

/** The kind's IO contract as JSON Schema, for a skill's `input` and for agents outside this codebase. */
export function submissionJsonSchema(kind: SubmissionKind): Record<string, unknown> {
  const s = z.toJSONSchema(kind.schema, { io: "input", unrepresentable: "any" }) as Record<string, unknown>;
  return { ...s, title: kind.title, description: kind.description };
}
