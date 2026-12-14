import { describe, expect, it } from "vitest";
import { codeKey, compactKey, duplicateGroups } from "./quality";

describe("keys", () => {
  it("ignores spelling differences", () => {
    expect(compactKey(" vtb-850 e ")).toBe("VTB850E");
    expect(compactKey("Kosačica")).toBe("KOSACICA");
    expect(codeKey("00-12")).toBe("12");
    expect(codeKey("0")).toBe("0");
    expect(codeKey(null)).toBe("");
  });
});

describe("duplicateGroups", () => {
  it("returns only groups with two or more items", () => {
    const parts = [
      { id: 1, n: "0012" },
      { id: 2, n: "12" },
      { id: 3, n: "13" },
      { id: 4, n: "" },
      { id: 5, n: "-" },
    ];
    expect(
      duplicateGroups(parts, (p) => codeKey(p.n)).map((g) =>
        g.map((p) => p.id),
      ),
    ).toEqual([[1, 2]]);
  });
});
