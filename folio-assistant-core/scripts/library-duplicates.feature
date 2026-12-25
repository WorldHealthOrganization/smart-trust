Feature: propose pairs of library documents that hold the same work

  @test:scripts/library-duplicates.test.ts::what_is_proposed::sameTextInAnotherLayout
  Scenario: two copies of one paper in different layouts are proposed
    Given a preprint, its published version with 700 more words in front and other line breaks, and another paper
    When their text is compared
    Then the two copies are the only pair, with more than 0.7 of their text in common

  @test:scripts/library-duplicates.test.ts::what_is_proposed::sameOpeningOnly
  Scenario: two documents that begin alike and then differ are proposed for their opening
    Given two documents with the same first 20 words
    When their text is compared
    Then they are one pair, for their opening

  @test:scripts/library-duplicates.test.ts::what_is_proposed::notAPaperInsideABook
  Scenario: a paper inside a much longer book is not a copy of the book
    When a paper is compared with a book that is five times as long and holds it
    Then there is no pair

  @test:scripts/library-duplicates.test.ts::what_is_proposed::tooShortToCompare
  Scenario: a document with too little text is not compared
    When a note of 199 words is read
    Then there is nothing to compare

  @test:scripts/library-duplicates.test.ts::the_command::readsSectionsWithoutFrontMatter
  Scenario: the section text is compared, without front matter and without containers
    Given two copies of one paper, one with front matter, and a container with the same text
    When the command runs
    Then it compares two documents and proposes them
    And a library that does not exist, or a threshold of 0, exits 2
