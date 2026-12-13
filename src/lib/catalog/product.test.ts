import { describe, expect, it } from "vitest";
import { ProductSchema, RevisionSchema, checkProductCategories, yearRange } from "./product";

const product = {
  brandId: "b1",
  name: " Kultivator ",
  modelDesignation: "VK 100",
  articleNumber: "012345",
  description: "",
  oemDesignation: "",
  oemManufacturer: "",
  ean: "",
  lifecycleStatus: "ACTIVE",
};

describe("ProductSchema", () => {
  it("obavezni su naziv, oznaka modela i šifra artikla", () => {
    const parsed = ProductSchema.parse(product);
    expect(parsed.name).toBe("Kultivator");
    expect(parsed.ean).toBeNull();
    expect(ProductSchema.safeParse({ ...product, articleNumber: " " }).success).toBe(false);
    expect(ProductSchema.safeParse({ ...product, modelDesignation: "" }).success).toBe(false);
  });

  it("EAN ima 8, 12, 13 ili 14 cifara", () => {
    expect(ProductSchema.safeParse({ ...product, ean: "8600000000001" }).success).toBe(true);
    expect(ProductSchema.safeParse({ ...product, ean: "123" }).success).toBe(false);
  });
});

const revision = {
  label: "A",
  yearFrom: "2020",
  yearTo: "",
  notes: "",
  sortOrder: "0",
  publishStatus: "DRAFT",
  lifecycleStatus: "ACTIVE",
};

describe("RevisionSchema", () => {
  it("godine su opcione, ali krajnja ne sme biti pre početne", () => {
    expect(RevisionSchema.parse(revision)).toMatchObject({ yearFrom: 2020, yearTo: null });
    expect(RevisionSchema.safeParse({ ...revision, yearTo: "2019" }).success).toBe(false);
    expect(RevisionSchema.safeParse({ ...revision, yearFrom: "20a" }).success).toBe(false);
  });

  it("opis godina", () => {
    expect(yearRange(2020, 2022)).toBe("2020–2022");
    expect(yearRange(2022, null)).toBe("from 2022");
    expect(yearRange(null, 2021)).toBe("until 2021");
    expect(yearRange(null, null)).toBe("");
  });
});

describe("checkProductCategories", () => {
  const brandCategories = new Set(["c1", "c2"]);
  it("prihvata kategorije brenda sa jednom glavnom", () => {
    expect(checkProductCategories(["c1", "c2"], "c2", brandCategories)).toBeNull();
  });
  it("odbija praznu listu, tuđi brend i glavnu koja nije izabrana", () => {
    expect(checkProductCategories([], null, brandCategories)).not.toBeNull();
    expect(checkProductCategories(["c1", "x"], "c1", brandCategories)).not.toBeNull();
    expect(checkProductCategories(["c1"], "c2", brandCategories)).not.toBeNull();
  });
});
