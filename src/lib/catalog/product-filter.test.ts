import { describe, expect, it } from "vitest";
import { normalizeProductFilter, productListWhere } from "./product-filter";

describe("normalizeProductFilter", () => {
  it("keeps known values and drops the rest", () => {
    expect(normalizeProductFilter({ brandId: " b1 ", status: "DRAFT", q: "  vgs " })).toEqual({ brandId: "b1", status: "DRAFT", q: "vgs" });
    expect(normalizeProductFilter({ brandId: "", status: "DELETED", q: 5 })).toEqual({});
  });

  it("limits the search text", () => {
    expect(normalizeProductFilter({ q: "x".repeat(150) }).q).toHaveLength(100);
  });
});

describe("productListWhere", () => {
  it("is empty without a filter", () => {
    expect(productListWhere({})).toEqual({});
  });

  it("combines brand, status and search", () => {
    const where = productListWhere({ brandId: "b1", status: "DRAFT", q: "VGS" });
    expect(where.brandId).toBe("b1");
    expect(where.publishStatus).toBe("DRAFT");
    expect(where.OR).toHaveLength(4);
  });
});
