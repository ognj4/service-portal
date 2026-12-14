import { describe, expect, it } from "vitest";
import { tileGradient } from "./tile-color";

describe("tileGradient", () => {
  it("is stable for the same name and ignores case", () => {
    expect(tileGradient("Villager")).toBe(tileGradient("villager"));
  });
  it("spreads different names over several colors", () => {
    const names = ["Villager", "Nova Brand", "Agrimotor", "Fuxtec", "Gardenline", "Powertool", "Garden tools", "Pumps"];
    expect(new Set(names.map(tileGradient)).size).toBeGreaterThan(3);
  });
});
