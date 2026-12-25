---
description: "The merge manager's publication sub-lane: while a swarm runs, the members never dispatch a site-publish, preview or paper build themselves; they send a publish request, and this lane dispatches the..."
argument-hint: "[what to run it on]"
generated: cat-harness-tools/scripts/gen-skill-commands.ts
---

# /publication-engine

Run the `publication-engine` skill. Read [`sdlc/skills/sdlc-core/publication-engine.md`](../../sdlc/skills/sdlc-core/publication-engine.md) and follow it.

That file is in the opt-in `cat-harness.sdlc` sub-graph, which a layer that mounts this one
leaves out unless it switches the group on. There, read it upstream: https://github.com/litlfred/cat-harness/blob/main/sdlc/skills/sdlc-core/publication-engine.md

This command is a pointer, generated from that skill's `user_invocable: true`; the
instructions live in the skill and nowhere else. The same skill is also served as the
MCP prompt `publication-engine` by the folio-assistant server.

Arguments, if any: $ARGUMENTS
