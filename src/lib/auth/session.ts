// Creating and deleting sessions (sign-in and sign-out).
// A cookie can only be changed in a Server Action or Route Handler, not in a page,
// so these functions are called only from src/app/[lang]/(auth)/actions.ts and similar.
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

  // On the way we delete this user's expired sessions so the table doesn't fill up.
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
    httpOnly: true, // JavaScript in the browser can't read it (protects against XSS theft)
    secure: process.env.NODE_ENV === "production", // HTTPS only on Render
    sameSite: "lax", // other sites can't send forms in our name (CSRF)
    path: "/",
    expires: expiresAt,
  });
}

/** Deletes the current session from the database and the cookie from the browser. */
export async function deleteCurrentSession(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (token) {
    await db.session.deleteMany({ where: { tokenHash: hashSessionToken(token) } });
  }
  cookieStore.delete(SESSION_COOKIE);
}

/** Signs the user out on all devices except (optionally) the current one. */
export async function deleteOtherSessions(userId: string): Promise<void> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  await db.session.deleteMany({
    where: {
      userId,
      ...(token ? { NOT: { tokenHash: hashSessionToken(token) } } : {}),
    },
  });
}
