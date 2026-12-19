// Limits for sign-in and registration (plain values and functions, easy to test).
export const LIMITS = {
  // After 8 wrong passwords for the same account, or 30 from the same address, wait 15 minutes.
  login: { minutes: 15, perAccount: 8, perIp: 30 },
  // At most 5 registrations from the same address per hour.
  register: { minutes: 60, perIp: 5 },
} as const;

export function overLimit(count: number, max: number): boolean {
  return count >= max;
}

/**
 * The user's IP address from the headers. Render is behind Cloudflare, which sets CF-Connecting-IP itself
 * (a browser can't fake it). X-Forwarded-For can also hold addresses the browser sent,
 * so it is only a fallback.
 */
export function ipFromHeaders(get: (name: string) => string | null): string | null {
  const direct = get("cf-connecting-ip") ?? get("true-client-ip") ?? get("x-real-ip");
  if (direct?.trim()) return direct.trim().slice(0, 64);
  const forwarded = get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded ? forwarded.slice(0, 64) : null;
}
