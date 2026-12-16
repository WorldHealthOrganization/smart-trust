/**
 * The reference-review runtime a document page carries after the block
 * panel's own (cat-harness-tools `edit-links.js`): `bib-review.client.js`,
 * with the helpers it shares with the workflow put before it from their
 * TypeScript source, so the issue a page files and the record the workflow
 * reads are written by the same functions.
 *
 * Everything it shows is loaded when used: the review summary
 * (`bib-review.json` beside the page's data) after the page settles, a
 * bibliography entry when its reference is opened, the PDF viewer when asked
 * for, and the bibliography's search index when someone types in "Add a
 * missing reference".
 */
import { readFileSync } from "node:fs";

import { BIB_REVIEW_LABEL, BIB_REVIEW_TITLE_PREFIX, BIB_REVIEW_VERDICTS, bibReviewSummary, bibReviewTitle } from "../schemas/bib-review.ts";
import { renderSubmission } from "../schemas/structured-submission.ts";
import { searchIndex, termShard, tokens } from "./bibliography-search.ts";

export interface BibReviewRuntimeConfig {
  /** `owner/name`: where reviews are filed. */
  repo: string;
  /** The document's slug. */
  content: string;
  /** The review summary, relative to the page. Absent: no review has been recorded. */
  data?: string;
  /** The published bibliography (its `search/` index is used to find existing references). */
  bibliography?: string;
  /** The folio's private document store (`owner/name`), where copies that are not open are held. */
  privateStore?: string;
  /** The pdf.js viewer, relative to the site root. Default `assets/vendor/pdfjs/web/viewer.html`. */
  viewer?: string;
}

const CLIENT = readFileSync(new URL("./bib-review.client.js", import.meta.url), "utf8");

/** The helpers' source, as the page runs them. */
export function sharedHelpersJs(): string {
  return [
    `var BIB_REVIEW_VERDICTS = ${JSON.stringify(BIB_REVIEW_VERDICTS)};`,
    `var BIB_REVIEW_TITLE_PREFIX = ${JSON.stringify(BIB_REVIEW_TITLE_PREFIX)};`,
    `var BIB_REVIEW_LABEL = ${JSON.stringify(BIB_REVIEW_LABEL)};`,
    bibReviewTitle.toString(),
    bibReviewSummary.toString(),
    renderSubmission.toString(),
    tokens.toString(),
    termShard.toString(),
    searchIndex.toString(),
  ].join("\n");
}

/** The `<script>` a page gets. Empty with no repository: no review controls rather than broken ones. */
export function bibReviewScript(cfg: BibReviewRuntimeConfig): string {
  if (!cfg.repo) return "";
  const json = JSON.stringify(cfg).replace(/</g, "\\u003c");
  const js = `window.__faBibReviewCfg=${json};\n(function(){\n${sharedHelpersJs()}\n${CLIENT}\n})();`;
  return `<script id="fa-bib-review">${js.replace(/<\/script/gi, "<\\/script")}</script>`;
}
