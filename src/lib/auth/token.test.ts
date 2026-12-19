import { describe, expect, it } from "vitest";
import { generateSessionToken, hashSessionToken } from "./token";

describe("session token", () => {
  it("svaki token je nov i dovoljno dugačak", () => {
    const a = generateSessionToken();
    expect(a).not.toBe(generateSessionToken());
    expect(a.length).toBeGreaterThanOrEqual(43); // 32 bytes
  });

  it("u bazu ide hash, ne sam token", () => {
    const token = generateSessionToken();
    const hash = hashSessionToken(token);
    expect(hash).not.toContain(token);
    expect(hash).toBe(hashSessionToken(token));
  });
});
