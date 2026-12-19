import { describe, expect, it } from "vitest";
import { isValidSupportPhone, pickSupportPhone, telHref, type SupportPhone } from "./support-phones";

const RS: SupportPhone = { country: "RS", phone: "+381 11 111 1111" };
const SI: SupportPhone = { country: "SI", phone: "+386 1 222 2222" };
const INTL: SupportPhone = { country: null, phone: "+381 11 999 9999" };
const phones = [RS, SI, INTL];

describe("pickSupportPhone", () => {
  it("prefers the country the visitor picked", () => {
    expect(pickSupportPhone(phones, { chosen: "SI", userCountry: "RS", ipCountry: "RS" })).toBe(SI);
    expect(pickSupportPhone(phones, { chosen: "INTL", userCountry: "RS" })).toBe(INTL);
  });

  it("then the user's country, the IP country and the site language", () => {
    expect(pickSupportPhone(phones, { userCountry: "si", ipCountry: "RS" })).toBe(SI);
    expect(pickSupportPhone(phones, { ipCountry: "SI", localeCountry: "RS" })).toBe(SI);
    expect(pickSupportPhone(phones, { ipCountry: "DE", localeCountry: "RS" })).toBe(RS);
  });

  it("skips countries without a number and falls back to the international one", () => {
    expect(pickSupportPhone(phones, { chosen: "HR", ipCountry: "DE" })).toBe(INTL);
    expect(pickSupportPhone([RS], { ipCountry: "DE" })).toBe(RS);
    expect(pickSupportPhone([], {})).toBeNull();
  });
});

describe("isValidSupportPhone", () => {
  it("accepts usual phone formats", () => {
    expect(isValidSupportPhone("+381 11 000 0000")).toBe(true);
    expect(isValidSupportPhone("011/123-456")).toBe(true);
  });

  it("rejects text and too short numbers", () => {
    expect(isValidSupportPhone("call us")).toBe(false);
    expect(isValidSupportPhone("+38")).toBe(false);
  });
});

describe("telHref", () => {
  it("keeps only digits and the plus sign", () => {
    expect(telHref("+381 11 000-0000")).toBe("tel:+381110000000");
  });
});
