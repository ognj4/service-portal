// Pravljenje i brisanje sesija (prijava i odjava).
// Kolačić može da se menja samo u Server Action-u ili Route Handler-u, ne u stranici,
// zato se ove funkcije pozivaju samo iz src/app/(auth)/actions.ts i sličnih.
import "server-only";
import { cookies, headers } from "next/headers";
import { db } from "@/lib/db";
import {
  SESSION_COOKIE,
  SESSION_DURATION_MS,
  generateSessionToken,
  hashSessionToken,
} from "./token";
import { ipFromHeaders } from "./limits";

export async function clientIp(): Promise<string | null> {
  const requestHeaders = await headers();
  return ipFromHeaders((name) => requestHeaders.get(name));
}

export async function createSession(userId: string): Promise<void> {
  const token = generateSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);
  const requestHeaders = await headers();

  // Usput brišemo istekle sesije ovog korisnika da se tabela ne puni.
  await db.session.deleteMany({ where: { userId, expiresAt: { lt: new Date() } } });
  await db.session.create({
    data: {
      tokenHash: hashSessionToken(token),
      expiresAt,
      userId,
      ipAddress: await clientIp(),
      userAgent: requestHeaders.get("user-agent")?.slice(0, 300) ?? null,
    },
  });

  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true, // JavaScript u browseru ne može da ga pročita (zaštita od XSS krađe)
    secure: process.env.NODE_ENV === "production", // samo preko HTTPS-a na Renderu
    sameSite: "lax", // drugi sajtovi ne mogu da šalju forme u naše ime (CSRF)
    path: "/",
    expires: expiresAt,
  });
}

/** Briše trenutnu sesiju iz baze i kolačić iz browsera. */
export async function deleteCurrentSession(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (token) {
    await db.session.deleteMany({ where: { tokenHash: hashSessionToken(token) } });
  }
  cookieStore.delete(SESSION_COOKIE);
}

/** Odjavljuje korisnika sa svih uređaja, osim (opciono) trenutnog. */
export async function deleteOtherSessions(userId: string): Promise<void> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  await db.session.deleteMany({
    where: {
      userId,
      ...(token ? { NOT: { tokenHash: hashSessionToken(token) } } : {}),
    },
  });
}
