import { describe, expect, it } from "vitest";
import { rankPopular } from "./popular";

const mowers = { label: "Robot mowers", href: "/brands/villager/robot-mowers" };
const trimmers = { label: "Trimmers", href: "/brands/villager/trimmers" };
const generators = { label: "Generators", href: "/brands/villager/generators" };

const products = [
  { id: "quix", label: "QUIX 500", href: "/products/quix", categories: [mowers] },
  { id: "bc", label: "BC 2700", href: "/products/bc", categories: [trimmers] },
  { id: "bc2", label: "BC 3000", href: "/products/bc2", categories: [trimmers] },
  { id: "vgp", label: "VGP 3300", href: "/products/vgp", categories: [generators] },
];

describe("rankPopular", () => {
  it("najgledaniji uređaji prvi, pa kategorije po zbiru pregleda", () => {
    const views = new Map([
      ["quix", 10],
      ["bc", 4],
      ["bc2", 4],
      ["vgp", 1],
    ]);
    expect(rankPopular(views, products).map((l) => l.label)).toEqual([
      "QUIX 500",
      "BC 2700",
      "Robot mowers",
      "Trimmers",
      "Generators",
    ]);
  });

  it("preskače uređaje bez pregleda i poštuje ograničenja", () => {
    const views = new Map([["vgp", 2]]);
    expect(rankPopular(views, products, { devices: 1, categories: 1 })).toEqual([
      { label: "VGP 3300", href: "/products/vgp" },
      generators,
    ]);
  });

  it("bez pregleda vraća praznu listu", () => {
    expect(rankPopular(new Map(), products)).toEqual([]);
  });
});
