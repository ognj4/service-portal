import { describe, expect, it } from "vitest";
import { diffIds, partFitsProductWhere, splitCodeList } from "./compatibility";

describe("splitCodeList", () => {
  it("splits on semicolons, commas and new lines and drops empty and repeated codes", () => {
    expect(splitCodeList(" 1001; 1002,1003\n\n1001 ;; 1004\r\n")).toEqual(["1001", "1002", "1003", "1004"]);
  });

  it("ignores letter case when removing repeats and applies the normalizer", () => {
    expect(splitCodeList("ab-1; AB-1; cd-2", (c) => c.toUpperCase())).toEqual(["AB-1", "CD-2"]);
  });

  it("returns an empty list for an empty value", () => {
    expect(splitCodeList("  ")).toEqual([]);
  });
});

describe("diffIds", () => {
  it("returns what to add and what to remove", () => {
    expect(diffIds(["a", "b"], ["b", "c"])).toEqual({ add: ["c"], remove: ["a"] });
    expect(diffIds([], [])).toEqual({ add: [], remove: [] });
  });
});

describe("partFitsProductWhere", () => {
  it("matches the parts list or the manual compatibility", () => {
    expect(partFitsProductWhere("p1")).toEqual({
      OR: [{ productParts: { some: { productModelId: "p1" } } }, { compatibleProducts: { some: { productModelId: "p1" } } }],
    });
  });
});
