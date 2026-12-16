---
name: code-strangulation
description: >
  Move a backlog across a line that only drains, strangler-style: write the
  ratchet first, rank the shards with graph-detanglement, move them in small
  PRs, block only NEW crossings in the merge queue, and keep the guard on after
  the count reaches zero. The general process; a domain (Lean, compute, content)
  adds its own strangler sub-processes, and a repository's milestones are
  instances of it.
user_invocable: true
input: https://litlfred.github.io/bootstrap/v0/schemas/skills/shared/message.schema.json
output: https://litlfred.github.io/bootstrap/v0/schemas/skills/shared/message.schema.json
---

# Code strangulation

> Skill id: `code-strangulation` · Package: `sdlc-core` · Process:
> `Process_CodeStrangulation` (`sdlc/processes/code-strangulation.bpmn`).

**The hierarchy.** `Process_CodeStrangulation` (this skill, any repository)
→ a domain strangler process, for Lean `Process_LeanStrangler`
(`folio-assistant-sci`, skill `lean-strangler`) → one sub-process per
strangler. A repository's **milestones and epics are instances**: each names the
strangler it runs, its ratchet, its bean and its PRs, in a registry the
repository keeps (for qou, `docs/coordination/strangler-instances.json`).
Skills, techniques and guidance for a strangler live in the KG layer of its
domain, not in the repository's prose.

## The shape of every strangler

1. **The ratchet comes first.** A script with `--check` and `--selftest`, a
   baseline that only shrinks, and a `strict` row in the repository's gate
   runner. A strangler without a ratchet is a wish.
2. **Rank before you move.** Choose the next shard with the
   [`graph-detanglement`](../../../skills/kg/graph-management/graph-detanglement.md)
   skill, not by hand: *downstream count* (transitive importers a move
   unblocks), *cut points* (modules whose removal splits the graph) and *cycles*
   (strongly connected components; a cycle is reorder-invariant, so prune an
   edge, merge the mutually-defining modules, or factor the shared part into a
   third module). Say which method and which date; the ranking is stale after
   every merge, so re-rank at the end of each loop. A heuristic count (a regex
   for a blocker) is a heuristic, say so.
3. **One shard, one PR, one worktree.** Stacked PRs conflict after a
   rebase-merge: merge main into a stacked branch instead of rebasing it, and
   give every agent its own worktree.
4. **The merge queue blocks only what the PR adds.** Run the diff-scoped ratchet
   runner on the PR head against the merge base: exit 1 (a new crossing, or a
   baseline that grew without a designed-admit line) blocks; exit 3 (merge base
   unavailable) is UNKNOWN, never a pass. The backlog never blocks. It takes
   minutes, so run it in the background and work the next shard meanwhile.
5. **Never go green by weakening.** No weakened statement, no `sorry`, no new
   axiom, no hand-edited baseline.
6. **Closing is not the end.** Every strangler that reached zero regrew when
   nothing ran its ratchet as work landed. Keep the strict row and the
   post-merge sweep; a red ratchet on main means find the crossing PR and fix
   forward.

## Recording an instance

A milestone adds one row to the repository's strangler registry: strangler id,
the process and skill it instantiates, ratchet script and baseline, owner ruling
(date, verbatim), milestone and epic beans, representative PRs, and the date and
command of the last measurement. A number with no command and date is not
recorded.

## Related

`graph-detanglement` (the ranking input), `generalise-the-fix` (is the ratchet at
the right layer), `merge-queue` and `merge-conflict-patterns` (the gate and the
stacked-PR conflicts), `bean-lifecycle` (milestones as work items).
