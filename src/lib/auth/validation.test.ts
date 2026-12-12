import { describe, expect, it } from "vitest";
import { ChangePasswordSchema, LoginSchema, RegisterSchema } from "./validation";

const valid = {
  firstName: " Pera ",
  lastName: "Perić",
  companyName: "Servis DOO",
  countryId: "abc",
  email: "Pera@Example.com",
  username: "Pera.Peric",
  password: "dobralozinka1",
  confirmPassword: "dobralozinka1",
};

describe("RegisterSchema", () => {
  it("prihvata ispravne podatke i normalizuje ih", () => {
    const result = RegisterSchema.parse(valid);
    expect(result.firstName).toBe("Pera");
    expect(result.email).toBe("pera@example.com");
    expect(result.username).toBe("pera.peric");
  });

  it("odbija kratku lozinku i lozinke koje se ne poklapaju", () => {
    expect(RegisterSchema.safeParse({ ...valid, password: "kratka", confirmPassword: "kratka" }).success).toBe(false);
    const mismatch = RegisterSchema.safeParse({ ...valid, confirmPassword: "drugacija123" });
    expect(mismatch.success).toBe(false);
    expect(mismatch.error?.issues[0]?.path).toEqual(["confirmPassword"]);
  });

  it("odbija korisničko ime sa razmakom ili posebnim znakovima", () => {
    expect(RegisterSchema.safeParse({ ...valid, username: "pera peric" }).success).toBe(false);
    expect(RegisterSchema.safeParse({ ...valid, username: "pera@x" }).success).toBe(false);
  });
});

describe("LoginSchema", () => {
  it("korisničko ime ne zavisi od velikih slova", () => {
    expect(LoginSchema.parse({ username: " PERA ", password: "x" }).username).toBe("pera");
  });
});

describe("ChangePasswordSchema", () => {
  it("nova lozinka mora biti različita od stare", () => {
    const result = ChangePasswordSchema.safeParse({
      currentPassword: "dobralozinka1",
      newPassword: "dobralozinka1",
      confirmPassword: "dobralozinka1",
    });
    expect(result.success).toBe(false);
  });
});
