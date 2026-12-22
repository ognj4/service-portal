import { describe, expect, it } from "vitest";
import { mapHeaders } from "@/lib/import/columns";
import { parseSheets, productWebshopCodes } from "@/lib/import/plan";
import { exportColumns, sortByPosition, webshopCells, webshopColumns, type ExportWebshop } from "./columns";

const shop = (id: string, name: string, countryCodes: string[], status: ExportWebshop["status"] = "ACTIVE"): ExportWebshop => ({ id, name, countryCodes, status });

describe("webshopColumns", () => {
  it("uses the country when only one webshop covers it, otherwise the name", () => {
    const columns = webshopColumns([shop("w1", "Shop RS", ["RS", "ME"]), shop("w2", "Shop A", ["SI"]), shop("w3", "Shop B", ["SI"]), shop("w4", "Shop HR", ["HR"])]);
    expect(columns.map((c) => c.label)).toEqual(["Code RS", "Code Shop A", "Code Shop B", "Code Shop HR"]);
  });

  it("gives archived webshops no column, but they still make the country ambiguous", () => {
    const columns = webshopColumns([shop("w1", "New", ["RS"]), shop("w2", "Old", ["RS"], "ARCHIVED")]);
    expect(columns.map((c) => c.label)).toEqual(["Code New"]);
  });
});

describe("exported sheets", () => {
  const shops = [shop("w1", "Shop RS", ["RS"]), shop("w2", "Shop A", ["SI"]), shop("w3", "Shop B", ["SI"])];

  it("have columns the import recognizes", () => {
    for (const kind of ["products", "parts"] as const) {
      expect(mapHeaders(kind, exportColumns(kind, []).map((c) => c.label))).not.toContain(null);
    }
    // The product name is only for reading.
    const columns = exportColumns("productParts", []);
    const keys = mapHeaders("productParts", columns.map((c) => c.label));
    expect(columns.filter((_, i) => keys[i] === null).map((c) => c.label)).toEqual(["Product name"]);
  });

  it("have webshop codes the import links to the same webshop", () => {
    const columns = exportColumns("parts", webshopColumns(shops));
    const cells: Record<string, string> = { partNumber: "A-1", name: "Vijak", ...webshopCells([{ webshopId: "w1", articleCode: "1" }, { webshopId: "w3", articleCode: "3" }]) };
    const { parsed } = parseSheets([
      { name: "Parts", rows: [{ row: 1, cells: columns.map((c) => c.label) }, { row: 2, cells: columns.map((c) => cells[c.key] ?? "") }] },
    ]);
    const result = productWebshopCodes(parsed, shops);
    expect(result.issues).toEqual([]);
    expect(result.parsed.at(-1)!.rows.map((r) => [r.values.webshop, r.values.code])).toEqual([["Shop RS", "1"], ["Shop B", "3"]]);
  });
});

it("sortByPosition puts 10 after 2 and rows without a position last", () => {
  expect(sortByPosition([{ position: null }, { position: "10" }, { position: "2" }, { position: "10a" }]).map((r) => r.position)).toEqual(["2", "10", "10a", null]);
});
