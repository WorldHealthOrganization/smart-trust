Feature: the repository's own pages, and the README that mirrors the landing

  @test:scripts/standard-pages.test.ts::standardFiles::presentFilesFound
  Scenario: present standard files are found, absent ones are not
    When a repository holds CONTRIBUTING.md, LICENSE and .github/SECURITY.md
    Then exactly those three are found, each with a page under about/

  @test:scripts/standard-pages.test.ts::standardFiles::noneNoSection
  Scenario: no standard file, no section
    When a repository holds no standard file
    Then the landing has no "About this repository" section

  @test:scripts/standard-pages.test.ts::standard page::pageHasChrome
  Scenario: a rendered page links back to its source
    When a standard Markdown file is rendered
    Then its page carries edit, source and feedback links to the file, and its relative links resolve

  @test:scripts/standard-pages.test.ts::standard page::plainTextPre
  Scenario: a file that is not Markdown is shown as text
    When LICENSE has no extension
    Then it is shown escaped in a pre block

  @test:scripts/standard-pages.test.ts::standard page::absoluteLinksKept
  Scenario: absolute links and anchors are left alone
    When a page holds an absolute link and an anchor
    Then neither is rewritten

  @test:scripts/standard-pages.test.ts::landing::mainLinksFeatureBuilds
  Scenario: main's landing links the feature builds, not the review page
    When the build type is full
    Then the landing links the feature builds and not "What changed from main"

  @test:scripts/standard-pages.test.ts::landing::previewLinksReview
  Scenario: a feature build links what changed from main
    When the build type is preview
    Then the landing links the review page

  @test:scripts/standard-pages.test.ts::landing::preambleChrome
  Scenario: the preamble points at INDEX.md through the chrome, not prose
    When INDEX.md exists
    Then the landing carries an edit link to INDEX.md

  @test:scripts/standard-pages.test.ts::landing::preambleLinksRebased
  Scenario: INDEX.md's relative links work on the site
    When INDEX.md links a standard file and another repository file
    Then the first goes to its page and the second to GitHub

  @test:scripts/standard-pages.test.ts::README::readmeMirrorsLanding
  Scenario: README.md is the landing in Markdown
    When README.md is generated
    Then it carries the banner, the INDEX.md text, the documents and the standard files

  @test:scripts/standard-pages.test.ts::README::handWrittenFlagged
  Scenario: a hand-written README is flagged
    When README.md has no generated banner and INDEX.md exists
    Then the check reports it with the action that clears it

  @test:scripts/standard-pages.test.ts::README::staleFlaggedAtLine
  Scenario: a stale README names its first differing line
    When README.md differs from what INDEX.md generates
    Then the finding names that line

  @test:scripts/standard-pages.test.ts::README::currentClean
  Scenario: a current README is clean
    When README.md matches what INDEX.md generates
    Then there is no finding

  @test:scripts/standard-pages.test.ts::QA::sourcePointerFound
  Scenario: source-pointer prose is found
    When INDEX.md says in words that it is the file to edit
    Then the line is reported

  @test:scripts/standard-pages.test.ts::QA::siteMissingPageAndLink
  Scenario: a built site missing a standard page and its link
    When LICENSE is present and the site has neither its page nor a link
    Then both are reported

  @test:scripts/standard-pages.test.ts::QA::siteComplete
  Scenario: a built site with the page and link is clean
    When the page and the landing link exist
    Then there is no finding

  @test:scripts/standard-pages.test.ts::README::linkTextEscaped:_backslashes_and_brackets_in_a_title_are_escaped_in_README_links
  Scenario: README link text is escaped
    Given a document titled with a backslash and brackets
    Then its README link escapes both
