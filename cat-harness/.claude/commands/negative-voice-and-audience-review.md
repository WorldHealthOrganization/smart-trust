---
description: Run negative-voice, agent-audit-update warning, subject-matter audience, and empirical-reference QA review on narrative content blocks.
---

Follow the skill [`negative-voice-and-audience-review`](../../skills/authoring/authoring-core/negative-voice-and-audience-review.md):

1. Resolve each narrative block's subject-matter `audience` (`Paper/Document -> Chapter -> Section -> Block`, e.g. `physicist`, `mathematician`, `digital-health-technician`).
2. Verify `voice-no-internal-discussion` (`fail` on any agent-to-author, agent-to-editor, or agent-to-coder internal meta-discussion in `.md` prose or `.ts` `title`).
3. Check `voice-agent-audit-update` (`warn` on agent audit-update narration in prose) and migrate audit logs to `authorNotes`, QA sidecars, or `docs/audits/`.
4. Verify `voice-subject-audience` (author's voice calibrated to the subject-matter audience) and confirm empirical paper measurements and trusted-data-observatory references resolve to typed KG overlays on their content source nodes.
