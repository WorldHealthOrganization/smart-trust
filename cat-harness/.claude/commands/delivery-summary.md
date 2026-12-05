---
description: "Post-delivery summary with server restart command and viewer links"
argument-hint: "[what to run it on]"
generated: cat-harness-tools/scripts/gen-skill-commands.ts
---

# /delivery-summary

Run the `delivery-summary` skill. Read [`sdlc/skills/sdlc-core/delivery-summary.md`](../../sdlc/skills/sdlc-core/delivery-summary.md) and follow it.

That file is in the opt-in `cat-harness.sdlc` sub-graph, which a layer that mounts this one
leaves out unless it switches the group on. There, read it upstream: https://github.com/litlfred/cat-harness/blob/main/sdlc/skills/sdlc-core/delivery-summary.md

This command is a pointer, generated from that skill's `user_invocable: true`; the
instructions live in the skill and nowhere else. The same skill is also served as the
MCP prompt `delivery-summary` by the folio-assistant server.

Arguments, if any: $ARGUMENTS
