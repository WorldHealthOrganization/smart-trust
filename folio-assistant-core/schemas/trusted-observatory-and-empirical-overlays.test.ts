import { describe, expect, test } from "bun:test";
import { ReferenceNodeSchema, referenceNodeKind, toCslItem } from "./reference.ts";
import {
  KindBoundReferenceSchema,
  SourceNodeOverlayManifestSchema,
  allNodeKindsOnSource,
  overlaysToJsonLd,
} from "./source-node-overlays.ts";
import {
  ObservatoryDatasetSchema,
  observatorySlugFor,
  resolveObservatoryValue,
} from "./trusted-data-observatory.ts";
import {
  EmpiricalResultsNodeSchema,
  extractEmpiricalAddresses,
  findUncitedEmpiricalAddresses,
  formatEmpiricalAddress,
} from "./empirical-result.ts";

describe("trusted data observatory, empirical paper results, and multi-kind source overlays", () => {
  test("every reference is associated to a KG node kind and strips overlay metadata from CSL export", () => {
    const ref = ReferenceNodeSchema.parse({
      $schema: "folio-reference/v1",
      id: "pdg2024",
      type: "article-journal",
      title: "Review of Particle Physics",
      heldAt: "library/pdg2024",
      overlaidNodeKinds: ["empirical-results", "observatory-datasets"],
    });
    expect(referenceNodeKind(ref)).toBe("references");
    const explicit = ReferenceNodeSchema.parse({
      $schema: "folio-reference/v1",
      id: "who-gho-2024",
      type: "dataset",
      title: "WHO Global Health Observatory",
      nodeKind: "observatory-datasets",
    });
    expect(referenceNodeKind(explicit)).toBe("observatory-datasets");
    const csl = toCslItem(ref);
    expect("nodeKind" in csl).toBe(false);
    expect("overlaidNodeKinds" in csl).toBe(false);

    const bound = KindBoundReferenceSchema.parse({
      target: "library/pdg2024",
      nodeKind: "empirical-results",
      family: "folio-empirical-results/v1",
      locator: "muon-mass",
    });
    expect(bound.nodeKind).toBe("empirical-results");
  });

  test("multiple KG node kinds overlay cleanly onto the same content source node with Dublin Core and biblio intact", () => {
    const manifest = SourceNodeOverlayManifestSchema.parse({
      $schema: "folio-source-overlays/v1",
      sourceNodeId: "library/who-immunization-2024",
      baseNodeKind: "library",
      dublinCoreRef: "dublin-core.jsonld",
      referenceKey: "who-immunization-2024",
      overlays: [
        {
          nodeKind: "observatory-datasets",
          family: "folio-observatory-dataset/v1",
          artifactPath: "observatory-dataset.json",
          recordCount: 12,
        },
        {
          nodeKind: "empirical-results",
          family: "folio-empirical-results/v1",
          artifactPath: "empirical-results.json",
          recordCount: 4,
        },
        {
          nodeKind: "extracted-statements",
          family: "folio-extracted-statements/v1",
          artifactPath: "statements.json",
          recordCount: 19,
        },
      ],
    });
    expect(allNodeKindsOnSource(manifest)).toEqual([
      "library",
      "references",
      "observatory-datasets",
      "empirical-results",
      "extracted-statements",
    ]);
    const jsonld = overlaysToJsonLd(manifest);
    expect(jsonld["dcterms:conformsTo"]).toBe("library/who-immunization-2024/dublin-core.jsonld");
    expect(jsonld["dcterms:bibliographicCitation"]).toBe("references/who-immunization-2024");
  });

  test("trusted data observatory protocol enforces exact strings, acquisition provenance, and exact-null uncertainty", () => {
    const slug = observatorySlugFor("DTP3 immunization coverage", { iso3: "KEN", year: "2023" });
    expect(slug).toBe("dtp3-immunization-coverage-iso3-ken-year-2023");

    const ds = ObservatoryDatasetSchema.parse({
      $schema: "folio-observatory-dataset/v1",
      id: "who-gho-2024",
      observatory: {
        id: "who-gho",
        title: "WHO Global Health Observatory",
        publisher: "World Health Organization",
        canonicalUrl: "https://www.who.int/data/gho",
        protocol: "odata",
        trustTier: "intergovernmental",
      },
      provenance: {
        edition: "2024-10",
        primaryUrl: "https://ghoapi.azureedge.net/api/WHS4_100",
        obtainedFrom: "WHO GHO OData snapshot WHS4_100-2024-10.json",
        retrievedAt: "2026-11-28",
        sha256: "a".repeat(64),
        dublinCoreRef: "dublin-core.jsonld",
        referenceKey: "who-gho-2024",
        licenceStatus: "open",
        licenceNote: "CC BY-NC-SA 3.0 IGO",
      },
      records: [
        {
          slug,
          indicatorName: "DTP3 immunization coverage",
          value: "93.4",
          unit: "%",
          interval: { lower: "91.0", upper: "95.2", level: "95% CI" },
          dimensions: { iso3: "KEN", year: "2023" },
        },
        {
          slug: "speed-of-light-in-vacuum",
          indicatorName: "speed of light in vacuum",
          value: "299792458",
          unit: "m s^-1",
          exact: true,
          uncertainty: null,
        },
      ],
    });
    expect(resolveObservatoryValue(ds, slug)).toBe("93.4");
    expect(resolveObservatoryValue(ds, slug, "edition")).toBe("2024-10");

    expect(() =>
      ObservatoryDatasetSchema.parse({
        ...ds,
        records: [
          {
            slug: "bad-exact",
            indicatorName: "bad exact",
            value: "1",
            exact: true,
            uncertainty: "0.0",
          },
        ],
      }),
    ).toThrow();
  });

  test("empirical paper results format canonical addresses and flag uncited empirical references", () => {
    const node = EmpiricalResultsNodeSchema.parse({
      $schema: "folio-empirical-results/v1",
      referenceKey: "wang-ame2020",
      libraryId: "wang-ame2020",
      dublinCoreRef: "dublin-core.jsonld",
      results: [
        {
          slug: "deuteron-binding-energy",
          observable: "Deuteron binding energy B(2H)",
          value: "2.224566",
          unit: "MeV",
          uncertainty: { combined: "0.000002", statistical: "0.000002", systematic: null },
          sourceLocator: { page: 18, locator: "Table I, Z=1, N=1" },
        },
      ],
    });
    expect(node.nodeKind).toBe("empirical-results");
    const addr = formatEmpiricalAddress("qou", "wang-ame2020", "deuteron-binding-energy");
    expect(addr).toBe("qou.library.wang-ame2020.empirical.deuteron-binding-energy");

    const uncitedMd = `Measured $B({}^2\\mathrm{H}) = {{ ${addr} }}$ MeV.`;
    expect(extractEmpiricalAddresses(uncitedMd)).toHaveLength(1);
    expect(findUncitedEmpiricalAddresses(uncitedMd)).toHaveLength(1);
    expect(findUncitedEmpiricalAddresses(`${uncitedMd} \\cite{wang-ame2020}`)).toEqual([]);
  });
});
