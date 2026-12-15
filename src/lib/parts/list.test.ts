import { describe, expect, it } from "vitest";
import { parsePartListFilters, partListHref } from "./list";

describe("parsePartListFilters", () => {
  it("reads known filters and ignores bad values", () => {
    const filters = parsePartListFilters({ q: "  vk 100 ", brand: "villager", status: "ARCHIVED", page: "x", device: "" });
    expect(filters).toEqual({ q: "vk 100", brand: "villager", category: undefined, device: undefined, status: undefined, page: 1 });
  });

  it("takes the first value and a valid page", () => {
    expect(parsePartListFilters({ status: ["DISCONTINUED", "ACTIVE"], page: "3" })).toMatchObject({ status: "DISCONTINUED", page: 3 });
    expect(parsePartListFilters({ page: "-2" }).page).toBe(1);
  });
});

describe("partListHref", () => {
  const filters = parsePartListFilters({ q: "filter", brand: "villager", page: "2" });

  it("keeps filters and drops the page", () => {
    expect(partListHref(filters)).toBe("/parts?q=filter&brand=villager");
  });

  it("applies changes", () => {
    expect(partListHref(filters, { page: 3 })).toBe("/parts?q=filter&brand=villager&page=3");
    expect(partListHref(filters, { brand: undefined, q: "" })).toBe("/parts");
  });
});
