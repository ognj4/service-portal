// Granice za prijavu i registraciju (čiste vrednosti i funkcije, lako se testiraju).
export const LIMITS = {
  // Posle 8 pogrešnih lozinki za isti nalog, ili 30 sa iste adrese, čeka se 15 minuta.
  login: { minutes: 15, perAccount: 8, perIp: 30 },
  // Najviše 5 registracija sa iste adrese na sat.
  register: { minutes: 60, perIp: 5 },
} as const;

export function overLimit(count: number, max: number): boolean {
  return count >= max;
}

/**
 * IP adresa korisnika iz zaglavlja. Render je iza Cloudflare-a, koji sam upisuje CF-Connecting-IP
 * (browser ne može da ga podmetne). X-Forwarded-For može da sadrži i adrese koje je poslao browser,
 * pa je samo rezerva.
 */
export function ipFromHeaders(get: (name: string) => string | null): string | null {
  const direct = get("cf-connecting-ip") ?? get("true-client-ip") ?? get("x-real-ip");
  if (direct?.trim()) return direct.trim().slice(0, 64);
  const forwarded = get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded ? forwarded.slice(0, 64) : null;
}
