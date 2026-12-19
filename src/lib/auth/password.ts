// Password hashing with scrypt (built into Node, no extra packages).
// A hash is one-way: the password can't be recovered from it, only checked.
// The salt is random for every password, so two equal passwords have different hashes.
//
// Stored format: scrypt$N$r$p$salt$hash (everything needed for the check is in one field).
//
// This file has NO "server-only" on purpose, because the first Super Admin script uses it too.
import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCallback) as (
  password: string,
  salt: Buffer,
  keylen: number,
  options: { N: number; r: number; p: number; maxmem: number },
) => Promise<Buffer>;

const N = 2 ** 15; // cost: higher = slower for an attacker (and for us)
const R = 8;
const P = 1;
const KEY_LENGTH = 64;
const MAX_MEM = 64 * 1024 * 1024;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, KEY_LENGTH, { N, r: R, p: P, maxmem: MAX_MEM });
  return ["scrypt", N, R, P, salt.toString("base64"), hash.toString("base64")].join("$");
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algorithm, n, r, p, saltB64, hashB64] = stored.split("$");
  if (algorithm !== "scrypt" || !saltB64 || !hashB64) return false;

  const expected = Buffer.from(hashB64, "base64");
  const actual = await scrypt(password, Buffer.from(saltB64, "base64"), expected.length, {
    N: Number(n),
    r: Number(r),
    p: Number(p),
    maxmem: MAX_MEM,
  });
  // timingSafeEqual takes the same time no matter where the first difference is,
  // so an attacker can't guess the hash by measuring response time.
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

// A hash that matches no password. We use it when the username doesn't exist,
// so sign-in takes as long as for a real user (an attacker can't learn which usernames exist).
export const DUMMY_PASSWORD_HASH =
  "scrypt$32768$8$1$AAAAAAAAAAAAAAAAAAAAAA==$" + Buffer.alloc(64).toString("base64");

// Temporary password an admin gives a user (also used by the first Super Admin script).
// No look-alike characters (0/O, 1/l/I), so it is easier to copy.
export function generateTemporaryPassword(length = 12): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(length);
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
}
