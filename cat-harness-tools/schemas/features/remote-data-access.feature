# folio-remote-access/v1 in schemas/library/remote-data-access: the record of a fetch from a remote authority.
# Each Scenario names the test that executes it.
Feature: Remote data access record

  @test:schemas/remote-data-access.test.ts::remote_data_access_record::accepts_a_package-distribution_sqlite_access
  Scenario: A sqlite source fetched from a package distribution is accepted
    Given a record naming the PDG, transport "package-distribution", its PyPI route, a sqlite format and an SQL selection of 936 rows
    When it is parsed
    Then it passes

  @test:schemas/remote-data-access.test.ts::remote_data_access_record::refuses_a_mirror_with_no_route
  Scenario: A non-direct transport without a route is refused
    Given the same record with no "via"
    When it is parsed
    Then it fails

  @test:schemas/remote-data-access.test.ts::remote_data_access_record::refuses_an_unrecorded_date_with_no_reason
  Scenario: An unrecorded retrieval date must say why
    Given a record with "retrievedAt" null and no reason
    When it is parsed
    Then it fails

  @test:schemas/remote-data-access.test.ts::remote_data_access_record::refuses_a_check_that_did_not_run_but_carries_a_result
  Scenario: A check that did not run carries no result
    Given a check with "ran" false and a result "pass"
    When it is parsed
    Then it fails
