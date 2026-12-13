import { describe, expect, it } from "vitest";
import { PartWebshopLinkSchema, WebshopSchema, webshopUrl } from "./webshops";

describe("webshopUrl", () => {
  it("fills the code into the template", () => {
    expect(webshopUrl("https://shop.rs/search?q={code}", { articleCode: "P 100/A", url: null })).toBe(
      "https://shop.rs/search?q=P%20100%2FA",
    );
  });
  it("uses the exact link when there is one", () => {
    expect(webshopUrl("https://shop.rs/search?q={code}", { articleCode: "P-100", url: "https://shop.rs/p/42" })).toBe(
      "https://shop.rs/p/42",
    );
  });
});

describe("WebshopSchema", () => {
  const base = { name: "Shop RS", status: "ACTIVE", sortOrder: "0" };
  it("needs {code} in the template", () => {
    expect(WebshopSchema.safeParse({ ...base, urlTemplate: "https://shop.rs/search" }).success).toBe(false);
    expect(WebshopSchema.safeParse({ ...base, urlTemplate: "https://shop.rs/search?q={code}" }).success).toBe(true);
  });
  it("rejects links that are not http(s)", () => {
    expect(WebshopSchema.safeParse({ ...base, urlTemplate: "javascript:alert('{code}')" }).success).toBe(false);
  });
});

describe("PartWebshopLinkSchema", () => {
  it("allows an empty exact link", () => {
    expect(PartWebshopLinkSchema.parse({ articleCode: " A-1 ", url: "", externalId: "" })).toEqual({
      articleCode: "A-1",
      url: null,
      externalId: null,
    });
  });
});
