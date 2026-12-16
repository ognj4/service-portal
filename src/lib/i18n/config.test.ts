import { describe, expect, it } from "vitest";
import { localeForCountry, localeFromAcceptLanguage, resolveLocale } from "./config";

describe("locale selection", () => {
  it("picks the default language by country", () => {
    expect(localeForCountry("SI")).toBe("sl");
    expect(localeForCountry("rs")).toBe("sr");
    expect(localeForCountry("HR")).toBe("sr");
    expect(localeForCountry("DE")).toBe("en");
    expect(localeForCountry(null)).toBe("en");
  });

  it("reads the browser language", () => {
    expect(localeFromAcceptLanguage("sl-SI,sl;q=0.9,en;q=0.8")).toBe("sl");
    expect(localeFromAcceptLanguage("de-DE,de;q=0.9,en;q=0.5")).toBe("en");
    expect(localeFromAcceptLanguage("en;q=0.5,hr;q=0.9")).toBe("sr");
    expect(localeFromAcceptLanguage("fr-FR")).toBe("en");
    expect(localeFromAcceptLanguage("")).toBe("sr");
    expect(localeFromAcceptLanguage(null)).toBe("sr");
  });

  it("prefers the cookie", () => {
    expect(resolveLocale("en", "sl")).toBe("en");
    expect(resolveLocale("xx", "sl")).toBe("sl");
    expect(resolveLocale(undefined, undefined)).toBe("sr");
  });
});
