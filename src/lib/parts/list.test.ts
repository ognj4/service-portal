import { describe, expect, it } from "vitest";
import { parsePartListFilters, partListHref } from "./list";

describe("parsePartListFilters", () => {
  it("reads known filters and ignores bad values", () => {
    const filters = parsePartListFilters({ q: "  vk 100 ", brand: "villager", status: "ARCHIVED", page: "x", device: "" });
    expect(filters).toEqual({ mode: "machine", q: "vk 100", brand: "villager", category: undefined, device: undefined, status: undefined, page: 1 });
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
    expect(partListHref(filters, { brand: undefined, q: "" })).toBe("/parts?mode=machine");
  });
});

describe("search mode", () => {
  it("is by part category by default and by machine with a brand or device", () => {
    expect(parsePartListFilters({}).mode).toBe("category");
    expect(parsePartListFilters({ device: "d1" }).mode).toBe("machine");
    expect(parsePartListFilters({ mode: "machine" }).mode).toBe("machine");
  });

  it("uses only the filters of the chosen mode", () => {
    expect(parsePartListFilters({ mode: "category", brand: "villager", group: "g1" })).toMatchObject({ mode: "category", brand: undefined, group: "g1" });
    expect(parsePartListFilters({ brand: "villager", group: "g1" })).toMatchObject({ mode: "machine", brand: "villager", group: undefined });
  });

  it("clears the other mode's filters when switching and keeps search and status", () => {
    const byGroup = parsePartListFilters({ q: "filter", status: "ACTIVE", group: "g1" });
    expect(partListHref(byGroup)).toBe("/parts?q=filter&group=g1&status=ACTIVE");
    expect(partListHref(byGroup, { mode: "machine" })).toBe("/parts?q=filter&status=ACTIVE&mode=machine");
    const byMachine = parsePartListFilters({ q: "filter", brand: "villager", device: "d1" });
    expect(partListHref(byMachine, { mode: "category" })).toBe("/parts?q=filter");
  });
});
