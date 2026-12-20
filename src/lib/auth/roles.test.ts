import { describe, expect, it } from "vitest";
import {
  allowedUserActions,
  audienceForVisibility,
  audienceRoles,
  canAccessAdmin,
  canAssignRoles,
  canContribute,
  canEditContent,
  canManageUser,
  canSeeInternal,
  canSeeServiceInfo,
  hasRole,
  ROLES,
  SERVICE_INFO_AUDIENCE,
  notificationAudiences,
  sendableAudiences,
  visibleVisibilities,
} from "./roles";

describe("roles", () => {
  it("visitor (not signed in) sees only public documents, no service info and nothing internal", () => {
    expect(hasRole("VISITOR", "USER")).toBe(false);
    expect(canSeeServiceInfo("VISITOR")).toBe(false);
    expect(canSeeInternal("VISITOR")).toBe(false);
    expect(canAccessAdmin("VISITOR")).toBe(false);
    expect(canContribute("VISITOR")).toBe(false);
    expect(visibleVisibilities("VISITOR")).toEqual(["PUBLIC"]);
  });

  it("service info is confidential: only staff see it, never visitors or regular users", () => {
    expect(canSeeServiceInfo("VISITOR")).toBe(false);
    expect(canSeeServiceInfo("USER")).toBe(false);
    expect(canSeeServiceInfo("EMPLOYEE")).toBe(true);
    expect(canSeeServiceInfo("TECHNICIAN")).toBe(true);
    expect(canSeeServiceInfo("ADMIN")).toBe(true);
    expect(canSeeServiceInfo("SUPER_ADMIN")).toBe(true);
  });

  it("service info notifications never go to regular users", () => {
    expect(audienceRoles(SERVICE_INFO_AUDIENCE)).not.toContain("USER");
    expect(audienceRoles(SERVICE_INFO_AUDIENCE)).toEqual(["EMPLOYEE", "TECHNICIAN", "ADMIN", "SUPER_ADMIN"]);
  });

  it("visitor is not a role that can be assigned", () => {
    expect(ROLES).toEqual(["USER", "EMPLOYEE", "TECHNICIAN", "ADMIN", "SUPER_ADMIN"]);
  });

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

  it("admin upravlja i zaposlenima i serviserima, oni ne upravljaju nikim", () => {
    expect(canManageUser("ADMIN", "EMPLOYEE")).toBe(true);
    expect(canManageUser("ADMIN", "TECHNICIAN")).toBe(true);
    expect(canManageUser("TECHNICIAN", "USER")).toBe(false);
    expect(canManageUser("EMPLOYEE", "USER")).toBe(false);
  });

  it("zaposleni i serviseri ne vide admin panel", () => {
    expect(canAccessAdmin("EMPLOYEE")).toBe(false);
    expect(canAccessAdmin("TECHNICIAN")).toBe(false);
  });

  it("samo Super Admin dodeljuje uloge (admin ne može da napravi admina)", () => {
    expect(canAssignRoles("SUPER_ADMIN")).toBe(true);
    expect(canAssignRoles("ADMIN")).toBe(false);
    expect(canAssignRoles("USER")).toBe(false);
  });
});

describe("interni sadržaj", () => {
  it("korisnik vidi samo javno, zaposleni i ostali vide i interno", () => {
    expect(canSeeInternal("USER")).toBe(false);
    expect(canSeeInternal("EMPLOYEE")).toBe(true);
    expect(canSeeInternal("TECHNICIAN")).toBe(true);
    expect(canSeeInternal("ADMIN")).toBe(true);
    expect(visibleVisibilities("USER")).toEqual(["PUBLIC"]);
    expect(visibleVisibilities("EMPLOYEE")).toEqual(["PUBLIC", "INTERNAL"]);
  });

  it("piše samo serviser i admini, zaposleni samo čita", () => {
    expect(canContribute("USER")).toBe(false);
    expect(canContribute("EMPLOYEE")).toBe(false);
    expect(canContribute("TECHNICIAN")).toBe(true);
    expect(canContribute("ADMIN")).toBe(true);
  });

  it("serviser menja samo svoje, admin sve", () => {
    const technician = { id: "t", role: "TECHNICIAN" as const };
    expect(canEditContent(technician, "t")).toBe(true);
    expect(canEditContent(technician, "other")).toBe(false);
    expect(canEditContent(technician, null)).toBe(false);
    expect(canEditContent({ id: "a", role: "ADMIN" }, "other")).toBe(true);
    expect(canEditContent({ id: "e", role: "EMPLOYEE" }, "e")).toBe(false);
  });
});

describe("obaveštenja", () => {
  it("korisnik ne vidi obaveštenja servisera i zaposlenih", () => {
    expect(notificationAudiences("USER")).toEqual(["EVERYONE"]);
    expect(notificationAudiences("EMPLOYEE")).toEqual(["EVERYONE", "STAFF"]);
    expect(notificationAudiences("TECHNICIAN")).toEqual(["EVERYONE", "STAFF", "TECHNICIANS"]);
  });

  it("primaoci po publici", () => {
    expect(audienceRoles("EVERYONE")).toEqual(["USER", "EMPLOYEE", "TECHNICIAN", "ADMIN", "SUPER_ADMIN"]);
    expect(audienceRoles("STAFF")).toEqual(["EMPLOYEE", "TECHNICIAN", "ADMIN", "SUPER_ADMIN"]);
    expect(audienceRoles("TECHNICIANS")).toEqual(["TECHNICIAN", "ADMIN", "SUPER_ADMIN"]);
  });

  it("serviser šalje samo internim publikama, zaposleni nikome", () => {
    expect(sendableAudiences("TECHNICIAN")).toEqual(["STAFF", "TECHNICIANS"]);
    expect(sendableAudiences("EMPLOYEE")).toEqual([]);
    expect(sendableAudiences("ADMIN")).toContain("EVERYONE");
  });

  it("obaveštenje o internoj stavci ide samo zaposlenima i serviserima", () => {
    expect(audienceForVisibility("INTERNAL")).toBe("STAFF");
    expect(audienceForVisibility("PUBLIC")).toBe("EVERYONE");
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
