Feature: the audit of remarks without formal backing

  @test:scripts/tests/find-dangling-remarks.test.ts::readsTheFolioItRunsIn
  Scenario: the audit reads the folio it is run in
    Given a folio with one paper that holds one remark linked to nothing
    When the audit runs there with the paper's name
    Then it reports that remark as dangling
