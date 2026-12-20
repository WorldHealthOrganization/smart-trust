---
description: "The merge manager's sub-lane for every repository cache other than Lean: LaTeX/PDF build caches, FHIR AST branches, generated-artefact and render caches, CI step caches. Says what it owns, how it f..."
argument-hint: "[what to run it on]"
generated: cat-harness-tools/scripts/gen-skill-commands.ts
---

# /repo-cache-manager

Run the `repo-cache-manager` skill. Read [`sdlc/skills/sdlc-core/repo-cache-manager.md`](../../sdlc/skills/sdlc-core/repo-cache-manager.md) and follow it.

That file is in the opt-in `cat-harness.sdlc` sub-graph, which a layer that mounts this one
leaves out unless it switches the group on. There, read it upstream: https://github.com/litlfred/cat-harness/blob/main/sdlc/skills/sdlc-core/repo-cache-manager.md

This command is a pointer, generated from that skill's `user_invocable: true`; the
instructions live in the skill and nowhere else. The same skill is also served as the
MCP prompt `repo-cache-manager` by the folio-assistant server.

Arguments, if any: $ARGUMENTS
