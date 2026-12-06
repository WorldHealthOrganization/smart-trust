---
description: "The merge manager's Lean sub-lane: own the Lake cache branch and its addon overlays, run direct Lean verification (`lean` against the restored cache, plus `#print axioms`) for threads that have no..."
argument-hint: "[what to run it on]"
generated: cat-harness-tools/scripts/gen-skill-commands.ts
---

# /lean-cache-manager

Run the `lean-cache-manager` skill. Read [`sdlc/skills/sdlc-core/lean-cache-manager.md`](../../sdlc/skills/sdlc-core/lean-cache-manager.md) and follow it.

That file is in the opt-in `cat-harness.sdlc` sub-graph, which a layer that mounts this one
leaves out unless it switches the group on. There, read it upstream: https://github.com/litlfred/cat-harness/blob/main/sdlc/skills/sdlc-core/lean-cache-manager.md

This command is a pointer, generated from that skill's `user_invocable: true`; the
instructions live in the skill and nowhere else. The same skill is also served as the
MCP prompt `lean-cache-manager` by the folio-assistant server.

Arguments, if any: $ARGUMENTS
