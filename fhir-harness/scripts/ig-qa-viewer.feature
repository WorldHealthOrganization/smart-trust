Feature: An IG site's QA in the integrated QA viewer, beside the Publisher-layout qa.html

  @test:scripts/ig-qa-viewer.test.ts::ig-qa-viewer::keepsThePublishersSeverityAndGroupsByKindOfProblem
  Scenario: each Publisher message keeps its severity and is grouped by the kind of problem
    Given the Publisher's messages, with a build message, an invariant, a business rule and a terminology hint
    When they are laid out for the integrated viewer
    Then error, warning and information read as failure, warning and suggestion
    And they fall in the IG build, Invariants, Business rules and Terminology groups, an invariant titled by its key and resource

  @test:scripts/ig-qa-viewer.test.ts::ig-qa-viewer::eachFindingSaysWhereAndLinksItsSourceItsPageAndQaHtml
  Scenario: each finding says where it is and links what fixing it needs
    Given a message on a tracked input file at a line and column
    When it is laid out
    Then it names the file, line, column and FHIRPath, links the source at that line, its edit view and its artifact page
    And it links the Publisher-layout qa.html, as the page does, and the content review's open findings are listed too

  @test:scripts/ig-qa-viewer.test.ts::ig-qa-viewer::writesThePageBesideQaHtmlWhenTheRendererIsThere
  Scenario: the page is written beside qa.html only when the shared renderer is in the checkout
    Given a site directory
    When the viewer is published
    Then qa-viewer.html holds the messages by file with a link to qa.html, or nothing is written when the renderer is absent
