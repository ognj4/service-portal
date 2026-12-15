import { describe, expect, it } from "vitest";
import { assignSlugs, linkKeyCandidates, partPath, pickLinkMatch, productPath, queryString, slugBase } from "./links";

const product = (slug: string, name: string, brand = "villager") => ({ slug, name, brand: { slug: brand } });

describe("links", () => {
  it("builds readable paths", () => {
    expect(productPath(product("vgb-2500", "Benzinski generator"))).toBe("/products/villager-vgb-2500-benzinski-generator");
    expect(partPath({ slug: "12345", name: "Filter ulja" })).toBe("/parts/12345-filter-ulja");
  });

  it("makes slugs from codes", () => {
    expect(slugBase("VGB 2500/E")).toBe("vgb-2500-e");
    expect(slugBase("///")).toBe("item");
  });

  it("adds a number to taken slugs", () => {
    expect(assignSlugs(["ab", "ab", "cd"], new Set(["ab"]))).toEqual(["ab-2", "ab-3", "cd"]);
  });

  it("lists every run of words as a candidate", () => {
    expect(linkKeyCandidates("a-b-c")).toEqual(["a", "a-b", "a-b-c", "b", "b-c", "c"]);
    expect(linkKeyCandidates("Not a slug!")).toEqual([]);
  });

  it("prefers the exact link, then brand and code, then the earliest code", () => {
    const a = product("ab", "2 burilica");
    const b = product("ab-2", "Kosilica");
    expect(pickLinkMatch("villager-ab-2-burilica", [a, b])).toBe(a);
    expect(pickLinkMatch("villager-ab-2-stari-naziv", [a, b])).toBe(b);
    expect(pickLinkMatch("stari-brend-ab-2-kosilica", [a, b])).toBe(b);
    expect(pickLinkMatch("12345-filter-ulja", [{ slug: "ulja", name: "x" }, { slug: "12345", name: "Filter" }])?.slug).toBe("12345");
    expect(pickLinkMatch("nesto", [a])).toBeNull();
  });

  it("keeps query parameters for redirects", () => {
    expect(queryString({ rev: "r1", tab: ["a", "b"], x: undefined })).toBe("?rev=r1&tab=a&tab=b");
    expect(queryString({})).toBe("");
  });
});
