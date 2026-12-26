---
description: "The merge manager agent's watch loop: what wakes it, how often it looks, how it tells whether it is the active merge manager, what it reads each time, which process each reading sends it to (merge..."
argument-hint: "[what to run it on]"
generated: cat-harness-tools/scripts/gen-skill-commands.ts
---

# /merge-manager-watcher

Run the `merge-manager-watcher` skill. Read [`sdlc/skills/sdlc-core/merge-manager-watcher.md`](../../sdlc/skills/sdlc-core/merge-manager-watcher.md) and follow it.

That file is in the opt-in `cat-harness.sdlc` sub-graph, which a layer that mounts this one
leaves out unless it switches the group on. There, read it upstream: https://github.com/litlfred/cat-harness/blob/main/sdlc/skills/sdlc-core/merge-manager-watcher.md

This command is a pointer, generated from that skill's `user_invocable: true`; the
instructions live in the skill and nowhere else. The same skill is also served as the
MCP prompt `merge-manager-watcher` by the folio-assistant server.

Arguments, if any: $ARGUMENTS
