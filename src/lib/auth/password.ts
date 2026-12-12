// Hash lozinki pomoću scrypt-a (ugrađen u Node, bez dodatnih paketa).
// Hash je jednosmeran: iz njega se lozinka ne može vratiti, može se samo proveriti.
// "So" (salt) je nasumičan za svaku lozinku, pa dve iste lozinke imaju različit hash.
//
// Format zapisa u bazi: scrypt$N$r$p$so$hash (sve što treba za proveru je u jednom polju).
//
// Ovaj fajl namerno NEMA "server-only" jer ga koristi i skripta za prvog Super Admina.
import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCallback) as (
  password: string,
  salt: Buffer,
  keylen: number,
  options: { N: number; r: number; p: number; maxmem: number },
) => Promise<Buffer>;

const N = 2 ** 15; // cena: veće = sporije za napadača (i za nas)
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
  // timingSafeEqual poredi za isto vreme bez obzira gde je prva razlika,
  // pa napadač ne može da pogađa hash merenjem brzine odgovora.
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

// Hash koji ne odgovara nijednoj lozinki. Koristimo ga kad korisničko ime ne postoji,
// da prijava traje isto kao i za postojećeg korisnika (napadač ne sazna koja imena postoje).
export const DUMMY_PASSWORD_HASH =
  "scrypt$32768$8$1$AAAAAAAAAAAAAAAAAAAAAA==$" + Buffer.alloc(64).toString("base64");

// Privremena lozinka koju admin daje korisniku (i skripta za prvog Super Admina).
// Bez sličnih znakova (0/O, 1/l/I) da se lakše prepiše.
export function generateTemporaryPassword(length = 12): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(length);
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
}
