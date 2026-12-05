---
description: "Supervises any active multi-agent swarm bound to a parent Swarm Work Item (`epic` or `milestone` in `beans`) on event-driven wakeups and a 2-to-4-minute fallback timer: maintains measurable exit cr..."
argument-hint: "[what to run it on]"
generated: cat-harness-tools/scripts/gen-skill-commands.ts
---

# /swarm-monitor

Run the `swarm-monitor` skill. Read [`sdlc/skills/sdlc-core/swarm-monitor.md`](../../sdlc/skills/sdlc-core/swarm-monitor.md) and follow it.

That file is in the opt-in `cat-harness.sdlc` sub-graph, which a layer that mounts this one
leaves out unless it switches the group on. There, read it upstream: https://github.com/litlfred/cat-harness/blob/main/sdlc/skills/sdlc-core/swarm-monitor.md

This command is a pointer, generated from that skill's `user_invocable: true`; the
instructions live in the skill and nowhere else. The same skill is also served as the
MCP prompt `swarm-monitor` by the folio-assistant server.

Arguments, if any: $ARGUMENTS
