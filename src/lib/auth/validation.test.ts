import { describe, expect, it } from "vitest";
import { ChangePasswordSchema, LoginSchema, RegisterSchema, passwordProblem } from "./validation";

const valid = {
  firstName: " Pera ",
  lastName: "Perić",
  companyName: "Servis DOO",
  language: "sr",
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

  it("accepts an empty company and rejects an unknown language", () => {
    expect(RegisterSchema.parse({ ...valid, companyName: "  " }).companyName).toBeNull();
    expect(RegisterSchema.safeParse({ ...valid, language: "de" }).success).toBe(false);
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

  it("refuses an endless password or username before it reaches the hash", () => {
    expect(LoginSchema.safeParse({ username: "pera", password: "x".repeat(201) }).success).toBe(false);
    expect(LoginSchema.safeParse({ username: "p".repeat(65), password: "x" }).success).toBe(false);
    expect(LoginSchema.safeParse({ username: "pera", password: "x".repeat(200) }).success).toBe(true);
  });
});

describe("passwordProblem", () => {
  it("refuses passwords with the username or email name", () => {
    expect(passwordProblem("pera.peric2024!", ["pera.peric", "pera@example.com"])).toMatch(/username or email/);
    expect(passwordProblem("xxPERAyy1234", [null, "pera@example.com"])).toMatch(/username or email/);
  });

  it("refuses well-known and one-character passwords", () => {
    expect(passwordProblem("1234567890")).toMatch(/easy to guess/);
    expect(passwordProblem("Password123")).toMatch(/easy to guess/);
    expect(passwordProblem("aaaaaaaaaaaa")).toMatch(/easy to guess/);
    expect(passwordProblem("abababababab")).toMatch(/easy to guess/);
  });

  it("accepts a normal password", () => {
    expect(passwordProblem("dobralozinka1", ["pera.peric", "pera@example.com"])).toBeNull();
  });

  it("is checked at registration", () => {
    const result = RegisterSchema.safeParse({ ...valid, password: "pera.peric99", confirmPassword: "pera.peric99" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["password"]);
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
