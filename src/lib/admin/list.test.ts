import { describe, expect, it } from "vitest";
import { listHref, pageCountOf, pageWindow, parsePage, parsePageSize, pickSort, readListParams } from "./list";

const SORTS = [
  { value: "updated", label: "Recently updated", orderBy: "u" },
  { value: "newest", label: "Newest added", orderBy: "n" },
] as const;

describe("parsePage / parsePageSize", () => {
  it("falls back to page 1 for bad input", () => {
    expect(parsePage("")).toBe(1);
    expect(parsePage("0")).toBe(1);
    expect(parsePage("-3")).toBe(1);
    expect(parsePage("abc")).toBe(1);
    expect(parsePage("4")).toBe(4);
  });
  it("accepts only allowed page sizes", () => {
    expect(parsePageSize("25")).toBe(25);
    expect(parsePageSize("100")).toBe(100);
    expect(parsePageSize("1000")).toBe(50);
    expect(parsePageSize("")).toBe(50);
  });
});

describe("pickSort / readListParams", () => {
  it("uses the first option by default", () => {
    expect(pickSort(SORTS, "").value).toBe("updated");
    expect(pickSort(SORTS, "nope").value).toBe("updated");
    expect(pickSort(SORTS, "newest").value).toBe("newest");
  });
  it("keeps only non-default values in the query", () => {
    const values: Record<string, string> = { page: "3", size: "25", sort: "newest" };
    const params = readListParams((key) => values[key] ?? "", SORTS);
    expect(params).toMatchObject({ page: 3, pageSize: 25, skip: 50, query: { sort: "newest", size: 25 } });
    const defaults = readListParams(() => "", SORTS);
    expect(defaults.query).toEqual({ sort: undefined, size: undefined });
  });
});

describe("listHref", () => {
  it("drops empty values and page 1, resets page on other changes", () => {
    expect(listHref("/admin/x", { q: "", status: undefined })).toBe("/admin/x");
    expect(listHref("/admin/x", { q: "pump", page: 4 }, { status: "DRAFT" })).toBe("/admin/x?q=pump&status=DRAFT");
    expect(listHref("/admin/x", { q: "pump" }, { page: 1 })).toBe("/admin/x?q=pump");
    expect(listHref("/admin/x", { q: "pump" }, { page: 2 })).toBe("/admin/x?q=pump&page=2");
  });
});

describe("pageWindow", () => {
  it("shows all pages when there are few", () => {
    expect(pageWindow(1, 1)).toEqual([1]);
    expect(pageWindow(2, 5)).toEqual([1, 2, 3, 4, 5]);
  });
  it("uses gaps around the current page", () => {
    expect(pageWindow(7, 20)).toEqual([1, null, 5, 6, 7, 8, 9, null, 20]);
    expect(pageWindow(1, 20)).toEqual([1, 2, 3, null, 20]);
    expect(pageWindow(20, 20)).toEqual([1, null, 18, 19, 20]);
  });
  it("fills a single missing page instead of a gap", () => {
    expect(pageWindow(5, 20)).toEqual([1, 2, 3, 4, 5, 6, 7, null, 20]);
  });
  it("counts pages", () => {
    expect(pageCountOf(0, 50)).toBe(1);
    expect(pageCountOf(101, 50)).toBe(3);
  });
});
