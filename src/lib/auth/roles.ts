// All role rules live here as plain functions (no database), so they are easy to test.
// VISITOR < USER < EMPLOYEE < TECHNICIAN < ADMIN < SUPER_ADMIN. Each role has every right of the roles below it.
// VISITOR is not a stored role: it is anyone browsing without signing in. A visitor sees public
// documents, devices, drawings and parts, but no service info and nothing internal.
// USER (a registered customer) sees the same plus favorites and notifications, but still no service info:
// service info and bulletins are confidential and only for staff. EMPLOYEE also sees all service info and
// internal content (OEM numbers, internal documents, internal notifications) but can't edit anything. TECHNICIAN also posts
// service info, documents and notifications, and edits or deletes only their own. ADMIN and
// SUPER_ADMIN manage everything.
import type { NotificationAudience, Role, Visibility } from "@/generated/prisma/enums";
import type { MessageKey } from "@/lib/i18n/translate";

/** Role of whoever is looking at a page: a signed-in user's role, or VISITOR when nobody is signed in. */
export type ViewerRole = Role | "VISITOR";

const RANK: Record<ViewerRole, number> = {
  VISITOR: -1,
  USER: 0,
  EMPLOYEE: 1,
  TECHNICIAN: 2,
  ADMIN: 3,
  SUPER_ADMIN: 4,
};

/** All stored roles, lowest first (e.g. for the role picker in the admin panel). VISITOR is not one of them. */
export const ROLES = (Object.keys(RANK) as ViewerRole[])
  .filter((role): role is Role => role !== "VISITOR")
  .sort((a, b) => RANK[a] - RANK[b]);

/** Role names (English key from the translation catalog; shown as t(ROLE_LABELS[role])). */
export const ROLE_LABELS = {
  USER: "Registered user",
  EMPLOYEE: "Employee",
  TECHNICIAN: "Technician",
  ADMIN: "Admin",
  SUPER_ADMIN: "Super Admin",
} as const satisfies Record<Role, MessageKey>;

/** True when `role` has at least the rights of `required`. */
export function hasRole(role: ViewerRole, required: Role): boolean {
  return RANK[role] >= RANK[required];
}

/** Can see the admin panel. */
export function canAccessAdmin(role: ViewerRole): boolean {
  return hasRole(role, "ADMIN");
}

/** Can see internal content: OEM numbers, internal documents and bulletins, internal notifications. */
export function canSeeInternal(role: ViewerRole): boolean {
  return hasRole(role, "EMPLOYEE");
}

/**
 * Can see service info and bulletins at all (pages, search, product page, files, notifications).
 * Confidential: only staff (employees, technicians, admins). Visitors and regular users never can, even public ones.
 */
export function canSeeServiceInfo(role: ViewerRole): boolean {
  return hasRole(role, "EMPLOYEE");
}

/** Content visibilities this role can see (for query filters). */
export function visibleVisibilities(role: ViewerRole): Visibility[] {
  return canSeeInternal(role) ? ["PUBLIC", "INTERNAL"] : ["PUBLIC"];
}

/** Posts service info, documents and notifications (technicians and admins). */
export function canContribute(role: ViewerRole): boolean {
  return hasRole(role, "TECHNICIAN");
}

/**
 * Whether the user may edit and delete an item (service info, document, notification).
 * Admins anything; technicians only what they created.
 */
export function canEditContent(user: { id: string; role: Role }, createdById: string | null): boolean {
  if (canAccessAdmin(user.role)) return true;
  return canContribute(user.role) && createdById !== null && createdById === user.id;
}

/** Notification audiences a role belongs to (which notifications it sees and gets by email). */
export function notificationAudiences(role: Role): NotificationAudience[] {
  if (hasRole(role, "TECHNICIAN")) return ["EVERYONE", "STAFF", "TECHNICIANS"];
  if (hasRole(role, "EMPLOYEE")) return ["EVERYONE", "STAFF"];
  return ["EVERYONE"];
}

/** Roles that get a notification for the given audience. */
export function audienceRoles(audience: NotificationAudience): Role[] {
  return ROLES.filter((role) => notificationAudiences(role).includes(audience));
}

/** Who a role may send a hand-written notification to. Technicians only internal audiences; admins everyone. */
export function sendableAudiences(role: Role): NotificationAudience[] {
  if (canAccessAdmin(role)) return ["EVERYONE", "STAFF", "TECHNICIANS"];
  if (canContribute(role)) return ["STAFF", "TECHNICIANS"];
  return [];
}

/** Service info is only for staff, so its notifications always go to employees and technicians, never to regular users. */
export const SERVICE_INFO_AUDIENCE = "STAFF" satisfies NotificationAudience;

/** Audience of a notification about an item: an internal item goes only to employees and technicians. */
export function audienceForVisibility(visibility: Visibility): NotificationAudience {
  return visibility === "INTERNAL" ? "STAFF" : "EVERYONE";
}

/**
 * Whether `actor` may manage the account of a user with role `target`
 * (approve, deactivate, reset password).
 * Admins manage accounts below them (users, employees, technicians); a Super Admin also manages admins.
 */
export function canManageUser(actor: Role, target: Role): boolean {
  if (actor === "SUPER_ADMIN") return true;
  if (actor === "ADMIN") return !hasRole(target, "ADMIN");
  return false;
}

/** Only a Super Admin assigns and removes roles. An admin can't make another admin. */
export function canAssignRoles(actor: Role): boolean {
  return actor === "SUPER_ADMIN";
}

export type UserActionTarget = { id: string; role: Role; status: "PENDING" | "ACTIVE" | "DEACTIVATED" };

/**
 * Which actions `actor` may take on the account `target` (admin panel, user page).
 * The UI (which buttons show) and the server (whether the action runs) use the same rule.
 * Nobody changes their own account from here, so a Super Admin can't lock themselves out by mistake.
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
