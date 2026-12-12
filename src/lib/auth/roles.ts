// Pravila uloga na jednom mestu, kao čiste funkcije (bez baze), da bi se lako testirala.
// USER < ADMIN < SUPER_ADMIN: svaka uloga ima sva prava uloga ispod sebe.
import type { Role } from "@/generated/prisma/enums";

const RANK: Record<Role, number> = {
  USER: 0,
  ADMIN: 1,
  SUPER_ADMIN: 2,
};

export const ROLE_LABELS: Record<Role, string> = {
  USER: "Registered user",
  ADMIN: "Admin",
  SUPER_ADMIN: "Super Admin",
};

/** Da li uloga ima bar prava uloge `required`. */
export function hasRole(role: Role, required: Role): boolean {
  return RANK[role] >= RANK[required];
}

/** Da li korisnik vidi admin panel. */
export function canAccessAdmin(role: Role): boolean {
  return hasRole(role, "ADMIN");
}

/**
 * Da li `actor` sme da upravlja nalogom korisnika sa ulogom `target`
 * (odobravanje, deaktivacija, reset lozinke).
 * Admin upravlja samo običnim korisnicima; Super Admin upravlja i adminima.
 */
export function canManageUser(actor: Role, target: Role): boolean {
  if (actor === "SUPER_ADMIN") return true;
  if (actor === "ADMIN") return target === "USER";
  return false;
}

/** Samo Super Admin dodeljuje i oduzima uloge. Admin ne može da napravi drugog admina. */
export function canAssignRoles(actor: Role): boolean {
  return actor === "SUPER_ADMIN";
}
