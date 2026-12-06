# scripts/staging-index.ts writes branches/index.jsonld and branches/index.html:
# the list of live feature builds, read from each preview's staging-preview
# record, that the main site's landing links. Each Scenario names its test.
Feature: The feature-builds list

  @test:scripts/tests/sdlc/staging-index.test.ts::staging-index::liveNewestFirst:_live_previews_are_listed_newest_first;_retired_and_unparseable_ones_are_not
  Scenario: Only live previews are listed, newest first
    Given previews "old" and "new", a retired "gone" and an unparseable "broken"
    When the index is written
    Then it lists "new" then "old"
    And the unparseable record is reported

  @test:scripts/tests/sdlc/staging-index.test.ts::staging-index::jsonldTyped:_the_index_is_JSON-LD_and_each_node_is_a_preview_graph_pointing_at_its_record
  Scenario: The index is a JSON-LD graph of preview nodes
    When the index is written
    Then each node is typed PreviewGraph and derives from its staging-preview record

  @test:scripts/tests/sdlc/staging-index.test.ts::staging-index::pageWithoutScript:_the_page_lists_the_builds_as_HTML_and_loads_the_index_on_open
  Scenario: The page lists builds without script and refreshes from the index
    When the page is written with a repository URL
    Then it links each live build and its pull request
    And it fetches index.jsonld on load

  @test:scripts/tests/sdlc/staging-index.test.ts::staging-index::emptySaysSo:_with_no_live_preview_the_page_says_so
  Scenario: No live preview
    Given no records
    Then the page says no feature builds are live
