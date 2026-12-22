#!/usr/bin/env bash
# Shared Lean environment helpers — SOURCE this, do not execute.
#
# One copy for every folio with a Lake package. A folio sets two variables
# before sourcing it, and everything else is derived:
#
#   REPO_ROOT  the folio checkout (default: the git top level of the current
#              directory, else two levels above this file)
#   LEAN_DIR   the folio's Lake package root (default: $REPO_ROOT)
#
# Optional:
#   LEAN_SIBLING_ROOT       where sibling paper packages live, searched for
#                           built oleans by lean_leanpath (default: $REPO_ROOT/folio)
#   MATHLIB_REDIRECT_SCOPE  global (default) or local; see
#                           mathlib_enable_local_redirect
#
#   Sets (exported):  REPO_ROOT  LEAN_DIR  PATH (+ elan, /usr/local/bin,
#                     ~/.local/bin, ~/.bun/bin)
#   Defines:          has  lean_toolchain_slug  lean_leanpath
#                     lean_mathlib_url_fix  lean_detect  lean_fix_hint
#                     mathlib_local_path  mathlib_upstream_url (alias
#                     mathlib_git_url)  mathlib_local_available
#                     mathlib_local_age_days  mathlib_enable_local_redirect
#                     mathlib_disable_local_redirect  mathlib_update_local
#
# Safe under `set -u`; idempotent (re-sourcing does not double-prepend PATH).
#
# This merges the two copies that had drifted apart: litlfred/qou's
# scripts/lib/lean-env.sh, which its Lean scripts source, and the platform's
# own, which nothing sourced and which named qou's pre-2026-09 content/ path.
# Bean qou-aq9i (T11).

# ── REPO_ROOT (caller's value; else git; else this file's location) ───
if [ -z "${REPO_ROOT:-}" ]; then
  if command -v git >/dev/null 2>&1 && git rev-parse --show-toplevel >/dev/null 2>&1; then
    REPO_ROOT="$(git rev-parse --show-toplevel)"
  else
    REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
  fi
fi
export REPO_ROOT

# ── LEAN_DIR: the Lake package root (caller's value; else REPO_ROOT) ──
LEAN_DIR="${LEAN_DIR:-$REPO_ROOT}"
export LEAN_DIR

# ── PATH: elan, the /usr/local/bin symlink dir, user bins (once each) ─
# Non-interactive subprocesses don't get ~/.elan/bin; prepend it.
for _lean_env_dir in "$HOME/.bun/bin" "$HOME/.local/bin" "$HOME/.elan/bin" "/usr/local/bin"; do
  case ":$PATH:" in *":$_lean_env_dir:"*) ;; *) PATH="$_lean_env_dir:$PATH" ;; esac
done
unset _lean_env_dir
export PATH

# ── has CMD — true iff CMD resolves on PATH ───────────────────────────
has() { command -v "$1" >/dev/null 2>&1; }

# ── _lean_config KEY_PATH DEFAULT — read lean-mcp.config.json ─────────
#    KEY_PATH is dotted (`lean.local_mathlib_path`). The path and key go to
#    python as argv, never interpolated into the program text.
_lean_config() {
  local config="$REPO_ROOT/lean-mcp.config.json"
  if has python3 && [ -f "$config" ]; then
    python3 -c 'import json,sys
try:
    d = json.load(open(sys.argv[1]))
except Exception:
    sys.exit(1)
for k in sys.argv[2].split("."):
    d = d.get(k, {}) if isinstance(d, dict) else {}
print(d if isinstance(d, str) and d else sys.argv[3])' "$config" "$1" "$2" 2>/dev/null \
      || printf '%s\n' "$2"
  else
    printf '%s\n' "$2"
  fi
}

# ── lean_toolchain_slug — cache-branch slug from the pinned toolchain ─
#    e.g. `leanprover/lean4:v4.24.0` -> `v4-24-0` (CRLF-safe).
lean_toolchain_slug() {
  cut -d: -f2 "$REPO_ROOT/lean-toolchain" | tr -d '\r' | tr . -
}

# ── lean_leanpath — LEAN_PATH for `lean`-direct verification ──────────
#    Every dependency olean dir under .lake/packages, the sibling paper
#    packages' build dirs (so a cross-paper import resolves), and the
#    workspace and package build dirs.
lean_leanpath() {
  local lp papers full sib="${LEAN_SIBLING_ROOT:-$REPO_ROOT/folio}"
  lp=$(find "$REPO_ROOT/.lake/packages" "$LEAN_DIR/.lake/packages" -maxdepth 5 -type d \
         -path '*/.lake/build/lib/lean' 2>/dev/null | tr '\n' ':')
  papers=$(find "$sib" -maxdepth 6 -type d \
         -path '*/lean/.lake/build/lib/lean' 2>/dev/null | tr '\n' ':')
  full="${lp}${papers}${REPO_ROOT}/.lake/build/lib/lean:${LEAN_DIR}/.lake/build/lib/lean"
  # Strip leading/trailing/duplicate colons: an empty LEAN_PATH segment
  # makes Lean also search the cwd (module-resolution conflicts).
  printf '%s' "$full" | sed -e 's/^:*//' -e 's/:*$//' -e 's/::*/:/g'
}

# ── lean_mathlib_url_fix — restore the canonical mathlib origin URL ───
#    A cache seeder can leave a local-proxy `origin` on .lake/packages/
#    mathlib; the next `lake` run then sees "URL changed", deletes the
#    package and wipes the restored oleans. No-op if mathlib is absent.
lean_mathlib_url_fix() {
  local mdir
  for mdir in "$REPO_ROOT/.lake/packages/mathlib" "$LEAN_DIR/.lake/packages/mathlib"; do
    [ -d "$mdir/.git" ] || continue
    git -C "$mdir" remote set-url origin "$(mathlib_upstream_url)" 2>/dev/null || true
  done
}

# ── Remote MCP URL (from lean-mcp.config.json `folio.domain`) ─────────
_lean_remote_url() {
  local domain
  domain=$(_lean_config folio.domain "")
  [ -n "$domain" ] && printf 'https://%s/mcp\n' "$domain"
}

# ── lean_detect — which Lean mode this machine is in ──────────────────
#   Sets LEAN_OK LEAN_VER UV_OK DEPS_OK CACHE_OK LEAN_LOCAL_READY
#   LEAN_REMOTE_OK and LEAN_MODE (local / remote / local-degraded / none).
lean_detect() {
  LEAN_OK=false; LEAN_VER=""; UV_OK=false
  DEPS_OK=true; CACHE_OK=true
  LEAN_LOCAL_READY=false; LEAN_REMOTE_OK=false
  LEAN_MODE="none"

  has uv && UV_OK=true
  if has lean; then
    LEAN_OK=true
    LEAN_VER=$(lean --version 2>&1 | head -1)
    if [ -f "$LEAN_DIR/lakefile.toml" ] && [ ! -f "$LEAN_DIR/lake-manifest.json" ]; then
      DEPS_OK=false
    fi
    if [ ! -d "$LEAN_DIR/.lake/packages/mathlib/.lake/build/lib" ]; then
      CACHE_OK=false
    fi
    if [ "$UV_OK" = true ] && [ "$DEPS_OK" = true ] && [ "$CACHE_OK" = true ]; then
      LEAN_LOCAL_READY=true
      LEAN_MODE="local"
    else
      LEAN_MODE="local-degraded"
    fi
  fi

  local remote_url
  remote_url=$(_lean_remote_url)
  if [ -n "$remote_url" ] && curl -sf --max-time 3 -o /dev/null "$remote_url" 2>/dev/null; then
    LEAN_REMOTE_OK=true
    [ "$LEAN_MODE" = "none" ] && LEAN_MODE="remote"
  fi
  return 0
}

# ── lean_fix_hint — what to run when lean_detect is not `local` ───────
lean_fix_hint() {
  case "${LEAN_MODE:-none}" in
    local|remote) echo "" ;;
    local-degraded)
      if [ "$UV_OK" = false ]; then
        echo "Install uv: curl -LsSf https://astral.sh/uv/install.sh | sh"
      elif [ "$DEPS_OK" = false ]; then
        echo "Run: cd $LEAN_DIR && lake update"
      elif [ "$CACHE_OK" = false ]; then
        echo "Run: cd $LEAN_DIR && lake exe cache get"
      fi
      ;;
    none) echo "Use the folio MCP tool: lean_setup" ;;
  esac
}

# ── Local Mathlib clone ───────────────────────────────────────────────
# Config: lean-mcp.config.json → lean.local_mathlib_path (relative to
# REPO_ROOT, default ../mathlib4) and lean.mathlib_git_url.

# mathlib_local_path — the configured clone, absolute.
mathlib_local_path() {
  local raw
  raw=$(_lean_config lean.local_mathlib_path "../mathlib4")
  [ -n "$raw" ] || return 1
  case "$raw" in
    /*) printf '%s' "$raw" ;;
    *)  printf '%s' "$(cd "$REPO_ROOT" && cd "$(dirname "$raw")" 2>/dev/null \
          && pwd)/$(basename "$raw")" ;;
  esac
}

# mathlib_upstream_url — the URL the redirect replaces.
mathlib_upstream_url() {
  _lean_config lean.mathlib_git_url "https://github.com/leanprover-community/mathlib4"
}
mathlib_git_url() { mathlib_upstream_url; }

# mathlib_local_available — true iff the clone is usable. False (silently)
# when there is none, the common case in a fresh container: callers treat
# that as "feature off", not as an error.
mathlib_local_available() {
  local p
  p="$(mathlib_local_path)" || return 1
  [ -n "$p" ] && [ -d "$p/.git" ]
}

# mathlib_local_age_days — days since the clone last fetched, or "unknown".
mathlib_local_age_days() {
  local p fetch_time
  p="$(mathlib_local_path)" || { echo unknown; return; }
  if [ -f "$p/.git/FETCH_HEAD" ]; then
    fetch_time=$(stat -c %Y "$p/.git/FETCH_HEAD" 2>/dev/null || stat -f %m "$p/.git/FETCH_HEAD" 2>/dev/null)
    if [ -n "$fetch_time" ]; then
      echo $(( ($(date +%s) - fetch_time) / 86400 ))
      return
    fi
  fi
  echo unknown
}

# _mathlib_redirect_config — `git config` for the redirect's scope.
#   global (default): the only scope a `git clone` run by lake reads. Lake
#     clones each package as its own repository, which never sees another
#     repository's local config (measured 2026-12-20: a repo-local insteadOf
#     is not applied to a clone run from inside that repo).
#   local: the folio's own repository config, for a caller that must not
#     touch the user's global git config; lake's clones will not use it.
_mathlib_redirect_config() {
  if [ "${MATHLIB_REDIRECT_SCOPE:-global}" = local ]; then
    git -C "$LEAN_DIR" config --local "$@"
  else
    git config --global "$@"
  fi
}

# mathlib_enable_local_redirect — point lake's mathlib fetches at the clone,
# over HTTPS and SSH. Idempotent. No-op (status 0) without a clone.
mathlib_enable_local_redirect() {
  local p url
  mathlib_local_available || return 0
  p="$(mathlib_local_path)" || return 0
  url="$(mathlib_upstream_url)"
  _mathlib_redirect_config --replace-all "url.file://${p}.insteadOf" "$url" "^${url//./\\.}\$" 2>/dev/null || return 1
  _mathlib_redirect_config --replace-all "url.file://${p}.insteadOf" \
    "git@github.com:leanprover-community/mathlib4.git" \
    '^git@github\.com:leanprover-community/mathlib4\.git$' 2>/dev/null || true
}

# mathlib_disable_local_redirect — restore normal fetching.
mathlib_disable_local_redirect() {
  local p
  p="$(mathlib_local_path)" || return 0
  _mathlib_redirect_config --unset-all "url.file://${p}.insteadOf" 2>/dev/null || true
}

# mathlib_update_local — fetch the clone.
mathlib_update_local() {
  local p
  if mathlib_local_available; then
    p="$(mathlib_local_path)"
    echo "Updating local mathlib at $p..."
    git -C "$p" fetch --all --prune 2>&1 | tail -5
  else
    echo "No local mathlib at $(mathlib_local_path)"
    return 1
  fi
}
