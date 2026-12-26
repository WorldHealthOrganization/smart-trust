Feature: a Contents list in the document page

  A document page lists its chapters and their sections under its title, each
  linking to its anchor, so a reader who never opens the side panel (on a
  phone it is folded away) still sees what the document holds.

  @test:scripts/document-contents.test.ts::contentsList::chaptersAndSectionsLinked
  Scenario: chapters and their sections are listed and linked
    When a page has two anchored chapters, the first with one section
    Then the Contents list links both chapters and nests the section under the first

  @test:scripts/document-contents.test.ts::contentsList::notAHeading
  Scenario: the Contents title is not a heading
    When the Contents list is written
    Then it holds no h1–h6, so the side panel and the lazy page's folding do not count it as a chapter

  @test:scripts/document-contents.test.ts::contentsList::ownContentsKept
  Scenario: a document with a Contents heading of its own gets no second one
    When the page already has a "Table of contents" heading
    Then no Contents list is added

  @test:scripts/document-contents.test.ts::contentsList::cardFoldsOpen
  Scenario: the Contents card folds
    When the Contents list is written
    Then it is a details element, open when the page loads, closed by its "Contents" title

  @test:scripts/document-contents.test.ts::contentsList::inlineMathKept
  Scenario: a heading's inline math is set in the Contents card
    When a section heading holds inline math
    Then its Contents row keeps the math element KaTeX renders, and drops every other tag

  @test:scripts/document-contents.test.ts::contentsList::oneChapterNone
  Scenario: a one-chapter document gets no Contents list
    When the page has a single anchored chapter
    Then no Contents list is added

  @test:scripts/document-contents.test.ts::contentsList_figures_and_tables::figuresAndTablesListed
  Scenario: numbered figures and tables are listed by caption
    When a page has a numbered figure and a numbered table
    Then the Contents list has a Figures list and a Tables list, each folded under its title with its count, each item linking to its block

  @test:scripts/document-contents.test.ts::contentsList::indicesListedAfterTablesOpen
  Scenario: the folio's back-matter indices are listed after the figures and tables
    When the build names indices, such as a bibliography page and a glossary section
    Then the Contents card ends with an open "Indices" list linking each, marked for the rail to read
    And an index anchored on a section the document does not hold is left off

  @test:scripts/document-contents.test.ts::contentsList::indexArgument
  Scenario: an index is given as label=href, and a script link is refused
    When an index argument has no label, no href, or a scheme other than http(s)
    Then it is refused rather than written into the page
