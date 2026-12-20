---
description: "Take a feature branch to a clean, conflict-free, green, pushed state so it can be merged with no surprises: base merged in, generated files regenerated, the folio's content-type gates run, then pus..."
argument-hint: "[what to run it on]"
generated: cat-harness-tools/scripts/gen-skill-commands.ts
---

# /prepare-merge

Run the `prepare-merge` skill. Read [`sdlc/skills/sdlc-core/prepare-merge.md`](../../sdlc/skills/sdlc-core/prepare-merge.md) and follow it.

That file is in the opt-in `cat-harness.sdlc` sub-graph, which a layer that mounts this one
leaves out unless it switches the group on. There, read it upstream: https://github.com/litlfred/cat-harness/blob/main/sdlc/skills/sdlc-core/prepare-merge.md

This command is a pointer, generated from that skill's `user_invocable: true`; the
instructions live in the skill and nowhere else. The same skill is also served as the
MCP prompt `prepare-merge` by the folio-assistant server.

Arguments, if any: $ARGUMENTS
