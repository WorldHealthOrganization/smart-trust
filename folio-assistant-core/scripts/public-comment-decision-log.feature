Feature: a folio's change-sets as its decision log

  @test:scripts/public-comment-decision-log.test.ts::change-sets_as_the_decision_log::statusesMapToDecisionLog
  Scenario: each change-set is one decision record, an open question under its milestone, with its status mapped onto the decision lifecycle
    When the decision log is generated from the change-set store
    Then proposed is raised, editing is decided, merged is a duplicate of the change-set it was folded into, closed is withdrawn and incorporated is closed
    And each record keeps its milestone, its issues and PR as sources, and its history as process steps

  @test:scripts/public-comment-decision-log.test.ts::change-sets_as_the_decision_log::decisionLogCheckStale
  Scenario: the generated log goes stale when a change-set changes, so the check catches a log nobody regenerated
    When a change-set is added after the log was written
    Then the written log no longer matches the generated one
