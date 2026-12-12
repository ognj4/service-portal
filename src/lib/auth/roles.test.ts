import { describe, expect, it } from "vitest";
import { canAccessAdmin, canAssignRoles, canManageUser, hasRole } from "./roles";

describe("roles", () => {
  it("viša uloga ima prava niže", () => {
    expect(hasRole("SUPER_ADMIN", "ADMIN")).toBe(true);
    expect(hasRole("ADMIN", "USER")).toBe(true);
    expect(hasRole("USER", "ADMIN")).toBe(false);
    expect(hasRole("ADMIN", "SUPER_ADMIN")).toBe(false);
  });

  it("običan korisnik ne vidi admin panel", () => {
    expect(canAccessAdmin("USER")).toBe(false);
    expect(canAccessAdmin("ADMIN")).toBe(true);
    expect(canAccessAdmin("SUPER_ADMIN")).toBe(true);
  });

  it("admin upravlja samo običnim korisnicima", () => {
    expect(canManageUser("ADMIN", "USER")).toBe(true);
    expect(canManageUser("ADMIN", "ADMIN")).toBe(false);
    expect(canManageUser("ADMIN", "SUPER_ADMIN")).toBe(false);
    expect(canManageUser("SUPER_ADMIN", "ADMIN")).toBe(true);
    expect(canManageUser("USER", "USER")).toBe(false);
  });

  it("samo Super Admin dodeljuje uloge (admin ne može da napravi admina)", () => {
    expect(canAssignRoles("SUPER_ADMIN")).toBe(true);
    expect(canAssignRoles("ADMIN")).toBe(false);
    expect(canAssignRoles("USER")).toBe(false);
  });
});
