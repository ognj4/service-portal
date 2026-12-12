import { describe, expect, it } from "vitest";
import { allowedUserActions, canAccessAdmin, canAssignRoles, canManageUser, hasRole } from "./roles";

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

describe("allowedUserActions", () => {
  const admin = { id: "a", role: "ADMIN" as const };
  const superAdmin = { id: "s", role: "SUPER_ADMIN" as const };

  it("admin odobrava korisnika na čekanju, ali ne menja uloge", () => {
    const actions = allowedUserActions(admin, { id: "u", role: "USER", status: "PENDING" });
    expect(actions.approve).toBe(true);
    expect(actions.resetPassword).toBe(false);
    expect(actions.changeRole).toBe(false);
  });

  it("admin ne dira drugog admina", () => {
    const actions = allowedUserActions(admin, { id: "b", role: "ADMIN", status: "ACTIVE" });
    expect(Object.values(actions).every((allowed) => !allowed)).toBe(true);
  });

  it("Super Admin upravlja adminom i menja mu ulogu", () => {
    const actions = allowedUserActions(superAdmin, { id: "a", role: "ADMIN", status: "ACTIVE" });
    expect(actions.deactivate).toBe(true);
    expect(actions.resetPassword).toBe(true);
    expect(actions.changeRole).toBe(true);
  });

  it("niko ne menja sopstveni nalog iz admin panela", () => {
    const actions = allowedUserActions(superAdmin, { id: "s", role: "SUPER_ADMIN", status: "ACTIVE" });
    expect(Object.values(actions).every((allowed) => !allowed)).toBe(true);
  });

  it("deaktiviran nalog može samo da se ponovo aktivira", () => {
    const actions = allowedUserActions(admin, { id: "u", role: "USER", status: "DEACTIVATED" });
    expect(actions.reactivate).toBe(true);
    expect(actions.deactivate).toBe(false);
  });
});
