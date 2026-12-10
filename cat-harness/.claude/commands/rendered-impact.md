---
description: "The list of rendered files a Change Set alters, and how a reviewer approves against it. Each renderer maps the input files a change touched to the rendered files of its site through its dependency..."
argument-hint: "[what to run it on]"
generated: cat-harness-tools/scripts/gen-skill-commands.ts
---

# /rendered-impact

Run the `rendered-impact` skill. Read [`sdlc/skills/sdlc-core/rendered-impact.md`](../../sdlc/skills/sdlc-core/rendered-impact.md) and follow it.

That file is in the opt-in `cat-harness.sdlc` sub-graph, which a layer that mounts this one
leaves out unless it switches the group on. There, read it upstream: https://github.com/litlfred/cat-harness/blob/main/sdlc/skills/sdlc-core/rendered-impact.md

This command is a pointer, generated from that skill's `user_invocable: true`; the
instructions live in the skill and nowhere else. The same skill is also served as the
MCP prompt `rendered-impact` by the folio-assistant server.

Arguments, if any: $ARGUMENTS
