import { describe, expect, it } from "vitest";
import { ipFromHeaders, LIMITS, loginKeys, loginLimit } from "./limits";

describe("limits", () => {
  const under = { pair: 1, ip: 1, account: 1 };

  it("blocks after the limit for the same username and address", () => {
    expect(loginLimit({ ...under, pair: LIMITS.login.perPair })).toBe("ok");
    expect(loginLimit({ ...under, pair: LIMITS.login.perPair + 1 })).toBe("blocked");
  });

  it("blocks one address trying many usernames", () => {
    expect(loginLimit({ ...under, ip: LIMITS.login.perIp + 1 })).toBe("blocked");
  });

  it("blocks guessing one account from many addresses, but far later than one address", () => {
    expect(LIMITS.login.perAccount).toBeGreaterThan(LIMITS.login.perPair * 5);
    expect(loginLimit({ ...under, account: LIMITS.login.perAccount + 1 })).toBe("account");
    expect(loginLimit({ pair: LIMITS.login.perPair + 1, ip: 1, account: LIMITS.login.perAccount + 1 })).toBe("blocked");
  });

  it("keys by username, also for usernames that don't exist", () => {
    expect(loginKeys(" Pera ", "1.1.1.1")).toEqual({
      pair: "login:pair:pera:1.1.1.1",
      ip: "login:ip:1.1.1.1",
      account: "login:account:pera",
    });
    expect(loginKeys("x".repeat(500), null).account).toHaveLength("login:account:".length + 64);
  });

  it("prefers the address set by Cloudflare", () => {
    const headers = (values: Record<string, string>) => (name: string) => values[name] ?? null;
    expect(ipFromHeaders(headers({ "cf-connecting-ip": "1.1.1.1", "x-forwarded-for": "9.9.9.9, 2.2.2.2" }))).toBe("1.1.1.1");
    expect(ipFromHeaders(headers({ "x-forwarded-for": " 2.2.2.2 , 3.3.3.3" }))).toBe("2.2.2.2");
    expect(ipFromHeaders(headers({}))).toBeNull();
  });
});
