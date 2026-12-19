// Limits for sign-in, registration and password change (plain values and functions, easy to test).
// The counters live in the AuthThrottle table (src/lib/auth/rate-limit.ts).
export const LIMITS = {
  login: {
    minutes: 15,
    // Same username from the same address: the usual guessing. Blocks only that pair,
    // so an attacker can't lock the real owner out from another network.
    perPair: 5,
    // From one address, over all usernames (trying one password on many accounts).
    perIp: 30,
    // One username from all addresses together (an attack spread over many addresses).
    // High enough that someone else can't easily lock the account, low enough to stop guessing.
    perAccount: 50,
  },
  // Registration attempts (also failed ones, e.g. "username taken") from one address per hour.
  register: { minutes: 60, perIp: 20 },
  // Wrong current password on the change-password form, per account.
  passwordChange: { minutes: 15, perAccount: 5 },
} as const;

/** Keys of the counters for one sign-in attempt. The username is used even if no such account exists,
 *  so the limits behave the same for real and made-up usernames. */
export function loginKeys(username: string, ip: string | null) {
  const name = username.trim().toLowerCase().slice(0, 64);
  const address = ip ?? "unknown";
  return {
    pair: `login:pair:${name}:${address}`,
    ip: `login:ip:${address}`,
    account: `login:account:${name}`,
  };
}

/**
 * Whether a sign-in attempt is over a limit, given the counts after adding this attempt.
 * "account" means only the per-account limit is hit (an attack spread over many addresses):
 * the owner can still sign in from an address they used before (see the sign-in action).
 */
export function loginLimit(counts: { pair: number; ip: number; account: number }): "ok" | "blocked" | "account" {
  if (counts.pair > LIMITS.login.perPair || counts.ip > LIMITS.login.perIp) return "blocked";
  if (counts.account > LIMITS.login.perAccount) return "account";
  return "ok";
}

/**
 * The user's IP address from the headers. Render is behind Cloudflare, which sets CF-Connecting-IP itself
 * (a browser can't fake it when the request comes through Cloudflare). X-Forwarded-For can also hold
 * addresses the browser sent, so it is only a fallback. Same rules as server/request-gate.mjs.
 */
export function ipFromHeaders(get: (name: string) => string | null): string | null {
  const direct = get("cf-connecting-ip") ?? get("true-client-ip") ?? get("x-real-ip");
  if (direct?.trim()) return direct.trim().slice(0, 64);
  const forwarded = get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded ? forwarded.slice(0, 64) : null;
}
