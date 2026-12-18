---
description: "One-voice integration watcher — watches origin/main + open active PRs + newly-opened PRs for content-block changes (`.md`, `.ts`, proof files), runs the per-block QA suite covering scholarly voice,..."
argument-hint: "[what to run it on]"
generated: cat-harness-tools/scripts/gen-skill-commands.ts
---

# /one-voice-integration-watcher

Run the `one-voice-integration-watcher` skill. Read [`editorial/skills/editorial-audits/one-voice-integration-watcher.md`](../../editorial/skills/editorial-audits/one-voice-integration-watcher.md) and follow it.

That file is in the opt-in `cat-harness.editorial` sub-graph, which a layer that mounts this one
leaves out unless it switches the group on. There, read it upstream: https://github.com/litlfred/cat-harness/blob/main/editorial/skills/editorial-audits/one-voice-integration-watcher.md

This command is a pointer, generated from that skill's `user_invocable: true`; the
instructions live in the skill and nowhere else. The same skill is also served as the
MCP prompt `one-voice-integration-watcher` by the folio-assistant server.

Arguments, if any: $ARGUMENTS
