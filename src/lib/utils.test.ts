import { describe, expect, it } from "vitest";
import { cn } from "./utils";

describe("cn", () => {
  it("spaja klase", () => {
    expect(cn("px-2", "py-1")).toBe("px-2 py-1");
  });

  it("preskače netačne vrednosti", () => {
    expect(cn("px-2", false && "hidden", undefined)).toBe("px-2");
  });

  it("kasnija Tailwind klasa pobeđuje", () => {
    expect(cn("p-2", "p-4")).toBe("p-4");
  });
});
