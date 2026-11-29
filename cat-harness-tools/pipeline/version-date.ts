/**
 * The date a rendered document shows under its title: the date of the commit
 * it was built from, never a date typed into the manifest.
 *
 * Owner, 2026-11-29: *"why date messed up"*, *"keeps happening - address route
 * cause"*. The cause: the paper manifest's `date` (qou's `identity.ts`,
 * `"2026-03-21"`) was written once, when the paper was begun, and every
 * renderer printed it as the document's date. Nothing updated it, so every
 * version since read as March. The manifest date now means only when the work
 * began; the page and the PDF show the version they are.
 *
 * @module cat-harness-tools/pipeline/version-date
 */
import { execFileSync } from "node:child_process";

/** A built document's version: its commit date (YYYY-MM-DD) and short sha. */
export interface DocumentVersion {
  date: string;
  commit?: string;
}

/**
 * The version of the checkout at `cwd`: the committer date and short sha of
 * `HEAD`. Outside a git checkout (or when git fails) the build date, with no
 * sha, so a page is never stamped with a date older than what it shows.
 */
export function documentVersion(cwd: string = process.cwd()): DocumentVersion {
  try {
    const out = execFileSync("git", ["-C", cwd, "log", "-1", "--format=%cs %h", "HEAD"], { encoding: "utf-8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    const [date, commit] = out.split(" ");
    if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) return { date, ...(commit ? { commit } : {}) };
  } catch {
    // not a checkout: fall through to the build date
  }
  return { date: new Date().toISOString().slice(0, 10) };
}

/**
 * True when `shown` (YYYY-MM-DD) is older than the version's date: the
 * check that a rendered page or PDF is not carrying a stale date.
 */
export function isStaleDate(shown: string, version: DocumentVersion): boolean {
  return shown < version.date;
}
