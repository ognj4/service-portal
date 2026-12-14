import { describe, expect, it } from "vitest";
import { ipFromHeaders, LIMITS, overLimit } from "./limits";

describe("limits", () => {
  it("blocks at the limit", () => {
    expect(overLimit(LIMITS.login.perAccount - 1, LIMITS.login.perAccount)).toBe(false);
    expect(overLimit(LIMITS.login.perAccount, LIMITS.login.perAccount)).toBe(true);
  });

  it("prefers the address set by Cloudflare", () => {
    const headers = (values: Record<string, string>) => (name: string) => values[name] ?? null;
    expect(ipFromHeaders(headers({ "cf-connecting-ip": "1.1.1.1", "x-forwarded-for": "9.9.9.9, 2.2.2.2" }))).toBe("1.1.1.1");
    expect(ipFromHeaders(headers({ "x-forwarded-for": " 2.2.2.2 , 3.3.3.3" }))).toBe("2.2.2.2");
    expect(ipFromHeaders(headers({}))).toBeNull();
  });
});
