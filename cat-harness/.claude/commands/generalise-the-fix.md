---
description: "You have a fix. Before it ships, ask what CLASS of defect it belongs to and whether the fix sits at the right layer — then attack your own answer: name what the fix now catches that the bug did not..."
argument-hint: "[what to run it on]"
generated: cat-harness-tools/scripts/gen-skill-commands.ts
---

# /generalise-the-fix

Run the `generalise-the-fix` skill. Read [`sdlc/skills/sdlc-core/generalise-the-fix.md`](../../sdlc/skills/sdlc-core/generalise-the-fix.md) and follow it.

That file is in the opt-in `cat-harness.sdlc` sub-graph, which a layer that mounts this one
leaves out unless it switches the group on. There, read it upstream: https://github.com/litlfred/cat-harness/blob/main/sdlc/skills/sdlc-core/generalise-the-fix.md

This command is a pointer, generated from that skill's `user_invocable: true`; the
instructions live in the skill and nowhere else. The same skill is also served as the
MCP prompt `generalise-the-fix` by the folio-assistant server.

Arguments, if any: $ARGUMENTS
