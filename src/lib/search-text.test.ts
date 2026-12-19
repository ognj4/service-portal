import { describe, expect, it } from "vitest";
import { cleanSearchText, escapeLike, textContains, textEquals, textStartsWith } from "./search-text";

describe("cleanSearchText", () => {
  it("trims and cuts to 100 characters", () => {
    expect(cleanSearchText("  VK 100  ")).toBe("VK 100");
    expect(cleanSearchText("a".repeat(5000))).toHaveLength(100);
  });

  it("removes NUL and other control characters (PostgreSQL refuses NUL)", () => {
    expect(cleanSearchText("VK\u0000x")).toBe("VK x");
    expect(cleanSearchText("\u0000")).toBe("");
    expect(cleanSearchText("a\r\nb\tc\u007f")).toBe("a  b c");
  });

  it("takes the first value of a repeated parameter and ignores anything that isn't text", () => {
    expect(cleanSearchText(["one", "two"])).toBe("one");
    expect(cleanSearchText(undefined)).toBe("");
    expect(cleanSearchText(null)).toBe("");
    expect(cleanSearchText({ q: "x" })).toBe("");
    expect(cleanSearchText(42)).toBe("");
  });

  it("keeps quotes, HTML and SQL as plain text (queries are parameterized, React escapes output)", () => {
    expect(cleanSearchText("' OR 1=1--")).toBe("' OR 1=1--");
    expect(cleanSearchText("<script>alert(1)</script>")).toBe("<script>alert(1)</script>");
  });
});

describe("escapeLike", () => {
  it("escapes LIKE wildcards and the escape character", () => {
    expect(escapeLike("100%")).toBe("100\\%");
    expect(escapeLike("A_1")).toBe("A\\_1");
    expect(escapeLike("a\\b")).toBe("a\\\\b");
    expect(escapeLike("%%__")).toBe("\\%\\%\\_\\_");
    expect(escapeLike("VK 100")).toBe("VK 100");
  });
});

describe("Prisma text filters", () => {
  it("contains and startsWith get the escaped text, case-insensitive", () => {
    expect(textContains("50%")).toEqual({ contains: "50\\%", mode: "insensitive" });
    expect(textStartsWith("A_")).toEqual({ startsWith: "A\\_", mode: "insensitive" });
  });

  it("equals uses `in` (LOWER IN), not ILIKE, so % and _ can't match other values", () => {
    expect(textEquals("A_1")).toEqual({ in: ["A_1"], mode: "insensitive" });
  });
});
