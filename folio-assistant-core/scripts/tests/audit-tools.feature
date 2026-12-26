Feature: the audit tools of a document folio

  @test:scripts/tests/audit-tools.test.ts::registerDocumentAuditTools::registersAllAuditTools
  Scenario: registers the document audits with handlers + descriptions, and no paper-only one
    When the document audit tools are registered
    Then each expected tool has a handler and a description saying it is read-only
    And there are no others
