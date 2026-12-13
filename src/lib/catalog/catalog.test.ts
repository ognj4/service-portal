import { describe, expect, it } from "vitest";
import { canMoveCategory, descendantIds, flattenTree } from "./category-tree";
import { SLUG_PATTERN, slugify } from "./slug";
import { BrandSchema, CategorySchema } from "./validation";

describe("slugify", () => {
  it("pravi adresu od naziva sa srpskim slovima", () => {
    expect(slugify("Akumulatorska bušilica")).toBe("akumulatorska-busilica");
    expect(slugify("Čekić ŽĆ Đak")).toBe("cekic-zc-djak");
    expect(slugify("  Motorni / Benzinski 2-takt  ")).toBe("motorni-benzinski-2-takt");
  });

  it("rezultat uvek odgovara pravilu za slug", () => {
    for (const name of ["Villager", "AGM 2022+", "Bušilice & odvijači"]) {
      expect(slugify(name)).toMatch(SLUG_PATTERN);
    }
    expect(slugify("!!!")).toBe("");
  });
});

const categories = [
  { id: "b", parentId: null, name: "Motorni", sortOrder: 2 },
  { id: "a", parentId: null, name: "Akumulatorski", sortOrder: 1 },
  { id: "a2", parentId: "a", name: "Odvijač", sortOrder: 0 },
  { id: "a1", parentId: "a", name: "Bušilica", sortOrder: 0 },
  { id: "a1x", parentId: "a1", name: "Udarna", sortOrder: 0 },
  { id: "b1", parentId: "b", name: "Kosačica", sortOrder: 0 },
];

describe("flattenTree", () => {
  it("roditelj pa deca, po redosledu pa po nazivu", () => {
    const rows = flattenTree(categories);
    expect(rows.map((r) => r.id)).toEqual(["a", "a1", "a1x", "a2", "b", "b1"]);
    expect(rows.find((r) => r.id === "a1x")?.depth).toBe(2);
    expect(rows.find((r) => r.id === "a1x")?.path).toEqual(["Akumulatorski", "Bušilica", "Udarna"]);
  });
});

describe("premeštanje kategorije", () => {
  it("potomci uključuju i unuke", () => {
    expect([...descendantIds(categories, "a")].sort()).toEqual(["a", "a1", "a1x", "a2"]);
  });

  it("ne sme pod sebe ni pod svog potomka", () => {
    expect(canMoveCategory(categories, "a", "a")).toBe(false);
    expect(canMoveCategory(categories, "a", "a1x")).toBe(false);
    expect(canMoveCategory(categories, "a1", "b")).toBe(true);
    expect(canMoveCategory(categories, "a1", null)).toBe(true);
  });
});

describe("BrandSchema i CategorySchema", () => {
  const base = { name: " Akumulatorski ", slug: "", description: "  ", sortOrder: "3" };

  it("prazan slug pravi od naziva, prazan opis postaje null", () => {
    const result = BrandSchema.parse(base);
    expect(result).toEqual({ name: "Akumulatorski", slug: "akumulatorski", description: null, sortOrder: 3 });
  });

  it("odbija neispravan slug i negativan redosled", () => {
    expect(BrandSchema.safeParse({ ...base, slug: "ima razmak" }).success).toBe(false);
    expect(BrandSchema.safeParse({ ...base, sortOrder: "-1" }).success).toBe(false);
    expect(BrandSchema.safeParse({ ...base, name: "  " }).success).toBe(false);
  });

  it("kategorija bez roditelja je na vrhu", () => {
    expect(CategorySchema.parse({ ...base, brandId: "b", parentId: "" }).parentId).toBeNull();
    expect(CategorySchema.parse({ ...base, brandId: "", parentId: "abc" }).parentId).toBe("abc");
    expect(CategorySchema.parse({ ...base, brandId: "", parentId: "" }).brandId).toBeNull();
  });
});
