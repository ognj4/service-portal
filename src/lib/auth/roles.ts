// Pravila uloga na jednom mestu, kao čiste funkcije (bez baze), da bi se lako testirala.
// USER < ADMIN < SUPER_ADMIN: svaka uloga ima sva prava uloga ispod sebe.
import type { Role } from "@/generated/prisma/enums";
import type { MessageKey } from "@/lib/i18n/translate";

const RANK: Record<Role, number> = {
  USER: 0,
  ADMIN: 1,
  SUPER_ADMIN: 2,
};

/** Nazivi uloga (engleski ključ iz kataloga prevoda; prikazuju se kao t(ROLE_LABELS[role])). */
export const ROLE_LABELS = {
  USER: "Registered user",
  ADMIN: "Admin",
  SUPER_ADMIN: "Super Admin",
} as const satisfies Record<Role, MessageKey>;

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

export type UserActionTarget = { id: string; role: Role; status: "PENDING" | "ACTIVE" | "DEACTIVATED" };

/**
 * Koje akcije `actor` sme da uradi nad nalogom `target` (admin panel, stranica korisnika).
 * Isto pravilo koristi i interfejs (koja dugmad se vide) i server (da li se akcija izvršava).
 * Niko ne menja sopstveni nalog odavde, da Super Admin slučajno ne zaključa sam sebe.
 */
export function allowedUserActions(actor: { id: string; role: Role }, target: UserActionTarget) {
  const manage = actor.id !== target.id && canManageUser(actor.role, target.role);
  return {
    approve: manage && target.status === "PENDING",
    deactivate: manage && target.status !== "DEACTIVATED",
    reactivate: manage && target.status === "DEACTIVATED",
    resetPassword: manage && target.status !== "PENDING",
    changeRole: actor.id !== target.id && canAssignRoles(actor.role),
  };
}
