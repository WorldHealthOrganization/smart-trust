Feature: reference review on a block, recorded and adjudicated, and a review process for every content kind

  @test:schemas/bib-review.test.ts::bib-review:_reference_review_on_a_block::contractRules
  Scenario: a review meets the bib-review contract
    Then a verdict needs a reason unless it is supports or cannot-verify
    And only adjudicate carries a verdict, and only a person or an agent reviews
    And a missing reference is an existing key, or a new work as free text or Dublin Core, not both

  @test:schemas/bib-review.test.ts::bib-review:_reference_review_on_a_block::standingFromAssociation
  Scenario: an owner, member or collaborator adjudicates; anyone else proposes
    When reviews are recorded from a contributor and an owner
    Then the first is proposed and the second adjudicated
    And an edited issue replaces its own entry

  @test:schemas/bib-review.test.ts::bib-review:_reference_review_on_a_block::summaryStatusAndDispute
  Scenario: the page shows who adjudicated a reference, and a person and an agent disagreeing
    When an agent and then a person adjudicate, and the agent later disagrees
    Then the status is person and agent, and then the reference is disputed
    And a proposal alone is never shown as adjudicated

  @test:schemas/bib-review.test.ts::bib-review:_reference_review_on_a_block::provenanceLocatesNotCopies
  Scenario: a provenance snapshot locates the passage instead of copying it (fair use)
    When a reviewer selects a long passage, or any passage of a source that is not open
    Then the snapshot keeps its page, coordinates, first and last words, when it was read and which copy
    And only a short passage of an open source is kept word for word

  @test:schemas/bib-review.test.ts::bib-review:_reference_review_on_a_block::provenancePrefersAdjudicated
  Scenario: an adjudicated provenance snapshot is shown over a proposed one
    When a collaborator and then a contributor give a page and passage
    Then the collaborator's snapshot is the one shown

  @test:schemas/bib-review.test.ts::bib-review:_reference_review_on_a_block::applyWritesLogAndNewReference
  Scenario: recording a review writes the document's log and, for an adjudicated new work, its reference node
    When a member asks for a new work given in Dublin Core and free text, to be ingested deeply
    Then the log is written beside the document and a reference node with its DOI and open PDF
    And the summary asks for deep ingestion
    And a proposal writes no reference node, and an unknown document records nothing

  @test:schemas/bib-review.test.ts::bib-review:_reference_review_on_a_block::dublinCoreAndFreeTextBecomeReference
  Scenario: free text and Dublin Core identifiers become a reference's fields
    Then pasted BibTeX is parsed, and a plain citation becomes the title when there is no dc:title
    And a URL identifier becomes the reference's URL

  @test:schemas/bib-review.test.ts::bib-review:_reference_review_on_a_block::pageRuntimeSharesHelpers
  Scenario: the page files the same issue body the workflow reads
    Then the page runtime embeds the title, summary, body and search functions from their TypeScript
    And no repository means no runtime, and the config cannot close the script element

  @test:schemas/bib-review.test.ts::review_bindings:_every_content_kind_has_a_review_and_adjudication_process_and_a_tool::everyContentKindBound
  Scenario: every content kind of this layer has a review binding that resolves
    Then the review-binding check finds no failure

  @test:schemas/bib-review.test.ts::review_bindings:_every_content_kind_has_a_review_and_adjudication_process_and_a_tool::checkFailsOnGaps
  Scenario: the check fails an unbound kind, an unknown tool, or answers that differ from the code list
    When references lose their binding, or name an unknown submission kind and the wrong code list
    Then the check reports unbound, submission-missing and codes-differ
