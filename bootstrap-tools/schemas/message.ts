/**
 * The markdown message: the root I/O contract of any skill a person or an
 * agent talks with.
 *
 * @module schemas/message
 * @graphNode schema
 *
 * Owner, 2026-12-04: *"for default, basic agent/human IO discussion contract
 * should be almost schema free (e.g. markdown)... everything enriches"*, and
 * *"keep minimum there"* in bootstrap. It is the one skill contract bootstrap
 * publishes, because a bootstrap skill can name nothing above bootstrap; the
 * enrichments (target, findings, change-set) live in cat-harness and extend
 * this document by `$ref`. A system-to-system contract does not use it.
 */
import { z } from "zod";

export const MessageLinkSchema = z.looseObject({
  href: z.string().describe("A URL or a path in the repository."),
  label: z.string().optional(),
});

export const MessageSchema = z.looseObject({
  markdown: z
    .string()
    .describe("The message itself, in markdown: the request, the answer, the report, the question."),
  links: z
    .array(MessageLinkSchema)
    .optional()
    .describe("Things the message points at, kept apart from the prose so a reader can open them without parsing it."),
});
