import { describe, expect, it } from "vitest";
import { fitsLabel, parseSuggestScope, suggestQuery, uniqueById } from "./suggest";

describe("suggestQuery", () => {
  it("ignores queries shorter than two characters", () => {
    expect(suggestQuery(null)).toBe("");
    expect(suggestQuery(" a ")).toBe("");
    expect(suggestQuery(" vk ")).toBe("vk");
  });

  it("caps the query at 100 characters", () => {
    expect(suggestQuery("x".repeat(150))).toHaveLength(100);
  });
});

describe("parseSuggestScope", () => {
  it("defaults to all", () => {
    expect(parseSuggestScope("parts")).toBe("parts");
    expect(parseSuggestScope(null)).toBe("all");
    expect(parseSuggestScope("other")).toBe("all");
  });
});

describe("uniqueById", () => {
  it("keeps the first occurrence in order", () => {
    const a = { id: "a" };
    const b = { id: "b" };
    expect(uniqueById([b, a], [a, { id: "c" }]).map((x) => x.id)).toEqual(["b", "a", "c"]);
  });
});

describe("fitsLabel", () => {
  it("shows up to two machines and counts the rest", () => {
    expect(fitsLabel([])).toBeNull();
    expect(fitsLabel(["A"])).toBe("Fits: A");
    expect(fitsLabel(["A", "B", "A", "C", "D"])).toBe("Fits: A, B +2");
    expect(fitsLabel(["A", "B", "C"], true)).toBe("Fits: A, B +1+");
  });

  it("can use another label", () => {
    expect(fitsLabel(["A"], false, "For")).toBe("For: A");
  });
});
