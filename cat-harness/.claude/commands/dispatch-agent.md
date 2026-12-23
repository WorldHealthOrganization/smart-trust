---
description: "Dispatches one or more background subagents against disjoint workstreams with a standardized live progress contract, reactive wakeup plus fallback timer heartbeat, and human-consumable status synth..."
argument-hint: "[what to run it on]"
generated: cat-harness-tools/scripts/gen-skill-commands.ts
---

# /dispatch-agent

Run the `dispatch-agent` skill. Read [`sdlc/skills/sdlc-core/dispatch-agent.md`](../../sdlc/skills/sdlc-core/dispatch-agent.md) and follow it.

That file is in the opt-in `cat-harness.sdlc` sub-graph, which a layer that mounts this one
leaves out unless it switches the group on. There, read it upstream: https://github.com/litlfred/cat-harness/blob/main/sdlc/skills/sdlc-core/dispatch-agent.md

This command is a pointer, generated from that skill's `user_invocable: true`; the
instructions live in the skill and nowhere else. The same skill is also served as the
MCP prompt `dispatch-agent` by the folio-assistant server.

Arguments, if any: $ARGUMENTS
