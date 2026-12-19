import { describe, expect, it } from "vitest";
import { findPartCategory, partCategoryOptions, partCategoryPath, rollupCounts, visiblePartCategories, type PartCategoryNode } from "./part-categories";

const node = (id: string, parentId: string | null, name: string, extra: Partial<PartCategoryNode> = {}): PartCategoryNode => ({
  id,
  parentId,
  name,
  sortOrder: 0,
  status: "ACTIVE",
  ...extra,
});

// The same groups under different drives are separate categories.
const tree = [
  node("m", null, "Motorni", { sortOrder: 1 }),
  node("m-n", "m", "Noževi i nosači noževa", { nameEn: "Blades and blade holders" }),
  node("m-n-1", "m-n", "Noževi", { nameEn: "Blades" }),
  node("e", null, "Električni", { sortOrder: 2 }),
  node("e-n", "e", "Noževi i nosači noževa"),
  node("e-n-1", "e-n", "Noževi"),
  node("e-g", "e", "Grafitne četkice", { status: "ARCHIVED" }),
  node("e-g-1", "e-g", "Četkice"),
];

describe("part categories", () => {
  it("hides archived categories with their subcategories", () => {
    expect(visiblePartCategories(tree).map((c) => c.id)).toEqual(["m", "m-n", "m-n-1", "e", "e-n", "e-n-1"]);
  });

  it("lists options with the whole path, marking leaves and archived branches", () => {
    const options = partCategoryOptions(tree);
    expect(options.map((o) => o.label)).toEqual([
      "Motorni",
      "Motorni > Noževi i nosači noževa",
      "Motorni > Noževi i nosači noževa > Noževi",
      "Električni",
      "Električni > Grafitne četkice",
      "Električni > Grafitne četkice > Četkice",
      "Električni > Noževi i nosači noževa",
      "Električni > Noževi i nosači noževa > Noževi",
    ]);
    expect(options.filter((o) => o.leaf).map((o) => o.id)).toEqual(["m-n-1", "e-g-1", "e-n-1"]);
    expect(options.filter((o) => o.archived).map((o) => o.id)).toEqual(["e-g", "e-g-1"]);
    expect(partCategoryPath(tree, "e-n-1")).toBe("Električni > Noževi i nosači noževa > Noževi");
    expect(partCategoryPath(tree, "missing")).toBeNull();
  });

  it("adds the parts of subcategories to the count of their parents", () => {
    const totals = rollupCounts(tree, new Map([["m-n-1", 3], ["e-n-1", 2], ["e", 1]]));
    expect(Object.fromEntries(totals)).toEqual({ "m-n-1": 3, "m-n": 3, m: 3, "e-n-1": 2, "e-n": 2, e: 3 });
  });

  it("finds a category by path, by translated names, or by a unique name", () => {
    expect(findPartCategory(tree, "Motorni > Noževi i nosači noževa > Noževi")).toEqual({ category: tree[2] });
    expect(findPartCategory(tree, " motorni>blades and blade holders > BLADES ")).toEqual({ category: tree[2] });
    expect(findPartCategory(tree, "Četkice")).toEqual({ category: tree[7] });
    expect(findPartCategory(tree, "Noževi")).toEqual({ error: expect.stringContaining("is in more than one place") });
    expect(findPartCategory(tree, "Motorni > Četkice")).toEqual({ error: expect.stringContaining("not found") });
  });
});
