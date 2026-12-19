// Session token: a random string the browser keeps in a cookie.
// Only its SHA-256 hash goes into the database, so a stolen copy of the database gives no access to accounts.
import { createHash, randomBytes } from "node:crypto";

export const SESSION_COOKIE = "sp_session";
export const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000; // 7 days, then a new sign-in

export function generateSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
