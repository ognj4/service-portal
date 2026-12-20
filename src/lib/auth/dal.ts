// Data Access Layer: the ONLY place where the app finds out who is signed in.
// Every page and Server Action calls getViewer, requireUser or requireAdmin on the server.
// Hiding buttons in the UI is not protection; this is.
import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import type { Role } from "@/generated/prisma/enums";
import { canAccessAdmin, canContribute, canSeeServiceInfo, hasRole, type ViewerRole } from "./roles";
import { SESSION_COOKIE, hashSessionToken } from "./token";

/** Only what pages need; the password hash and similar never leave this file. */
export type CurrentUser = {
  id: string;
  username: string;
  firstName: string;
  lastName: string;
  role: Role;
  mustChangePassword: boolean;
  countryCode: string | null; // user's market (e.g. which webshop comes first); null for newer accounts
};

/** Whoever is looking at a page: the signed-in user, or a visitor (user is null, role is VISITOR). */
export type Viewer = { user: CurrentUser | null; role: ViewerRole };

/**
 * The signed-in user or null. A session is valid only if it hasn't expired and the account is ACTIVE,
 * so deactivation signs the user out right away even if their cookie is still valid.
 * `cache` means the database is asked only once per page render.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const session = await db.session.findUnique({
    where: { tokenHash: hashSessionToken(token) },
    select: {
      expiresAt: true,
      user: {
        select: {
          id: true,
          username: true,
          firstName: true,
          lastName: true,
          role: true,
          status: true,
          mustChangePassword: true,
          country: { select: { code: true } },
        },
      },
    },
  });

  if (!session || session.expiresAt < new Date() || session.user.status !== "ACTIVE") {
    return null;
  }

  const { id, username, firstName, lastName, role, mustChangePassword, country } = session.user;
  return { id, username, firstName, lastName, role, mustChangePassword, countryCode: country?.code ?? null };
});

/**
 * For pages that visitors may open without signing in (home, catalog, parts, search).
 * Returns the signed-in user, or a visitor. What a visitor may see is decided by the role
 * (see roles.ts), so every query on such a page must filter by `role`.
 * A signed-in user with a temporary password still has to change it first.
 */
export async function getViewer(): Promise<Viewer> {
  const user = await getCurrentUser();
  if (!user) return { user: null, role: "VISITOR" };
  if (user.mustChangePassword) redirect("/change-password");
  return { user, role: user.role };
}

/**
 * Requires a signed-in user; without one, sends them to /login.
 * If they must change a temporary password, sends them to /change-password.
 */
export async function requireUser(options?: { allowPasswordChange?: boolean }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword && !options?.allowPasswordChange) redirect("/change-password");
  return user;
}

/** Admin or Super Admin. Everyone else goes back to the home page. */
export async function requireAdmin() {
  const user = await requireUser();
  if (!canAccessAdmin(user.role)) redirect("/");
  return user;
}

/**
 * Technician or admin: posts service info, documents and notifications.
 * Technicians get only those parts of the admin panel and edit only their own items (canEditContent).
 */
export async function requireContributor() {
  const user = await requireUser();
  if (!canContribute(user.role)) redirect("/");
  return user;
}

/** Staff (employee, technician, admin): service info is confidential. Regular users go back to the home page. */
export async function requireServiceInfoAccess() {
  const user = await requireUser();
  if (!canSeeServiceInfo(user.role)) redirect("/");
  return user;
}

/** Super Admin only. */
export async function requireSuperAdmin() {
  const user = await requireUser();
  if (!hasRole(user.role, "SUPER_ADMIN")) redirect("/");
  return user;
}
