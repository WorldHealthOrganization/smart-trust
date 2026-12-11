Feature: a folio's private document store holds what the public folio may not redistribute

  @test:schemas/private-store.test.ts::private_document_store::recordsDeclareStoreAndPointer
  Scenario: the store is declared once, and each entry held there points at its copy
    Then the folio names its private repository and how copies are laid out in it
    And an entry's pointer gives the copy's path, SHA-256, when it was retrieved and its licence status
    And the parts ingested from it are located by page and first words, never copied

  @test:schemas/private-store.test.ts::private_document_store::checkHoldsFolioToStore
  Scenario: nothing held privately is also committed publicly
    When an entry points at a private copy and the same PDF is in the public entry
    Then the check fails
    And a pointer with no store, or to another store, fails
    And a public PDF with an unknown licence is reported

  @test:schemas/private-store.test.ts::private_document_store::checkVerifiesStoreCheckoutAndLedger
  Scenario: a reviewer with access verifies the copies, and the prose ledger is reported until it is replaced
    When the store's checkout is given
    Then a missing copy, or a copy whose bytes changed, fails
    And every document the ledger lists without a pointer is reported

  @test:schemas/private-store.test.ts::private_document_store::deepIngestOfRestrictedSourceGoesThroughStore
  Scenario: a deep ingest of a source that is not open goes through the private store
    When an owner asks for a located passage of a restricted source to be ingested deeply
    Then the recorded summary names the private store and the located pages, not the public library
