import { describe, expect, it } from "vitest";
import {
  categorySlugPath,
  codeSearchRank,
  productCountByCategory,
  resolveCategoryPath,
  searchRank,
  visibleCategoryIds,
  visibleChildren,
  type BrowseCategory,
} from "./browse";

const cat = (id: string, parentId: string | null, extra: Partial<BrowseCategory> = {}): BrowseCategory => ({
  id,
  parentId,
  slug: id,
  name: id.toUpperCase(),
  sortOrder: 0,
  status: "ACTIVE",
  ...extra,
});

const tree = [
  cat("garden", null),
  cat("cultivators", "garden"),
  cat("mowers", "garden"),
  cat("power", null, { sortOrder: 1 }),
  cat("drills", "power"),
  cat("old", null, { status: "ARCHIVED" }),
  cat("old-child", "old"),
];

describe("visibleCategoryIds", () => {
  it("shows a category and everything above it when it has a product", () => {
    expect(visibleCategoryIds(tree, ["cultivators"])).toEqual(new Set(["garden", "cultivators"]));
  });

  it("hides empty categories", () => {
    const visible = visibleCategoryIds(tree, ["drills"]);
    expect(visible.has("garden")).toBe(false);
    expect(visible.has("mowers")).toBe(false);
  });

  it("hides categories under an archived one", () => {
    expect(visibleCategoryIds(tree, ["old-child"]).size).toBe(0);
  });
});

describe("visibleChildren", () => {
  it("returns visible children in order", () => {
    const visible = visibleCategoryIds(tree, ["drills", "mowers", "cultivators"]);
    expect(visibleChildren(tree, null, visible).map((c) => c.id)).toEqual(["garden", "power"]);
    expect(visibleChildren(tree, "garden", visible).map((c) => c.id)).toEqual(["cultivators", "mowers"]);
  });
});

describe("resolveCategoryPath", () => {
  const visible = visibleCategoryIds(tree, ["cultivators"]);

  it("finds the chain from slugs", () => {
    expect(resolveCategoryPath(tree, ["garden", "cultivators"], visible)?.map((c) => c.id)).toEqual([
      "garden",
      "cultivators",
    ]);
  });

  it("returns null for a wrong or hidden path", () => {
    expect(resolveCategoryPath(tree, ["garden", "mowers"], visible)).toBeNull();
    expect(resolveCategoryPath(tree, ["cultivators"], visible)).toBeNull();
  });

  it("builds the slug path back", () => {
    expect(categorySlugPath(tree, "cultivators")).toEqual(["garden", "cultivators"]);
  });
});

describe("searchRank", () => {
  const product = { name: "Cultivator VK 100", modelDesignation: "VK 100", articleNumber: "059123", ean: null };

  it("puts exact codes first", () => {
    expect(searchRank(product, "059123")).toBe(0);
    expect(searchRank(product, "vk 100")).toBe(0);
  });

  it("ranks prefixes before other matches", () => {
    expect(searchRank(product, "0591")).toBe(2);
    expect(searchRank(product, "cult")).toBe(3);
    expect(searchRank(product, "100")).toBe(4);
  });
});

describe("codeSearchRank", () => {
  it("ranks spare parts by part number and OEM number", () => {
    expect(codeSearchRank(["5101-0012", "OEM-77"], "Spark plug", "oem-77")).toBe(0);
    expect(codeSearchRank(["5101-0012", null], "Spark plug", "spark")).toBe(3);
  });
});

describe("productCountByCategory", () => {
  it("counts distinct products in a category and everything below it", () => {
    const counts = productCountByCategory(tree, [
      { categoryId: "cultivators", productModelId: "p1" },
      { categoryId: "mowers", productModelId: "p2" },
      { categoryId: "mowers", productModelId: "p1" },
      { categoryId: "drills", productModelId: "p3" },
    ]);
    expect(counts.get("cultivators")).toBe(1);
    expect(counts.get("mowers")).toBe(2);
    expect(counts.get("garden")).toBe(2);
    expect(counts.get("power")).toBe(1);
    expect(counts.get("old")).toBeUndefined();
  });
});
