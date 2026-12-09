# Negative-voice, agent-audit-update warning, and subject-matter audience checks
# in pipeline/qa-checkers-voice.ts.
Feature: Narrative negative-voice and subject-matter audience QA

  @test:pipeline/qa-checkers-negative-voice.test.ts::negative_voice_and_subject_audience_checkers::fails_on_agent-to-author,_agent-to-editor,_and_agent-to-coder_internal_discussions
  Scenario: Internal agent-to-author, agent-to-editor, and agent-to-coder discussions fail negative-voice QA
    Given narrative blocks carrying owner-ruling, editorial-move, and CI/float64 coder discussions
    When checkVoiceNoInternalDiscussion runs on each block
    Then each block fails

  @test:pipeline/qa-checkers-negative-voice.test.ts::negative_voice_and_subject_audience_checkers::passes_clean_scholarly_narrative_with_zero_internal_discussion
  Scenario: Clean author-voice narrative passes both negative-voice and audit-update checks
    Given a theorem block written in authoritative mathematical prose
    When checkVoiceNoInternalDiscussion and checkVoiceAgentAuditUpdate run
    Then both return pass

  @test:pipeline/qa-checkers-negative-voice.test.ts::negative_voice_and_subject_audience_checkers::warns_against_agent_audit_updates_in_prose_without_failing_clean_blocks
  Scenario: Agent audit updates in narrative prose emit a QA warning
    Given a narrative block stating that a residual was updated after the audit and reconciled against the witness
    When checkVoiceAgentAuditUpdate runs
    Then it returns warn with one hit

  @test:pipeline/qa-checkers-negative-voice.test.ts::negative_voice_and_subject_audience_checkers::inherits_audience_down_Paper_->_Chapter_->_Section_->_Block_and_enforces_subject_register
  Scenario: Subject-matter audience inherits down the container hierarchy and gates register
    Given chapters targeting mathematician, physicist, and digital-health-technician audiences
    When resolveSubjectAudience and checkVoiceSubjectAudience run across matching and mismatched passages
    Then each block inherits its enclosing subject-matter audience and rejects alien register or assistant voice
