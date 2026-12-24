Feature: list the held documents that no block cites, those written in the folio's words first

  @test:scripts/library-uncited.test.ts::what_counts::threeWaysToCite
  Scenario: a citation in prose, in a manifest and in a Lean file all count
    Given a key in \cite, one in cites: [] and one on a Ref line
    Then each is a citation, and a key in plain brackets is not

  @test:scripts/library-uncited.test.ts::what_counts::folioVocabulary
  Scenario: the folio's words come from its titles, defines and notation tables
    Given two block titles, a defines entry, a notation table and some prose
    Then a word used twice in the first three is kept, and general words and prose are not

  @test:scripts/library-uncited.test.ts::the_order::rareWordsOfTheFolioFirst
  Scenario: a document with the folio's rarer words comes first
    Given documents with a rare folio word, a common one and none
    When the uncited ones are ranked
    Then they come in that order, and the cited document is left out

  @test:scripts/library-uncited.test.ts::the_command::alternatesContainersAndDuplicates
  Scenario: another copy of a cited work is not uncited
    Given a cited work with a preprint as its alternate, an uncited one, a container, a marked duplicate and an entry held only by its result index
    When the command runs
    Then it lists the uncited one only, out of three documents

  @test:scripts/library-uncited.test.ts::the_command::badArguments
  Scenario: a missing directory or a list of no documents is refused
    When the command runs with a library that does not exist, or with --top 0
    Then it exits 2
