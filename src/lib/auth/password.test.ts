import { describe, expect, it } from "vitest";
import {
  DUMMY_PASSWORD_HASH,
  generateTemporaryPassword,
  hashPassword,
  verifyPassword,
} from "./password";

describe("password", () => {
  it("prihvata tačnu i odbija pogrešnu lozinku", async () => {
    const hash = await hashPassword("tajna-lozinka-1");
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("tajna-lozinka-1", hash)).toBe(true);
    expect(await verifyPassword("tajna-lozinka-2", hash)).toBe(false);
  });

  it("ista lozinka daje različit hash (nasumična so)", async () => {
    expect(await hashPassword("ista")).not.toBe(await hashPassword("ista"));
  });

  it("lažni hash ne odgovara nijednoj lozinki", async () => {
    expect(await verifyPassword("", DUMMY_PASSWORD_HASH)).toBe(false);
    expect(await verifyPassword("bilo-sta", "nije-hash")).toBe(false);
  });

  it("privremena lozinka nema slične znakove", () => {
    const password = generateTemporaryPassword();
    expect(password).toHaveLength(12);
    expect(password).not.toMatch(/[0O1lI]/);
  });
});
