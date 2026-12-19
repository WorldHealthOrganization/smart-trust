Feature: a layer's glossary page split by the first letter of the label
  Owner, 2026-12-14 (card "Split by first letter", folio-assistant-core#978):
  a layer's authored page that would outgrow its budget is split into fixed
  letter ranges, and the layer's URL becomes a landing page linking its parts.

  @test:scripts/glossary-layer-split.test.ts::a_layer_page_split_by_first_letter::splitsOnlyPastTheThreshold
  Scenario: only a layer with more A–Z terms than the threshold is split
    Given one layer one term over the threshold and one at it
    When the page keys are listed
    Then the first has one page per letter range and the second has none

  @test:scripts/glossary-layer-split.test.ts::a_layer_page_split_by_first_letter::landingLinksPartsAndHoldsNoTerm
  Scenario: the layer's own page links its parts and holds none of their terms
    When the split layer's page is rendered
    Then it has children, links each part, and lists no A–Z term

  @test:scripts/glossary-layer-split.test.ts::a_layer_page_split_by_first_letter::eachPartHoldsItsRange
  Scenario: each part holds the terms of its letter range
    When two parts are rendered
    Then each holds the terms whose label starts in its range, under the layer's page

  @test:scripts/glossary-layer-split.test.ts::a_layer_page_split_by_first_letter::linksAcrossPartsNameThePage
  Scenario: a link to a term on another part names that part's page
    When a term's row uses a term on another part, and its term page links its row
    Then each link names the part's page with the term's anchor
