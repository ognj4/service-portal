// Pravila uloga na jednom mestu, kao čiste funkcije (bez baze), da bi se lako testirala.
// USER < EMPLOYEE < TECHNICIAN < ADMIN < SUPER_ADMIN: svaka uloga ima sva prava uloga ispod sebe.
// USER vidi samo javni sadržaj. EMPLOYEE vidi i interni (OEM šifre, interne biltene i dokumente,
// interna obaveštenja), ali ništa ne piše. TECHNICIAN uz to objavljuje svoje servisne informacije,
// dokumente i obaveštenja i menja i briše samo svoje. ADMIN i SUPER_ADMIN upravljaju svime.
import type { NotificationAudience, Role, Visibility } from "@/generated/prisma/enums";
import type { MessageKey } from "@/lib/i18n/translate";

const RANK: Record<Role, number> = {
  USER: 0,
  EMPLOYEE: 1,
  TECHNICIAN: 2,
  ADMIN: 3,
  SUPER_ADMIN: 4,
};

/** Sve uloge, od najniže do najviše (npr. za izbor uloge u admin panelu). */
export const ROLES = (Object.keys(RANK) as Role[]).sort((a, b) => RANK[a] - RANK[b]);

/** Nazivi uloga (engleski ključ iz kataloga prevoda; prikazuju se kao t(ROLE_LABELS[role])). */
export const ROLE_LABELS = {
  USER: "Registered user",
  EMPLOYEE: "Employee",
  TECHNICIAN: "Technician",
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

/** Da li korisnik vidi interni sadržaj: OEM šifre, interne dokumente i biltene, interna obaveštenja. */
export function canSeeInternal(role: Role): boolean {
  return hasRole(role, "EMPLOYEE");
}

/** Vidljivosti sadržaja koje uloga vidi (za uslove upita). */
export function visibleVisibilities(role: Role): Visibility[] {
  return canSeeInternal(role) ? ["PUBLIC", "INTERNAL"] : ["PUBLIC"];
}

/** Da li korisnik objavljuje servisne informacije, dokumente i obaveštenja (serviser i admini). */
export function canContribute(role: Role): boolean {
  return hasRole(role, "TECHNICIAN");
}

/**
 * Da li korisnik sme da menja i briše stavku (servisnu informaciju, dokument, obaveštenje).
 * Admin sve; serviser samo ono što je sam napravio.
 */
export function canEditContent(user: { id: string; role: Role }, createdById: string | null): boolean {
  if (canAccessAdmin(user.role)) return true;
  return canContribute(user.role) && createdById !== null && createdById === user.id;
}

/** Kojim publikama obaveštenja uloga pripada (koja obaveštenja vidi i prima mejlom). */
export function notificationAudiences(role: Role): NotificationAudience[] {
  if (hasRole(role, "TECHNICIAN")) return ["EVERYONE", "STAFF", "TECHNICIANS"];
  if (hasRole(role, "EMPLOYEE")) return ["EVERYONE", "STAFF"];
  return ["EVERYONE"];
}

/** Uloge koje primaju obaveštenje za datu publiku. */
export function audienceRoles(audience: NotificationAudience): Role[] {
  return ROLES.filter((role) => notificationAudiences(role).includes(audience));
}

/** Kome uloga sme da pošalje ručno obaveštenje. Serviser samo internim publikama; admin i svima. */
export function sendableAudiences(role: Role): NotificationAudience[] {
  if (canAccessAdmin(role)) return ["EVERYONE", "STAFF", "TECHNICIANS"];
  if (canContribute(role)) return ["STAFF", "TECHNICIANS"];
  return [];
}

/** Publika obaveštenja o stavci: interna stavka ide samo zaposlenima i serviserima. */
export function audienceForVisibility(visibility: Visibility): NotificationAudience {
  return visibility === "INTERNAL" ? "STAFF" : "EVERYONE";
}

/**
 * Da li `actor` sme da upravlja nalogom korisnika sa ulogom `target`
 * (odobravanje, deaktivacija, reset lozinke).
 * Admin upravlja nalozima ispod sebe (korisnici, zaposleni, serviseri); Super Admin upravlja i adminima.
 */
export function canManageUser(actor: Role, target: Role): boolean {
  if (actor === "SUPER_ADMIN") return true;
  if (actor === "ADMIN") return !hasRole(target, "ADMIN");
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
