import { describe, expect, it } from "vitest";
import { normalizePartFilter, partListWhere } from "./admin-filter";

describe("normalizePartFilter", () => {
  it("keeps known values and drops the rest", () => {
    expect(normalizePartFilter({ status: "DISCONTINUED", q: "  0135 ", links: "missing" })).toEqual({
      status: "DISCONTINUED",
      q: "0135",
      links: "missing",
    });
    expect(normalizePartFilter({ status: "PUBLISHED", q: 5, links: "all" })).toEqual({});
  });

  it("limits the search text", () => {
    expect(normalizePartFilter({ q: "x".repeat(150) }).q).toHaveLength(100);
  });
});

describe("partListWhere", () => {
  it("is empty without a filter", () => {
    expect(partListWhere({}, ["s1"])).toEqual({});
  });

  it("combines status, search and missing webshop links", () => {
    const where = partListWhere({ status: "ACTIVE", q: "abc", links: "missing" }, ["s1", "s2"]);
    expect(where.status).toBe("ACTIVE");
    expect(where.OR).toHaveLength(3);
    expect(where.AND).toEqual([{ OR: [{ webshopLinks: { none: { webshopId: "s1" } } }, { webshopLinks: { none: { webshopId: "s2" } } }] }]);
  });

  it("ignores missing links when there are no active webshops", () => {
    expect(partListWhere({ links: "missing" }, [])).toEqual({});
  });
});
