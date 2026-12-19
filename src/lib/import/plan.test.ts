import { describe, expect, it } from "vitest";
import { detectKind, mapHeaders } from "./columns";
import { buildPlan, canApply, parseProductPartsSheet, parseSheets, productWebshopCodes, webshopColumnTarget, type Sheet, type Snapshot } from "./plan";

const sheet = (name: string, rows: string[][]): Sheet => ({ name, rows: rows.map((cells, i) => ({ row: i + 1, cells })) });

const tr = { nameEn: null, nameSl: null, descriptionEn: null, descriptionSl: null };
const cat = { description: null, ...tr, sortOrder: 0, status: "ACTIVE" as const };

const snapshot = (): Snapshot => ({
  brands: [
    {
      id: "b1",
      name: "Villager",
      slug: "villager",
      description: null,
      descriptionEn: null,
      descriptionSl: null,
      sortOrder: 0,
      status: "ACTIVE",
      categories: [
        { id: "c1", name: "Garden tools", slug: "garden-tools", parentId: null, ...cat },
        { id: "c2", name: "Cultivators", slug: "cultivators", parentId: "c1", ...cat },
        { id: "c3", name: "Power tools", slug: "power-tools", parentId: null, ...cat },
        { id: "c4", name: "Cultivators", slug: "cultivators-2", parentId: "c3", ...cat },
      ],
    },
  ],
  products: [
    {
      id: "p1",
      articleNumber: "100",
      name: "Cultivator",
      modelDesignation: "VTB 850",
      brandId: "b1",
      ...tr,
      description: null,
      oemDesignation: null,
      oemManufacturer: null,
      ean: null,
      lifecycleStatus: "ACTIVE",
      categoryLinks: [{ categoryId: "c2", isPrimary: true }],
      revisions: [{ id: "r1", label: "2022+" }],
      drawings: [
        { id: "d1", title: "Motor", titleEn: "Engine", titleSl: null },
        { id: "d2", title: "Kućište", titleEn: null, titleSl: null },
      ],
      parts: [
        { id: "pp1", partNumber: "A-1", revisionId: null, drawingId: null, position: "1", quantity: 1, notes: null, sortOrder: 0 },
        { id: "pp2", partNumber: "A-2", revisionId: null, drawingId: "d1", position: "2", quantity: 2, notes: null, sortOrder: 1 },
      ],
    },
  ],
  parts: [
    { id: "s1", partNumber: "A-1", name: "Screw", ...tr, description: null, oemPartNumber: null, oemManufacturer: null, status: "ACTIVE", replacedByNumber: null, supersessionNote: null, compatibleWith: "VTB 850" },
    { id: "s2", partNumber: "A-2", name: "Nut", ...tr, description: null, oemPartNumber: null, oemManufacturer: null, status: "ACTIVE", replacedByNumber: "A-1", supersessionNote: null, compatibleWith: null },
  ],
  supersessions: [["A-2", "A-1"]],
  webshops: [{ id: "w1", name: "Webshop SI" }],
  webshopLinks: [{ partNumber: "A-1", webshopId: "w1", articleCode: "SI-1", url: null, externalId: null }],
});

const plan = (sheets: Sheet[], replaceLists = false) => {
  const { parsed, issues } = parseSheets(sheets);
  const result = buildPlan(parsed, snapshot(), { replaceLists });
  result.issues.unshift(...issues);
  return result;
};

describe("columns", () => {
  it("maps RS, EN and SI part name columns and Compatible with", () => {
    expect(mapHeaders("parts", ["Name RS", "Name EN", "Naziv SI", "Compatible with", "Compatible products"])).toEqual([
      "name",
      "nameEn",
      "nameSl",
      "compatibleWith",
      null,
    ]);
    expect(mapHeaders("productParts", ["Part name", "Part name EN", "Naziv dela SI", "Kompatibilno sa"])).toEqual([
      "partName",
      "partNameEn",
      "partNameSl",
      "compatibleWith",
    ]);
  });

  it("maps Serbian and English headers", () => {
    expect(mapHeaders("productParts", ["Šifra artikla", "Pozicija", "Šifra dela", "Količina", "Something"])).toEqual([
      "articleNumber",
      "position",
      "partNumber",
      "quantity",
      null,
    ]);
  });

  it("recognizes a sheet by name or by columns", () => {
    expect(detectKind("Parts", [])).toBe("parts");
    expect(detectKind("export", ["Part number", "Webshop", "Code"])).toBe("webshopCodes");
    expect(detectKind("export", ["Article number", "Part number", "Qty"])).toBe("productParts");
    expect(detectKind("export", ["Foo"])).toBeNull();
  });
});

describe("buildPlan", () => {
  it("creates brands, categories with missing path levels, and products in them", () => {
    const result = plan([
      sheet("Products", [
        ["Article number", "Name", "Model designation", "Brand", "Category"],
        ["500", "Saw", "S 1", "Nova", "Power tools > Saws"],
      ]),
      sheet("Categories", [
        ["Brand", "Category", "Order"],
        ["Nova", "Power tools > Saws", "2"],
        ["Villager", "Garden tools > Cultivators", "5"],
        ["Villager", "Garden tools > Mowers > Petrol", ""],
        ["Villager", "Garden tools", ""],
      ]),
      sheet("Brands", [["Name", "Address"], ["Nova", ""], ["villager", ""]]),
    ]);
    expect(result.issues).toEqual([]);
    expect(result.operations.createBrands).toMatchObject([{ name: "Nova", slug: "nova", tempId: "new:brand:nova" }]);
    expect(result.operations.updateBrands).toEqual([{ id: "b1", data: { name: "villager" } }]);
    expect(result.operations.createCategories.map((c) => [c.name, c.slug, c.brandId, c.parentId, c.sortOrder])).toEqual([
      ["Power tools", "power-tools", "new:brand:nova", null, 0],
      ["Saws", "saws", "new:brand:nova", "new:category:new:brand:nova:power-tools", 2],
      ["Mowers", "mowers", "b1", "c1", 0],
      ["Petrol", "petrol", "b1", "new:category:b1:mowers", 0],
    ]);
    expect(result.operations.updateCategories).toEqual([{ id: "c2", data: { sortOrder: 5 } }]);
    expect(result.operations.createProducts[0]).toMatchObject({ brandId: "new:brand:nova", categoryId: "new:category:new:brand:nova:saws" });
    expect(result.sheets.map((s) => s.kind)).toEqual(["brands", "categories", "products"]);
  });

  it("imports EN and SI translations from their columns", () => {
    const result = plan([
      sheet("Categories", [
        ["Brand", "Category", "Naziv EN", "Name SI", "Opis_en"],
        ["Villager", "Garden tools > Hedge trimmers", "Hedge trimmers", "Škarje za živo mejo", "For hedges"],
        ["Villager", "Garden tools > Cultivators", "Cultivators", "", ""],
      ]),
      sheet("Parts", [
        ["Part number", "Name", "Name EN", "Description SL"],
        ["A-1", "", "Screw", "-"],
        ["B-1", "Opruga", "Spring", ""],
      ]),
    ]);
    expect(result.issues).toEqual([]);
    expect(result.operations.createCategories).toMatchObject([
      { name: "Hedge trimmers", nameEn: "Hedge trimmers", nameSl: "Škarje za živo mejo", descriptionEn: "For hedges", descriptionSl: null },
    ]);
    expect(result.operations.updateCategories).toEqual([{ id: "c2", data: { nameEn: "Cultivators" } }]);
    // "-" clears a translation that doesn't exist: no change.
    expect(result.operations.updateParts).toEqual([{ id: "s1", data: { nameEn: "Screw" } }]);
    expect(result.operations.createParts).toMatchObject([{ partNumber: "B-1", nameEn: "Spring", nameSl: null }]);
  });

  it("rejects a brand address that is taken and an unknown brand", () => {
    const result = plan([
      sheet("Brands", [["Name", "Address"], ["Villager Pro", "villager"]]),
      sheet("Categories", [["Brand", "Category"], ["Unknown", "X"]]),
    ]);
    expect(result.issues.map((i) => i.message)).toEqual([
      'Address "villager" is already used by brand Villager.',
      'Brand "Unknown" not found. Add it to the Brands sheet or the portal.',
    ]);
  });

  it("creates and updates products, resolving the category path", () => {
    const result = plan([
      sheet("Products", [
        ["Article number", "Name", "Model designation", "Brand", "Category", "EAN"],
        ["200", "Tiller", "VT 1", "villager", "Garden tools > Cultivators", ""],
        ["100", "Cultivator", "", "", "", "3830012345678"],
      ]),
    ]);
    expect(result.issues).toEqual([]);
    expect(result.operations.createProducts[0]).toMatchObject({ articleNumber: "200", categoryId: "c2", brandId: "b1" });
    expect(result.operations.updateProducts).toEqual([{ id: "p1", data: { ean: "3830012345678" }, primaryCategoryId: null }]);
    expect(canApply(result)).toBe(true);
  });

  it("reports an ambiguous category and missing required fields", () => {
    const result = plan([
      sheet("Products", [
        ["Article number", "Name", "Model designation", "Brand", "Category"],
        ["300", "Tiller", "", "Villager", "Cultivators"],
      ]),
    ]);
    const messages = result.issues.map((i) => i.message);
    expect(messages.some((m) => m.includes("exists more than once"))).toBe(true);
    expect(messages).toContain("Model designation is required for a new product.");
    expect(canApply(result)).toBe(false);
  });

  it("does not change anything for identical rows and clears with a dash", () => {
    const result = plan([
      sheet("Parts", [
        ["Part number", "Name", "Description", "Replaced by"],
        ["a-1", "Screw", "", ""],
        ["A-2", "Nut", "", "-"],
      ]),
    ]);
    expect(result.sheets[0]).toMatchObject({ unchanged: 1, update: 1 });
    expect(result.operations.setReplacements).toEqual([{ partNumber: "A-2", replacedByNumber: null }]);
  });

  it("sets Compatible with as text, keeps it for an empty cell and clears it with a dash", () => {
    const result = plan([
      sheet("Parts", [
        ["Part number", "Name RS", "Compatible with"],
        ["A-1", "", "VTB 850"],
        ["A-2", "", "VTB 850, old cultivator K-12"],
        ["B-1", "Belt", "K-12"],
        ["B-2", "Bolt", ""],
      ]),
    ]);
    expect(result.issues.filter((i) => i.level === "error")).toEqual([]);
    expect(result.operations.updateParts).toEqual([{ id: "s2", data: { compatibleWith: "VTB 850, old cultivator K-12" } }]);
    expect(result.operations.createParts).toMatchObject([
      { partNumber: "B-1", compatibleWith: "K-12" },
      { partNumber: "B-2", compatibleWith: null },
    ]);
    expect(result.sheets[0]).toMatchObject({ unchanged: 1, update: 1, create: 2 });

    const cleared = plan([sheet("Parts", [["Part number", "Kompatibilni uređaji"], ["A-1", "-"]])]);
    expect(cleared.operations.updateParts).toEqual([{ id: "s1", data: { compatibleWith: null } }]);
  });

  it("sets the part category by path or unique name, and clears it with a dash", () => {
    const categories: Snapshot["partCategories"] = [
      { id: "m", parentId: null, name: "Motorni", nameEn: "Petrol-powered", nameSl: null, sortOrder: 0, status: "ACTIVE" },
      { id: "mf", parentId: "m", name: "Filteri", nameEn: "Filters", nameSl: null, sortOrder: 0, status: "ACTIVE" },
      { id: "mfa", parentId: "mf", name: "Filteri vazduha", nameEn: "Air filters", nameSl: null, sortOrder: 0, status: "ACTIVE" },
      { id: "e", parentId: null, name: "Električni", nameEn: null, nameSl: null, sortOrder: 0, status: "ACTIVE" },
      { id: "ek", parentId: "e", name: "Kompresori", nameEn: null, nameSl: null, sortOrder: 0, status: "ACTIVE" },
      { id: "eka", parentId: "ek", name: "Filteri vazduha", nameEn: null, nameSl: null, sortOrder: 0, status: "ACTIVE" },
      { id: "ekv", parentId: "ek", name: "Ventili", nameEn: null, nameSl: null, sortOrder: 0, status: "ACTIVE" },
    ];
    const withCategories = (rows: string[][]) => {
      const { parsed } = parseSheets([sheet("Parts", rows)]);
      const snap = snapshot();
      snap.partCategories = categories;
      snap.parts[1].partCategoryId = "ekv";
      return buildPlan(parsed, snap, { replaceLists: false });
    };

    const result = withCategories([
      ["Part number", "Name RS", "Part category"],
      ["A-1", "", "Motorni > Filteri > Filteri vazduha"],
      ["A-2", "", "-"],
      ["B-1", "Ventil", "Ventili"],
      ["B-2", "Filter", "Petrol-powered > Filters > Air filters"],
    ]);
    expect(result.issues).toEqual([]);
    expect(result.operations.updateParts).toEqual([
      { id: "s1", data: { partCategoryId: "mfa" } },
      { id: "s2", data: { partCategoryId: null } },
    ]);
    expect(result.operations.createParts).toMatchObject([
      { partNumber: "B-1", partCategoryId: "ekv" },
      { partNumber: "B-2", partCategoryId: "mfa" },
    ]);
    expect(result.changes[0].text).toBe("Part A-1: part category");

    const errors = withCategories([
      ["Part number", "Name RS", "Kategorija dela"],
      ["A-1", "", "Filteri vazduha"],
      ["A-2", "", "Motorni > Filteri"],
      ["B-1", "Ventil", "Nepostojeća"],
    ]).issues.map((i) => [i.row, i.message]);
    expect(errors).toEqual([
      [2, expect.stringContaining("is in more than one place")],
      [3, 'Part category "Motorni > Filteri" has subgroups. Choose one of them (the last level).'],
      [4, expect.stringContaining('"Nepostojeća" not found')],
    ]);
  });

  it("finds replacement loops with existing replacements", () => {
    const result = plan([sheet("Parts", [["Part number", "Name", "Replaced by"], ["A-1", "", "A-2"]])]);
    expect(result.issues.some((i) => i.message.startsWith("Replacement loop"))).toBe(true);
  });

  it("adds parts list rows, creates new parts and revisions, and replaces lists", () => {
    const result = plan(
      [
        sheet("Product parts", [
          ["Article number", "Revision", "Position", "Part number", "Part name", "Quantity"],
          ["100", "", "1", "A-1", "", "3"],
          ["100", "2024", "5", "B-9", "Spring", ""],
        ]),
      ],
      true,
    );
    expect(result.issues.filter((i) => i.level === "error")).toEqual([]);
    expect(result.operations.createParts).toMatchObject([{ partNumber: "B-9", name: "Spring" }]);
    expect(result.operations.createRevisions).toEqual([{ articleNumber: "100", label: "2024" }]);
    expect(result.operations.updateProductParts).toEqual([{ id: "pp1", quantity: 3, notes: null, drawingId: null, sortOrder: 0 }]);
    expect(result.operations.createProductParts[0]).toMatchObject({ partNumber: "B-9", revisionLabel: "2024", quantity: 1, sortOrder: 1 });
    expect(result.operations.deleteProductParts).toEqual(["pp2"]);
  });

  it("puts parts on drawings by title and warns about unknown drawings", () => {
    const result = plan([
      sheet("Product parts", [
        ["Article number", "Position", "Part number", "Part name", "Drawing"],
        ["100", "1", "A-1", "", "engine"],
        ["100", "2", "A-2", "", "-"],
        ["100", "7", "B-9", "Spring", "kućište"],
        ["100", "8", "B-8", "Pin", "Nepostojeći"],
        ["100", "2", "A-2", "", ""],
      ]),
    ]);
    expect(result.issues.filter((i) => i.level === "error")).toEqual([]);
    expect(result.operations.updateProductParts).toEqual([
      { id: "pp1", quantity: 1, notes: null, drawingId: "d1", sortOrder: 0 },
      { id: "pp2", quantity: 1, notes: null, drawingId: null, sortOrder: 1 },
    ]);
    expect(result.operations.createProductParts.map((r) => [r.partNumber, r.drawingId])).toEqual([
      ["B-9", "d2"],
      ["B-8", null],
      ["A-2", null],
    ]);
    expect(result.issues.filter((i) => i.level === "warning").map((i) => i.row)).toEqual([5]);
  });

  it("writes OEM part number and manufacturer to parts from the parts list", () => {
    const result = plan([
      sheet("Product parts", [
        ["Article number", "Position", "Part number", "Part name", "OEM part number", "Proizvođač"],
        ["100", "1", "A-1", "", "F-100", "Loncin"],
        ["100", "9", "A-1", "", "F-999", ""],
        ["100", "2", "A-2", "", "", "-"],
        ["100", "7", "B-9", "Spring", "F-9", "Briggs"],
      ]),
    ]);
    expect(result.issues.filter((i) => i.level === "error")).toEqual([]);
    expect(result.operations.updateParts).toEqual([{ id: "s1", data: { oemPartNumber: "F-100", oemManufacturer: "Loncin" } }]);
    expect(result.operations.createParts).toMatchObject([{ partNumber: "B-9", oemPartNumber: "F-9", oemManufacturer: "Briggs" }]);
    expect(result.issues.filter((i) => i.level === "warning").map((i) => i.row)).toEqual([3]);
  });

  it("writes part name translations and Compatible with from the parts list", () => {
    const result = plan([
      sheet("Product parts", [
        ["Article number", "Position", "Part number", "Part name RS", "Part name EN", "Naziv dela SI", "Compatible with"],
        ["100", "1", "A-1", "", "Screw EN", "Vijak", "VTB 850, K-12"],
        ["100", "9", "A-1", "", "Other", "", "K-12"],
        ["100", "2", "A-2", "", "", "-", ""],
        ["100", "7", "B-9", "Opruga", "Spring", "Vzmet", "Old tiller T-1"],
        ["100", "8", "B-8", "Pin", "", "", ""],
      ]),
    ]);
    expect(result.issues.filter((i) => i.level === "error")).toEqual([]);
    expect(result.operations.updateParts).toEqual([{ id: "s1", data: { nameEn: "Screw EN", nameSl: "Vijak", compatibleWith: "VTB 850, K-12" } }]);
    expect(result.operations.createParts).toMatchObject([
      { partNumber: "B-9", name: "Opruga", nameEn: "Spring", nameSl: "Vzmet", compatibleWith: "Old tiller T-1" },
      { partNumber: "B-8", name: "Pin", nameEn: null, nameSl: null, compatibleWith: null },
    ]);
    expect(result.issues.filter((i) => i.level === "warning").map((i) => i.row)).toEqual([3]);
  });

  it("rejects a Compatible with text that is too long", () => {
    const result = plan([sheet("Product parts", [["Article number", "Part number", "Compatible with"], ["100", "A-1", "x".repeat(2001)]])]);
    expect(canApply(result)).toBe(false);
  });

  it("rejects unknown parts, products, duplicates and bad quantities", () => {
    const result = plan([
      sheet("Product parts", [
        ["Article number", "Position", "Part number", "Quantity"],
        ["999", "1", "A-1", "1"],
        ["100", "1", "X-1", "1"],
        ["100", "3", "A-1", "0"],
        ["100", "4", "A-1", "1"],
        ["100", "4", "a-1", "1"],
      ]),
    ]);
    expect(result.issues.map((i) => i.row)).toEqual([2, 3, 4, 6]);
  });

  it("creates and updates webshop codes", () => {
    const result = plan([
      sheet("Webshop codes", [
        ["Part number", "Webshop", "Code"],
        ["A-1", "webshop si", "SI-100"],
        ["A-2", "Webshop SI", "SI-2"],
        ["A-2", "Webshop HR", "HR-2"],
      ]),
    ]);
    expect(result.operations.upsertWebshopLinks.map((l) => [l.partNumber, l.articleCode, l.exists])).toEqual([
      ["A-1", "SI-100", true],
      ["A-2", "SI-2", false],
    ]);
    expect(result.issues[0].message).toContain('Webshop "Webshop HR" not found');
  });
});

describe("import on the product page", () => {
  const productPlan = (sheets: Sheet[], replaceLists = false, webshops?: Snapshot["webshops"]) => {
    const data = snapshot();
    if (webshops) data.webshops = webshops;
    const first = parseProductPartsSheet(sheets, "100");
    const { parsed, issues } = productWebshopCodes(first.parsed, data.webshops);
    const result = buildPlan(parsed, data, { replaceLists });
    result.issues.unshift(...first.issues, ...issues);
    return result;
  };

  it("recognizes webshop code columns", () => {
    expect(["Code RS", "Šifra BA", "SI code", "Webshop code SI", "Code", "Notes"].map(webshopColumnTarget)).toEqual(["rs", "ba", "si", "si", null, null]);
  });

  it("links parts to webshops by country from Code columns, also new parts", () => {
    const shops = [
      { id: "w1", name: "Webshop SI", countryCodes: ["SI"] },
      { id: "w2", name: "Shop RS", countryCodes: ["RS"] },
    ];
    const result = productPlan(
      [
        sheet("Parts", [
          ["Position", "Part number", "Part name", "Code RS", "Code SI"],
          ["1", "A-1", "", "RS-1", "SI-1"],
          ["5", "B-9", "Spring", "RS-9", ""],
        ]),
      ],
      false,
      shops,
    );
    expect(canApply(result)).toBe(true);
    expect(result.operations.upsertWebshopLinks.map((l) => [l.partNumber, l.webshopId, l.articleCode, l.exists])).toEqual([
      ["A-1", "w2", "RS-1", false],
      ["B-9", "w2", "RS-9", false],
    ]);
  });

  it("reports a country without a webshop", () => {
    const result = productPlan([sheet("Parts", [["Part number", "Code BA"], ["A-1", "BA-1"]])], false, [{ id: "w1", name: "Webshop SI", countryCodes: ["SI"] }]);
    expect(canApply(result)).toBe(false);
    expect(result.issues.some((i) => i.message.startsWith("No webshop for BA."))).toBe(true);
  });

  it("adds rows to the product without an article number column and keeps existing parts as they are", () => {
    const result = productPlan([
      sheet("Sheet1", [
        ["Pozicija", "Šifra dela", "Naziv dela", "Količina"],
        ["3", "A-1", "Other name", "4"],
        ["4", "B-9", "Spring", ""],
      ]),
    ]);
    expect(canApply(result)).toBe(true);
    expect(result.operations.createParts.map((p) => p.partNumber)).toEqual(["B-9"]);
    expect(result.operations.updateParts).toEqual([]);
    expect(result.operations.createProductParts.map((r) => [r.articleNumber, r.position, r.partNumber, r.quantity])).toEqual([
      ["100", "3", "A-1", 4],
      ["100", "4", "B-9", 1],
    ]);
  });

  it("rejects rows for another product and needs the part number column", () => {
    const other = productPlan([sheet("Parts", [["Article number", "Part number"], ["100", "A-1"], ["200", "A-2"]])]);
    expect(canApply(other)).toBe(false);
    expect(other.issues.find((i) => i.level === "error")?.row).toBe(3);

    const missing = productPlan([sheet("Parts", [["Position", "Name"], ["1", "Screw"]])]);
    expect(missing.issues.some((i) => i.message === "Missing column: Part number.")).toBe(true);
  });

  it("uses the Product parts sheet and skips the others", () => {
    const result = productPlan([
      sheet("Instructions", [["How to import"]]),
      sheet("Notes", [["Something"], ["x"]]),
      sheet("Product parts", [["Part number"], ["A-2"]]),
    ]);
    expect(result.issues.filter((i) => i.level === "warning").map((i) => i.sheet)).toEqual(["Notes"]);
    expect(result.operations.updateProductParts.length + result.operations.createProductParts.length).toBeGreaterThan(0);
  });

  it("saves translations and Compatible with of parts from the product page", () => {
    const result = productPlan([
      sheet("Product parts", [
        ["Position", "Part number", "Part name RS", "Part name EN", "Part name SI", "Compatible with"],
        ["1", "A-2", "", "Nut", "Matica", "VTB 850; stari motokultivator"],
      ]),
    ]);
    expect(canApply(result)).toBe(true);
    expect(result.operations.updateParts).toEqual([{ id: "s2", data: { nameEn: "Nut", nameSl: "Matica", compatibleWith: "VTB 850; stari motokultivator" } }]);
  });

  it("replaces only this product's list", () => {
    const result = productPlan([sheet("Parts", [["Position", "Part number"], ["1", "A-1"]])], true);
    expect(result.operations.deleteProductParts).toEqual(["pp2"]);
  });
});

describe("main import: categories by translated name", () => {
  const translated = () => {
    const data = snapshot();
    data.brands[0].categories[1] = { ...data.brands[0].categories[1], name: "Kultivatori", nameEn: "Cultivators", nameSl: "Kultivatorji" };
    return data;
  };
  const planWith = (sheets: Sheet[]) => {
    const { parsed, issues } = parseSheets(sheets);
    const result = buildPlan(parsed, translated(), { replaceLists: false });
    result.issues.unshift(...issues);
    return result;
  };

  it("finds a product category by its English or Slovenian name", () => {
    const result = planWith([
      sheet("Products", [
        ["Article number", "Name", "Model designation", "Brand", "Category"],
        ["201", "Tiller", "VT 1", "Villager", "Garden tools > Cultivators"],
        ["202", "Tiller", "VT 2", "Villager", "Garden tools > Kultivatorji"],
        ["203", "Tiller", "VT 3", "Villager", "Garden tools > Kultivatori"],
      ]),
    ]);
    expect(result.issues.filter((i) => i.level === "error")).toEqual([]);
    expect(result.operations.createProducts.map((p) => p.categoryId)).toEqual(["c2", "c2", "c2"]);
  });

  it("updates an existing category found by its English name instead of creating a new one", () => {
    const result = planWith([
      sheet("Categories", [
        ["Brand", "Category", "Description"],
        ["Villager", "Garden tools > Cultivators", "Tillers"],
      ]),
    ]);
    expect(result.operations.createCategories).toEqual([]);
    expect(result.operations.updateCategories).toEqual([{ id: "c2", data: { description: "Tillers" } }]);
  });
});

describe("main import: webshop codes", () => {
  const webshops: Snapshot["webshops"] = [
    { id: "w1", name: "Webshop SI", countryCodes: ["SI"] },
    { id: "w2", name: "Webshop RS", countryCodes: ["RS", "ME"] },
  ];
  const planWith = (sheets: Sheet[]) => {
    const data = snapshot();
    data.webshops = webshops;
    const first = parseSheets(sheets);
    const withCodes = productWebshopCodes(first.parsed, data.webshops);
    const result = buildPlan(withCodes.parsed, data, { replaceLists: false });
    result.issues.unshift(...first.issues, ...withCodes.issues);
    return result;
  };
  const links = (result: ReturnType<typeof planWith>) => result.operations.upsertWebshopLinks.map((l) => [l.partNumber, l.webshopId, l.articleCode]);

  it("reads Code RS / Code SI columns on the Parts and Product parts sheets", () => {
    const result = planWith([
      sheet("Parts", [
        ["Part number", "Name", "Code RS", "Code SI"],
        ["B-1", "Spring", "RS-B1", ""],
      ]),
      sheet("Product parts", [
        ["Article number", "Position", "Part number", "Code SI"],
        ["100", "3", "A-2", "SI-A2"],
      ]),
    ]);
    expect(result.issues.filter((i) => i.level === "error")).toEqual([]);
    expect(links(result)).toEqual([
      ["B-1", "w2", "RS-B1"],
      ["A-2", "w1", "SI-A2"],
    ]);
  });

  it("puts Code RS, BA and SI columns in the Parts and Product parts sheets", () => {
    expect(mapHeaders("parts", ["Part number", "Code RS", "Šifra BA", "SI code"])).toEqual(["partNumber", "webshop:rs", "webshop:ba", "webshop:si"]);
  });

  it("accepts the country of the webshop in the Webshop codes sheet", () => {
    const result = planWith([
      sheet("Webshop codes", [
        ["Part number", "Webshop", "Code"],
        ["A-1", "SI", "SI-1"],
        ["A-2", "rs", "RS-2"],
        ["A-2", "Webshop SI", "SI-2"],
        ["A-1", "HU", "HU-1"],
      ]),
    ]);
    expect(links(result)).toEqual([
      ["A-2", "w2", "RS-2"],
      ["A-2", "w1", "SI-2"],
    ]);
    expect(result.issues.map((i) => [i.row, i.message.split(".")[0]])).toEqual([[5, 'Webshop "HU" not found']]);
  });

  it("asks for the webshop name when a country has more than one webshop", () => {
    const data = snapshot();
    data.webshops = [...webshops, { id: "w3", name: "Second RS", countryCodes: ["RS"] }];
    const first = parseSheets([sheet("Webshop codes", [["Part number", "Webshop", "Code"], ["A-1", "RS", "X"]])]);
    const result = buildPlan(first.parsed, data, { replaceLists: false });
    expect(result.issues.map((i) => i.message)).toEqual(["More than one webshop for RS: Webshop RS, Second RS. Write the webshop name."]);
  });
});
