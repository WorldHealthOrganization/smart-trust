Feature: The page → section map of a re-split library entry
  # Owner, 2026-11-15 (card: "Keep page→section map"). Each Scenario names the test that executes it.

  @test:scripts/tests/library/section-map.test.ts::the_page_→_section_map::each_old_page_maps_to_the_new_sections_covering_it,_a_boundary_page_to_both
  Scenario: Old pages map to the sections that cover them
    When a page-split entry is re-split by its headings
    Then each old page section maps to every new section whose page range covers it, with its prose block

  @test:scripts/tests/library/section-map.test.ts::the_page_→_section_map::old_sentences_map_to_the_new_sentence_with_the_same_text;_a_running_head_or_a_page_break_gives_a_part_match
  Scenario: Old sentences map by their text
    When an old page sentence has the same normalised text as a sentence of a covering section
    Then its pN:sM maps to that section and sentence; a sentence holding or held by one maps as a part match

  @test:scripts/tests/library/section-map.test.ts::the_page_→_section_map::a_sentence_with_no_matching_text_is_counted,_never_placed_by_position
  Scenario: An unmatched sentence is counted, not guessed
    When no covering section holds an old sentence's text
    Then it is counted as unmatched and given no position

  @test:scripts/tests/library/section-map.test.ts::the_page_→_section_map::the_resolver_answers_a_sentence,_a_page,_an_old_block,_and_nothing_for_what_it_does_not_know
  Scenario: Resolving an old citation
    When a reader resolves pN:sM, page-NNN, pN or an old prose-page block
    Then it gets the new section and sentence, or the sections covering the page, and nothing for an id the map does not know

  @test:scripts/tests/library/section-map.test.ts::the_page_→_section_map::sentences_are_split_as_l1-coverage_splits_them,_so_pN:sM_names_the_same_sentence
  Scenario: Sentence numbering is l1-coverage's
    When a page's text is split into sentences
    Then the boundaries are the ones l1-coverage uses for its pN:sM locations

  @test:scripts/tests/library/section-map.test.ts::the_page_→_section_map::promotion_writes_the_map_only_when_a_page_split_becomes_a_heading_split
  Scenario: Promotion writes the map
    When an entry filed as a page split is promoted with a heading split
    Then section-map.json is written into the staged entry, and nothing is written when either split is otherwise
