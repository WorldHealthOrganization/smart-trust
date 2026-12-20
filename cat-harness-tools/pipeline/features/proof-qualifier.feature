# pipeline/proof-qualifier.ts says on a proof's heading whether its Markdown is only a sketch and
# whether the result has a full Lean formalization (owner, 2026-12-18). Each Scenario names the test that executes it.
Feature: Proof (sketch) and Proof (Lean verified) headings

  @test:pipeline/proof-qualifier.test.ts::proofQualifier::Lean_verified_means_built_sorry-free
  Scenario: Lean verified means built sorry-free
    Then a Lean reference with validation "leanok" or sorryFree true is verified
    And validated, axioms_only, stub, not_checked and a missing reference are not

  @test:pipeline/proof-qualifier.test.ts::proofQualifier::a_proof_is_qualified_by_its_sketch_flag_and_by_its_own_or_its_result's_Lean
  Scenario: A proof is qualified by its sketch flag and by its own or its result's Lean
    Given a theorem thm:ok built sorry-free and a theorem thm:stub that is a stub
    Then a proof of thm:ok is "Lean verified" and a sketch proof of thm:stub is "sketch"
    And a sketch proof with its own sorry-free Lean is both, headed "Proof (sketch; Lean verified)"
    And a proof with no lookup, and any block that is not a proof, carries no qualifier

  @test:pipeline/proof-qualifier.test.ts::proofQualifier::the_Markdown_and_LaTeX_renders_print_the_qualified_heading
  Scenario: The Markdown and LaTeX renders print the qualified heading
    When a section holding both theorems and their proofs is rendered to Markdown
    Then the proofs are headed "Proof (Lean verified)" and "Proof (sketch)"
    And in LaTeX a sketch proof opens \begin{proof}[{Proof (sketch): <title>}]
    And an unqualified proof opens \begin{proof} as before
