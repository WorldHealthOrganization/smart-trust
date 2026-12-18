Feature: structured submission — one contract for every kind of review record, with GitHub issues as only the transport

  @test:schemas/structured-submission.test.ts::structured_submission:_one_contract,_GitHub_as_the_transport::recordRoundTrips
  Scenario: a record goes out as a summary and a fenced record, and comes back the same
    When a bib-review record is written as an issue body
    Then the body carries a readable summary and the record in a json bib-review fence
    And reading the body back gives the same record

  @test:schemas/structured-submission.test.ts::structured_submission:_one_contract,_GitHub_as_the_transport::invalidRecordRefused
  Scenario: a record that does not meet its kind's contract is refused, with the reason
    When a record without its verdict's reason, or no record, or two records are read
    Then each is refused and the reason names what is wrong

  @test:schemas/structured-submission.test.ts::structured_submission:_one_contract,_GitHub_as_the_transport::formReadBackIntoRecord
  Scenario: an issue filed from the kind's form on GitHub is read into the same record
    When GitHub renders a submitted bib-review form as sections
    Then the sections are read through the form's field paths into a valid record
    And list fields such as dc:identifier become lists

  @test:schemas/structured-submission.test.ts::structured_submission:_one_contract,_GitHub_as_the_transport::formsGeneratedFromKinds
  Scenario: issue forms and IO contracts are generated from the kinds and never drift
    Then every committed form and IO contract equals what its kind generates
    And the block feedback form keeps the field ids the feedback link and review sheet read

  @test:schemas/structured-submission.test.ts::structured_submission:_one_contract,_GitHub_as_the_transport::feedbackKindsFromForms
  Scenario: each feedback type is its own kind, read from its own form, and a panel button once installed
    When a reader files a question, an error report or a reproducer in any language from its form on GitHub
    Then each is read into its own kind's record, and a value outside the contract is refused
    And a folio's block panel offers one button per kind whose form it has installed, in the kinds' order
    And a folio adds buttons for forms of its own from .github/feedback-panel.json, and a malformed file is an error

  @test:schemas/structured-submission.test.ts::structured_submission:_one_contract,_GitHub_as_the_transport::suggestionFromEditor
  Scenario: the ✍ editor's change is filed through its own form, which a folio installs
    When a reader submits new wording from the ✍ suggest editor
    Then it is a block-suggestion record, the diff and the reason read back from the form
    And it has no panel button of its own
    And the page config names the suggestion form only when the folio has installed it

  @test:schemas/structured-submission.test.ts::structured_submission:_one_contract,_GitHub_as_the_transport::harnessTranslationRecordReadable
  Scenario: the harness's translation review issue is read by the same parser
    When the harness writes a translation-adjudication issue body
    Then the translation-adjudication kind reads its record

  @test:schemas/structured-submission.test.ts::structured_submission:_one_contract,_GitHub_as_the_transport::transportPlans
  Scenario: the transport gives a page a URL or copy-then-open, and an agent gh arguments
    When a record is planned for a repository
    Then a short record is a prefilled URL with the kind's label and title
    And a long one is a short URL and a body to paste
    And an agent gets gh issue create with the body in a file

  @test:schemas/structured-submission.test.ts::structured_submission:_one_contract,_GitHub_as_the_transport::filerFromTransportNotBody
  Scenario: who filed a submission comes from the transport, never from the record
    When an issues event is read
    Then the kind, the record and the filer's login and association are returned
    And an issue of no known kind is not a submission
