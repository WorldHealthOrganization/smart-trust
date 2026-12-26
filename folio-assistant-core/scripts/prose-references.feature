Feature: find where a paper's prose names another part of the paper without a link

  @test:scripts/prose-references.test.ts::references_that_are_not_links::bareNumbers
  Scenario: a chapter, section, annex or author's note named in plain words is listed
    Given prose that says "Chapter 3", "Section 2.1", "Annex B" and "Author's Note"
    When its references are checked
    Then each is listed with its line

  @test:scripts/prose-references.test.ts::references_that_are_not_links::numberAsLinkText
  Scenario: a link that says only a number is listed, because the numbers move
    Given a link that reads "Chapter 3", and one that names the chapter
    Then only the first is listed

  @test:scripts/prose-references.test.ts::references_that_are_not_links::anotherWork
  Scenario: a chapter or section of a cited work is not listed
    Given "Chapter 1" after an author's name or a citation, on the same line or the one above
    Then nothing is listed

  @test:scripts/prose-references.test.ts::references_that_are_not_links::codeAndFormulas
  Scenario: code, formulas and comments are not prose
    Given "Chapter 3" in code, in a formula and in a comment
    Then none of them is listed, and the line numbers after them are right

  @test:scripts/prose-references.test.ts::terms_used_before_they_are_introduced::listsTheMention
  Scenario: a term used before its definition is listed once for each block
    Given a block that says "Contact fields" and comes before the definition of the contact field
    Then the first use is listed, with the definition and how many blocks later it comes

  @test:scripts/prose-references.test.ts::terms_used_before_they_are_introduced::linkedOrDeclared
  Scenario: a block that links, marks or declares the definition is not listed
    Given a block that uses the term and links the definition, marks the term, or lists the definition in uses
    Then nothing is listed

  @test:scripts/prose-references.test.ts::terms_used_before_they_are_introduced::partOfALongerWord
  Scenario: part of a longer word is not a use of the term
    Given prose with "non-contact field" and "contact field-theory"
    Then nothing is listed

  @test:scripts/prose-references.test.ts::terms_used_before_they_are_introduced::formulaBeforeTheTerm
  Scenario: a term that begins with a formula is found by the words after it
    Given a definition titled "The $q$-dimension layer"
    Then "$q$-dimension layer" is a use of it, and "dimension layer" is not

  @test:scripts/prose-references.test.ts::terms_used_before_they_are_introduced::afterTheIntroduction
  Scenario: a term used after its definition is counted and not listed
    Given a block that uses the term and comes after its definition
    Then nothing is listed, and one later mention is counted

  @test:scripts/prose-references.test.ts::terms_used_before_they_are_introduced::previewAndLookup
  Scenario: an introduction may look ahead, and a glossary introduces nothing
    Given a mention in a preview chapter, one in the opening of the defining chapter, and a term defined in a lookup chapter
    Then nothing is listed

  @test:scripts/prose-references.test.ts::terms_used_before_they_are_introduced::introducedTwice
  Scenario: a term that two blocks introduce is left out
    Given two blocks that both introduce the term
    Then no term is looked for

  @test:scripts/prose-references.test.ts::terms_used_before_they_are_introduced::whatIsATerm
  Scenario: a term is two to five words of a title
    Given titles with an article, a formula, a single word and six words
    Then the article, the formula and the joining word before it are dropped, and titles that are too short or too long give no term

  @test:scripts/prose-references.test.ts::the_command::readsBlocksInManifestOrder
  Scenario: the blocks that the manifests name are read in order, subsections too
    Given a paper with a section, a subsection, a chapter that is not written and a file that no manifest names
    When the command runs
    Then it lists the unlinked chapter and the early term, and nothing from the unnamed file

  @test:scripts/prose-references.test.ts::the_command::checkSkipAndErrors
  Scenario: the check fails when something is listed
    When the command runs with --check
    Then it exits 1, or 0 when the only block with a finding is skipped
    And without a paper, with a missing paper or with an unknown audit it exits 2
