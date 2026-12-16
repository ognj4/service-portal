// Data Access Layer: JEDINO mesto gde aplikacija saznaje ko je prijavljen.
// Svaka zaštićena stranica i svaki Server Action pozivaju requireUser/requireAdmin
// na serveru. Sakrivanje dugmića u interfejsu nije zaštita; ovo jeste.
import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import type { Role } from "@/generated/prisma/enums";
import { canAccessAdmin, canContribute, hasRole } from "./roles";
import { SESSION_COOKIE, hashSessionToken } from "./token";

/** Samo ono što stranicama treba; hash lozinke i slično nikad ne izlaze odavde. */
export type CurrentUser = {
  id: string;
  username: string;
  firstName: string;
  lastName: string;
  role: Role;
  mustChangePassword: boolean;
  countryId: string; // tržište korisnika (npr. za webshop njegove zemlje)
};

/**
 * Prijavljeni korisnik ili null. Sesija važi samo ako nije istekla i ako je nalog ACTIVE,
 * pa deaktivacija odmah izbacuje korisnika čak i kad mu kolačić još važi.
 * `cache` znači: u jednom renderovanju stranice baza se pita samo jednom.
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
          countryId: true,
        },
      },
    },
  });

  if (!session || session.expiresAt < new Date() || session.user.status !== "ACTIVE") {
    return null;
  }

  const { id, username, firstName, lastName, role, mustChangePassword, countryId } = session.user;
  return { id, username, firstName, lastName, role, mustChangePassword, countryId };
});

/**
 * Traži prijavljenog korisnika; ako ga nema, šalje na /login.
 * Ako mora da promeni privremenu lozinku, šalje ga na /change-password.
 */
export async function requireUser(options?: { allowPasswordChange?: boolean }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword && !options?.allowPasswordChange) redirect("/change-password");
  return user;
}

/** Admin ili Super Admin. Ostali se vraćaju na početnu stranu. */
export async function requireAdmin() {
  const user = await requireUser();
  if (!canAccessAdmin(user.role)) redirect("/");
  return user;
}

/**
 * Serviser ili admin: objavljuje servisne informacije, dokumente i obaveštenja.
 * Serviser dobija samo te delove admin panela i menja samo svoje stavke (canEditContent).
 */
export async function requireContributor() {
  const user = await requireUser();
  if (!canContribute(user.role)) redirect("/");
  return user;
}

/** Samo Super Admin. */
export async function requireSuperAdmin() {
  const user = await requireUser();
  if (!hasRole(user.role, "SUPER_ADMIN")) redirect("/");
  return user;
}
