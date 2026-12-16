import { describe, expect, it } from "vitest";
import { applySpecFilters, filterableDefinitions, parseSpecFilters, type FilterDefinition, type FilterValue } from "./spec-filter";

const power: FilterDefinition = { id: "d1", key: "snaga", label: "Snaga", dataType: "NUMBER", unit: "W", options: [] };
const engine: FilterDefinition = { id: "d2", key: "motor", label: "Motor", dataType: "SELECT", unit: null, options: ["2-taktni", "4-taktni"] };
const start: FilterDefinition = { id: "d3", key: "el_start", label: "Električni start", dataType: "BOOLEAN", unit: null, options: [] };
const brand: FilterDefinition = { id: "d4", key: "proizvodjac", label: "Proizvođač", dataType: "TEXT", unit: null, options: [] };
const definitions = [power, engine, start];

const value = (productModelId: string, def: FilterDefinition, v: string | number | boolean): FilterValue => ({
  productModelId,
  attributeDefinitionId: def.id,
  valueText: typeof v === "string" ? v : null,
  valueNumber: typeof v === "number" ? v : null,
  valueBoolean: typeof v === "boolean" ? v : null,
});

const values = [
  value("p1", power, 900),
  value("p1", engine, "2-taktni"),
  value("p2", power, 1500),
  value("p2", engine, "4-taktni"),
  value("p2", start, true),
  value("p3", power, 2200),
  value("p3", engine, "4-taktni"),
  value("p3", start, false),
];
const products = ["p1", "p2", "p3", "p4"];

describe("filterableDefinitions", () => {
  it("drops text fields and repeated keys", () => {
    expect(filterableDefinitions([power, brand, { ...engine, id: "x" }, engine]).map((d) => d.id)).toEqual(["d1", "x"]);
  });
});

describe("parseSpecFilters", () => {
  it("reads ranges, options and yes", () => {
    const selections = parseSpecFilters(definitions, {
      "snaga.min": "1000,5",
      "snaga.max": "",
      motor: ["4-taktni", "nepoznato"],
      el_start: "yes",
    });
    expect(selections.get("d1")).toEqual({ type: "range", min: 1000.5, max: undefined });
    expect(selections.get("d2")).toEqual({ type: "options", values: ["4-taktni"] });
    expect(selections.get("d3")).toEqual({ type: "yes" });
  });

  it("swaps a reversed range and ignores junk", () => {
    expect(parseSpecFilters(definitions, { "snaga.min": "2000", "snaga.max": "1000" }).get("d1")).toEqual({ type: "range", min: 1000, max: 2000 });
    expect(parseSpecFilters(definitions, { "snaga.min": "abc", motor: "x", el_start: "no" }).size).toBe(0);
  });
});

describe("applySpecFilters", () => {
  it("keeps all products and shows filled fields without filters", () => {
    const { matching, facets } = applySpecFilters(definitions, values, products, new Map());
    expect([...matching]).toEqual(products);
    expect(facets[0]).toMatchObject({ type: "range", bounds: { min: 900, max: 2200 } });
    expect(facets[1]).toMatchObject({ options: [{ value: "2-taktni", count: 1 }, { value: "4-taktni", count: 2 }] });
    expect(facets[2]).toMatchObject({ type: "yes", count: 1, checked: false });
  });

  it("combines filters and counts options against the other filters", () => {
    const selections = parseSpecFilters(definitions, { "snaga.min": "1000", motor: "4-taktni" });
    const { matching, facets } = applySpecFilters(definitions, values, products, selections);
    expect([...matching]).toEqual(["p2", "p3"]);
    // Snaga >= 1000 ostavlja p2 i p3: 2-taktnih nema, 4-taktnih 2.
    expect(facets[1]).toMatchObject({ options: [{ value: "2-taktni", count: 0 }, { value: "4-taktni", count: 2, checked: true }] });
    expect(facets[2]).toMatchObject({ count: 1 });
  });

  it("excludes products without a value for a used filter", () => {
    const selections = parseSpecFilters(definitions, { el_start: "yes" });
    expect([...applySpecFilters(definitions, values, products, selections).matching]).toEqual(["p2"]);
  });

  it("hides fields no product has filled", () => {
    expect(applySpecFilters(definitions, [], products, new Map()).facets).toEqual([]);
  });
});
