Feature: read the held library again for a new question

  @test:scripts/library-question-scan.test.ts::the_words_compared::singularAndHyphenated
  Scenario: words are compared in the singular, and a hyphenated word also by its parts
    When the words of "Studies of the viruses, boxes and well-being" are read
    Then they are singular, without the common words, and well-being also gives well and being

  @test:scripts/library-question-scan.test.ts::the_corpus::kindsAndTitles
  Scenario: every hit says how much of the work is held
    Given a document with sections, one held by its result index, and a reference with no copy
    When the corpus is read
    Then their kinds are full, referenced and reference
    And a title that is only an identifier is replaced by the brief of the index
    And a document that says nothing about itself is left out

  @test:scripts/library-question-scan.test.ts::the_corpus::readsDescriptionsOnly
  Scenario: what the library says about a document is read, not its body
    When the corpus is read
    Then the note of the reference that names a document counts for that document
    And its section text, the name of who drafted the narrative, and empty fields do not

  @test:scripts/library-question-scan.test.ts::ranking::moreWordsFoundFirst
  Scenario: a document that has more of the question's words comes first
    When "measles outbreak" is asked
    Then the document with both words comes before the one with one
    And a question about nothing held has no hit

  @test:scripts/library-question-scan.test.ts::ranking::questionsFile
  Scenario: a file can hold many questions, each with a label
    When a questions file with a comment, a labelled line and a plain line is read
    Then it gives two questions

  @test:scripts/library-question-scan.test.ts::the_command::noHitIsAnAnswer
  Scenario: nothing on point is an answer
    When a question about nothing held is asked
    Then the command says that nothing held is on point, and exits 0

  @test:scripts/library-question-scan.test.ts::the_command::refusesNothingToRead
  Scenario: no question, or no library, is refused
    When the command runs with no question, or over directories that do not exist
    Then it exits 2
