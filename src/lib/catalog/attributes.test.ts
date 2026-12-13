import { describe, expect, it } from "vitest";
import {
  AttributeDefinitionSchema,
  type Definition,
  ancestorChain,
  applicableDefinitions,
  formatAttributeValue,
  parseAttributeInput,
} from "./attributes";

const categories = [
  { id: "garden", parentId: null },
  { id: "cultivator", parentId: "garden" },
  { id: "mower", parentId: "garden" },
];

const def = (over: Partial<Definition>): Definition => ({
  id: "d",
  categoryId: "garden",
  key: "k",
  label: "Field",
  dataType: "TEXT",
  unit: null,
  options: [],
  required: false,
  sortOrder: 0,
  ...over,
});

describe("nasleđivanje polja", () => {
  it("lanac od vrha do kategorije", () => {
    expect(ancestorChain(categories, "cultivator")).toEqual(["garden", "cultivator"]);
  });

  it("uređaj dobija polja svoje kategorije i roditelja, bez duplikata", () => {
    const defs = [
      def({ id: "weight", categoryId: "garden", sortOrder: 1 }),
      def({ id: "engine", categoryId: "garden", sortOrder: 0 }),
      def({ id: "width", categoryId: "cultivator" }),
      def({ id: "cut", categoryId: "mower" }),
    ];
    const result = applicableDefinitions(["cultivator", "garden"], categories, defs);
    expect(result.map((d) => d.id)).toEqual(["engine", "weight", "width"]);
  });
});

describe("parseAttributeInput", () => {
  it("broj prihvata decimalni zarez", () => {
    expect(parseAttributeInput(def({ dataType: "NUMBER" }), "2,2")).toMatchObject({ valueNumber: 2.2 });
    expect(parseAttributeInput(def({ dataType: "NUMBER" }), "abc")).toHaveProperty("error");
  });

  it("da/ne i izbor iz liste", () => {
    expect(parseAttributeInput(def({ dataType: "BOOLEAN" }), "yes")).toMatchObject({ valueBoolean: true });
    const select = def({ dataType: "SELECT", options: ["2-stroke", "4-stroke"] });
    expect(parseAttributeInput(select, "4-stroke")).toMatchObject({ valueText: "4-stroke" });
    expect(parseAttributeInput(select, "electric")).toHaveProperty("error");
  });

  it("prazno je null, osim kad je polje obavezno", () => {
    expect(parseAttributeInput(def({}), "  ")).toBeNull();
    expect(parseAttributeInput(def({ required: true }), "")).toHaveProperty("error");
  });

  it("prikaz sa jedinicom", () => {
    const power = def({ dataType: "NUMBER", unit: "kW" });
    expect(formatAttributeValue(power, { valueText: null, valueNumber: 2.2, valueBoolean: null })).toBe("2.2 kW");
    expect(formatAttributeValue(power, undefined)).toBe("—");
  });
});

describe("AttributeDefinitionSchema", () => {
  const base = { label: "Radna širina", key: "", dataType: "NUMBER", unit: "cm", options: "", required: "on", filterable: "", sortOrder: "0" };
  it("ključ se pravi od naziva", () => {
    expect(AttributeDefinitionSchema.parse(base)).toMatchObject({ key: "radna_sirina", required: true, filterable: false, unit: "cm" });
  });
  it("izbor iz liste traži bar dve opcije", () => {
    expect(AttributeDefinitionSchema.safeParse({ ...base, dataType: "SELECT", options: "jedan" }).success).toBe(false);
    expect(AttributeDefinitionSchema.parse({ ...base, dataType: "SELECT", options: "2-stroke\n4-stroke\n" })).toMatchObject({
      options: ["2-stroke", "4-stroke"],
      unit: null,
    });
  });
});
