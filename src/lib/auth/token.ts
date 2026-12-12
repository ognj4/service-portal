// Token sesije: nasumičan niz koji browser čuva u kolačiću.
// U bazu ide samo njegov SHA-256 hash, pa ukradena kopija baze ne daje pristup nalozima.
import { createHash, randomBytes } from "node:crypto";

export const SESSION_COOKIE = "sp_session";
export const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000; // 7 dana, posle toga nova prijava

export function generateSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
