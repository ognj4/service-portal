import { describe, expect, it } from "vitest";
import { normalizePartFilter, partListWhere } from "./admin-filter";

describe("normalizePartFilter", () => {
  it("keeps known values and drops the rest", () => {
    expect(normalizePartFilter({ status: "DISCONTINUED", q: "  0135 ", links: "missing", compat: "missing" })).toEqual({
      status: "DISCONTINUED",
      q: "0135",
      links: "missing",
      compat: "missing",
    });
    expect(normalizePartFilter({ status: "PUBLISHED", q: 5, links: "all", compat: "yes" })).toEqual({});
  });

  it("limits the search text", () => {
    expect(normalizePartFilter({ q: "x".repeat(150) }).q).toHaveLength(100);
  });
});

describe("part category filter", () => {
  it("keeps the category and filters by the whole branch or by parts without a category", () => {
    expect(normalizePartFilter({ category: " c1 " })).toEqual({ category: "c1" });
    expect(partListWhere({ category: "c1" }, [], ["c1", "c2"])).toEqual({ AND: [{ partCategoryId: { in: ["c1", "c2"] } }] });
    expect(partListWhere({ category: "c1" }, [])).toEqual({ AND: [{ partCategoryId: { in: ["c1"] } }] });
    expect(partListWhere({ category: "none" }, [])).toEqual({ AND: [{ partCategoryId: null }] });
  });
});

describe("partListWhere", () => {
  it("is empty without a filter", () => {
    expect(partListWhere({}, ["s1"])).toEqual({});
  });

  it("combines status, search and missing webshop links", () => {
    const where = partListWhere({ status: "ACTIVE", q: "abc", links: "missing" }, ["s1", "s2"]);
    expect(where.status).toBe("ACTIVE");
    expect(where.OR).toHaveLength(4);
    expect(where.AND).toEqual([{ OR: [{ webshopLinks: { none: { webshopId: "s1" } } }, { webshopLinks: { none: { webshopId: "s2" } } }] }]);
  });

  it("finds parts without Compatible with, together with missing webshop links", () => {
    expect(partListWhere({ compat: "missing" }, [])).toEqual({ AND: [{ OR: [{ compatibleWith: null }, { compatibleWith: "" }] }] });
    expect(partListWhere({ compat: "missing", links: "missing" }, ["s1"]).AND).toHaveLength(2);
  });

  it("ignores missing links when there are no active webshops", () => {
    expect(partListWhere({ links: "missing" }, [])).toEqual({});
  });
});
