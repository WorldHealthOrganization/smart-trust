# Trusted Data Observatory datasets, empirical results from papers, and
# multi-kind content source node overlays.
Feature: Trusted Data Observatory protocols, empirical paper references, and KG source overlays

  @test:schemas/trusted-observatory-and-empirical-overlays.test.ts::trusted_data_observatory,_empirical_paper_results,_and_multi-kind_source_overlays::every_reference_is_associated_to_a_KG_node_kind_and_strips_overlay_metadata_from_CSL_export
  Scenario: Every reference resolves its KG node kind while CSL export stays pure CSL-JSON
    Given bibliographic and dataset reference nodes carrying nodeKind and overlaidNodeKinds
    When referenceNodeKind and toCslItem run
    Then each reference resolves its KG node kind and CSL export drops KG-only fields

  @test:schemas/trusted-observatory-and-empirical-overlays.test.ts::trusted_data_observatory,_empirical_paper_results,_and_multi-kind_source_overlays::multiple_KG_node_kinds_overlay_cleanly_onto_the_same_content_source_node_with_Dublin_Core_and_biblio_intact
  Scenario: Multiple extracted KG node kinds overlay onto a single library source node
    Given a source node with Dublin Core, bibliographic key, and observatory, empirical, and statement overlays
    When allNodeKindsOnSource and overlaysToJsonLd run
    Then all overlaid node kinds and Dublin Core / bibliographic provenance edges are preserved on the single source node

  @test:schemas/trusted-observatory-and-empirical-overlays.test.ts::trusted_data_observatory,_empirical_paper_results,_and_multi-kind_source_overlays::trusted_data_observatory_protocol_enforces_exact_strings,_acquisition_provenance,_and_exact-null_uncertainty
  Scenario: Trusted Data Observatory datasets validate exact string records and reject numeric uncertainty on exact constants
    Given a WHO GHO and metrological observatory dataset with exact string values and SHA-256 fixity
    When ObservatoryDatasetSchema parses valid and invalid exact records
    Then valid indicator and exact records resolve cleanly and numeric uncertainty on an exact constant is rejected

  @test:schemas/trusted-observatory-and-empirical-overlays.test.ts::trusted_data_observatory,_empirical_paper_results,_and_multi-kind_source_overlays::empirical_paper_results_format_canonical_addresses_and_flag_uncited_empirical_references
  Scenario: Empirical paper measurements carry canonical Liquid addresses and require matching bibliographic citations
    Given an empirical results overlay on an ingested paper
    When prose references an empirical value with and without citing the paper
    Then uncited empirical addresses are flagged and cited ones pass
