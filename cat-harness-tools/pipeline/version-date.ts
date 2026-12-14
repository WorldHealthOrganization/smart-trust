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
  /** The commit's page on GitHub (owner, 2026-11-29: "SHA should be githublilnk"). */
  commitUrl?: string;
}

/**
 * The version of the checkout at `cwd`: the committer date and short sha of
 * `HEAD`. Outside a git checkout (or when git fails) the build date, with no
 * sha, so a page is never stamped with a date older than what it shows.
 */
export function documentVersion(cwd: string = process.cwd()): DocumentVersion {
  try {
    const out = execFileSync("git", ["-C", cwd, "log", "-1", "--format=%cs %h %H", "HEAD"], { encoding: "utf-8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    const [date, commit, full] = out.split(" ");
    if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
      const repo = githubRepo(cwd);
      const commitUrl = repo && full ? `https://github.com/${repo}/commit/${full}` : undefined;
      return { date, ...(commit ? { commit } : {}), ...(commitUrl ? { commitUrl } : {}) };
    }
  } catch {
    // not a checkout: fall through to the build date
  }
  return { date: new Date().toISOString().slice(0, 10) };
}

/**
 * The checkout's GitHub `owner/repo`: `GITHUB_REPOSITORY` in CI, else the
 * `origin` remote when it is on github.com.
 */
export function githubRepo(cwd: string = process.cwd()): string | undefined {
  if (process.env.GITHUB_REPOSITORY) return process.env.GITHUB_REPOSITORY;
  try {
    const url = execFileSync("git", ["-C", cwd, "remote", "get-url", "origin"], { encoding: "utf-8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    return /github\.com[/:]([^/]+\/[^/]+?)(?:\.git)?\/?$/.exec(url)?.[1];
  } catch {
    return undefined;
  }
}

/**
 * The version as a PDF prints it under the title: the date, then the short
 * sha linked to its commit when the repository is known.
 */
export function versionLineTex(v: DocumentVersion): string {
  if (!v.commit) return v.date;
  const sha = `\\texttt{${v.commit}}`;
  return `${v.date} (commit ${v.commitUrl ? `\\href{${v.commitUrl}}{${sha}}` : sha})`;
}

/**
 * True when `shown` (YYYY-MM-DD) is older than the version's date: the
 * check that a rendered page or PDF is not carrying a stale date.
 */
export function isStaleDate(shown: string, version: DocumentVersion): boolean {
  return shown < version.date;
}
