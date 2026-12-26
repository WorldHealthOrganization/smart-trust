# schemas/formal-ref.test.ts checks how a content layer hands a folio's source packages to
# the formalism layer that is installed. Each Scenario names the test that executes it.
Feature: Formal packages through the injection point

  @test:schemas/formal-ref.test.ts::a_folio's_formal_packages::a_layer_that_keeps_no_list_refuses_one,_and_says_so
  Scenario: A layer that keeps no list refuses one
    Given an installed layer that keeps no package list
    When a folio's packages are handed over
    Then the answer is no, and the packages read as not declared

  @test:schemas/formal-ref.test.ts::a_folio's_formal_packages::a_layer_that_keeps_a_list_is_handed_the_folio's_records_unread
  Scenario: A layer that keeps a list is handed the folio's records unread
    Given an installed layer that keeps a package list
    When a folio's packages are handed over
    Then the layer holds the same records, and the packages read as declared

  @test:schemas/formal-ref.test.ts::a_folio's_formal_packages::an_empty_list_is_declared,_not_missing
  Scenario: An empty list is declared, not missing
    Given an installed layer that keeps a package list
    When a folio hands over an empty list
    Then the packages read as declared
