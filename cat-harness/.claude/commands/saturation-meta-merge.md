---
description: "When the CI runners have been full for a long time, drain a repository's ready PRs in one step: hold the swarm, cancel the queued PR runs, stack every admitted PR onto one meta-merge branch with me..."
argument-hint: "[what to run it on]"
generated: cat-harness-tools/scripts/gen-skill-commands.ts
---

# /saturation-meta-merge

Run the `saturation-meta-merge` skill. Read [`sdlc/skills/sdlc-core/saturation-meta-merge.md`](../../sdlc/skills/sdlc-core/saturation-meta-merge.md) and follow it.

That file is in the opt-in `cat-harness.sdlc` sub-graph, which a layer that mounts this one
leaves out unless it switches the group on. There, read it upstream: https://github.com/litlfred/cat-harness/blob/main/sdlc/skills/sdlc-core/saturation-meta-merge.md

This command is a pointer, generated from that skill's `user_invocable: true`; the
instructions live in the skill and nowhere else. The same skill is also served as the
MCP prompt `saturation-meta-merge` by the folio-assistant server.

Arguments, if any: $ARGUMENTS
