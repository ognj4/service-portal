import { describe, expect, it } from "vitest";
import {
  applyMapping,
  checkRow,
  duplicateFiles,
  languagesFromFileName,
  parseLanguages,
  parseMapping,
  parseProductRefs,
  productsFromFileName,
  suggestRow,
  typeFromFileName,
  versionFromFileName,
  type CatalogProduct,
} from "./bulk";

const products: CatalogProduct[] = [
  { id: "p1", articleNumber: "052345", modelDesignation: "VTB 850", name: "Cultivator", revisions: [{ id: "r1", label: "2022+" }] },
  { id: "p2", articleNumber: "052346", modelDesignation: "VTB 850 E", name: "Cultivator E", revisions: [] },
  { id: "p3", articleNumber: "X1", modelDesignation: "S", name: "Short", revisions: [] },
];
const types = [
  { id: "t-owner", name: "Owner manual" },
  { id: "t-service", name: "Service manual" },
  { id: "t-parts", name: "Spare parts list" },
];

describe("suggestions from the file name", () => {
  it("finds products by model designation or article number as whole words", () => {
    expect(productsFromFileName("VTB_850_uputstvo_SR_EN.pdf", products).map((p) => p.id)).toEqual(["p1"]);
    expect(productsFromFileName("vtb850e-service.pdf", products).map((p) => p.id)).toEqual(["p2"]);
    expect(productsFromFileName("VTB8500 S.pdf", products).map((p) => p.id)).toEqual([]);
    expect(productsFromFileName("VTB-850-E service.pdf", products).map((p) => p.id)).toEqual(["p1", "p2"]);
    expect(productsFromFileName("052346 parts.pdf", products).map((p) => p.id)).toEqual(["p2"]);
  });

  it("guesses type, languages and version", () => {
    expect(typeFromFileName("VTB 850 servisno uputstvo.pdf", types)).toBe("t-service");
    expect(typeFromFileName("VTB 850 rezervni delovi.pdf", types)).toBe("t-parts");
    expect(typeFromFileName("VTB 850 manual.pdf", types)).toBe("t-owner");
    expect(typeFromFileName("VTB 850 uputstvo.pdf", types)).toBe("t-owner");
    expect(typeFromFileName("VTB 850.pdf", types)).toBeNull();
    expect(languagesFromFileName("manual_SR-en_x.pdf")).toEqual(["sr", "en"]);
    expect(languagesFromFileName("CS 1 manual EN.pdf", ["CS 1"])).toEqual(["en"]);
    expect(versionFromFileName("manual_v1.2.pdf")).toBe("1.2");
    expect(versionFromFileName("manual rev3.pdf")).toBe("3");
    expect(versionFromFileName("manual.pdf")).toBe("1.0");
  });

  it("builds a whole row", () => {
    expect(suggestRow({ name: "VTB_850_Owner_manual_EN.pdf", sha256: "h" }, products, types)).toMatchObject({
      title: "VTB 850 Owner manual EN",
      typeId: "t-owner",
      languages: "en",
      products: "052345",
      versionLabel: "1.0",
    });
  });
});

describe("mapping table", () => {
  it("reads rows by file name and overrides the suggestion", () => {
    const { byFile, issues } = parseMapping([
      { row: 1, cells: ["Naziv fajla", "Vrsta", "Uređaji", "Jezici"] },
      { row: 2, cells: ["A.pdf", "Service manual", "052345 @ 2022+", "sr"] },
      { row: 3, cells: ["a.PDF", "", "", ""] },
    ]);
    expect(issues).toEqual(["Row 3: a.PDF is already in the table."]);
    const row = suggestRow({ name: "a.pdf", sha256: "h" }, products, types);
    expect(applyMapping(row, byFile.get("a.pdf"), types).row).toMatchObject({ typeId: "t-service", products: "052345 @ 2022+", languages: "sr" });
  });
});

describe("checkRow", () => {
  const ctx = {
    typeIds: new Set(types.map((t) => t.id)),
    productsByArticle: new Map(products.map((p) => [p.articleNumber, p])),
    existingFiles: new Map([["dup", "Old manual"]]),
  };
  const row = { fileName: "a.pdf", sha256: "x", title: "A", typeId: "t-owner", languages: "en", products: "052345 @ 2022+", versionLabel: "1.0", issueDate: "", market: "", description: "" };

  it("accepts a valid row and lists targets", () => {
    expect(checkRow(row, ctx)).toEqual({ errors: [], warnings: [], targets: ["Cultivator (052345), rev. 2022+"] });
  });

  it("reports errors and warnings", () => {
    const result = checkRow({ ...row, sha256: "dup", typeId: "", languages: "xx", products: "999, 052346 @ A", issueDate: "2024-1-1" }, ctx);
    expect(result.errors).toEqual([
      "Select a document type.",
      "Issue date must be YYYY-MM-DD.",
      "Unknown language: xx.",
      "Product 999 not found.",
      'Cultivator E has no revision "A".',
    ]);
    expect(result.warnings).toEqual(['The same file is already in the portal: "Old manual".']);
  });

  it("parses products, languages and duplicate files", () => {
    expect(parseProductRefs("A; B @ 2022+\nC")).toEqual([
      { articleNumber: "A", revisionLabel: null },
      { articleNumber: "B", revisionLabel: "2022+" },
      { articleNumber: "C", revisionLabel: null },
    ]);
    expect(parseLanguages("English, sr SR")).toEqual({ codes: ["en", "sr"], unknown: [] });
    expect(duplicateFiles([{ fileName: "a", sha256: "1" }, { fileName: "b", sha256: "1" }])).toEqual(new Map([["b", "a"]]));
  });
});
