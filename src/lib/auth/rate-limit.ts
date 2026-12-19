// Attempt counters for sign-in, registration and password change, kept in the AuthThrottle table.
// Each attempt raises its counters in ONE SQL statement before the password is checked, so 60 parallel
// attempts get counts 1..60 and everything past the limit is refused (earlier, counting the audit log
// and checking afterwards let parallel attempts through).
// A counter counts within a fixed window (e.g. 15 minutes from the first attempt), then starts again.
import "server-only";
import { db } from "@/lib/db";
import { LIMITS, loginKeys, loginLimit } from "./limits";

/** Raises the given counters by one and returns their new values, in the same order. */
async function hit(keys: string[], minutes: number): Promise<number[]> {
  const seconds = minutes * 60;
  const rows = await db.$queryRaw<{ key: string; count: number }[]>`
    INSERT INTO "AuthThrottle" ("key", "count", "windowStart")
    SELECT k, 1, now() FROM unnest(${keys}::text[]) AS k
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "AuthThrottle"."windowStart" < now() - make_interval(secs => ${seconds})
                     THEN 1 ELSE "AuthThrottle"."count" + 1 END,
      "windowStart" = CASE WHEN "AuthThrottle"."windowStart" < now() - make_interval(secs => ${seconds})
                     THEN now() ELSE "AuthThrottle"."windowStart" END
    RETURNING "key", "count"`;
  // Now and then remove counters nobody has used for a day, so the table stays small.
  if (Math.random() < 0.02) {
    await db.authThrottle.deleteMany({ where: { windowStart: { lt: new Date(Date.now() - 24 * 60 * 60_000) } } });
  }
  const byKey = new Map(rows.map((row) => [row.key, Number(row.count)]));
  return keys.map((key) => byKey.get(key) ?? 0);
}

/** Takes back one attempt (a successful sign-in shouldn't count against the user). */
async function undo(keys: string[]): Promise<void> {
  await db.authThrottle.updateMany({ where: { key: { in: keys }, count: { gt: 0 } }, data: { count: { decrement: 1 } } });
}

/**
 * Counts a sign-in attempt. Returns "ok", "blocked", or "account" (only the per-account limit is hit),
 * and a function that takes the attempt back when the password turns out to be right.
 */
export async function countLoginAttempt(username: string, ipAddress: string | null) {
  const keys = loginKeys(username, ipAddress);
  const [pair, ip, account] = await hit([keys.pair, keys.ip, keys.account], LIMITS.login.minutes);
  return {
    limit: loginLimit({ pair, ip, account }),
    succeeded: async () => {
      await db.authThrottle.deleteMany({ where: { key: keys.pair } });
      await undo([keys.ip, keys.account]);
    },
  };
}

/** Counts a registration attempt from this address; true when over the limit. */
export async function registerBlocked(ipAddress: string | null): Promise<boolean> {
  const [count] = await hit([`register:ip:${ipAddress ?? "unknown"}`], LIMITS.register.minutes);
  return count > LIMITS.register.perIp;
}

/** Counts a password change attempt for this account. */
export async function countPasswordChangeAttempt(userId: string) {
  const key = `password:account:${userId}`;
  const [count] = await hit([key], LIMITS.passwordChange.minutes);
  return {
    blocked: count > LIMITS.passwordChange.perAccount,
    succeeded: () => db.authThrottle.deleteMany({ where: { key } }).then(() => undefined),
  };
}

/** Whether this user has signed in from this address before (sessions keep the address). */
export async function knownAddress(userId: string, ipAddress: string | null): Promise<boolean> {
  if (!ipAddress) return false;
  return (await db.session.count({ where: { userId, ipAddress } })) > 0;
}
