---
description: "Show the current session's pending work — work items list + ledger intent. Read-only."
argument-hint: "[what to run it on]"
generated: cat-harness-tools/scripts/gen-skill-commands.ts
---

# /pending-show

Run the `pending-show` skill. Read [`sdlc/skills/sdlc-core/pending-show.md`](../../sdlc/skills/sdlc-core/pending-show.md) and follow it.

That file is in the opt-in `cat-harness.sdlc` sub-graph, which a layer that mounts this one
leaves out unless it switches the group on. There, read it upstream: https://github.com/litlfred/cat-harness/blob/main/sdlc/skills/sdlc-core/pending-show.md

This command is a pointer, generated from that skill's `user_invocable: true`; the
instructions live in the skill and nowhere else. The same skill is also served as the
MCP prompt `pending-show` by the folio-assistant server.

Arguments, if any: $ARGUMENTS
