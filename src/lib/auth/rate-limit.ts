// Limits for sign-in and registration attempts. We count audit log rows (LOGIN_FAILED, REGISTER)
// from the last few minutes, so no extra table or Redis is needed.
import "server-only";
import { db } from "@/lib/db";
import { LIMITS, overLimit } from "./limits";

const since = (minutes: number) => new Date(Date.now() - minutes * 60_000);

/** Whether sign-in for this account or from this address is blocked for now. */
export async function loginBlocked(userId: string | null, ipAddress: string | null): Promise<boolean> {
  const window = since(LIMITS.login.minutes);
  const [forAccount, forIp] = await Promise.all([
    userId ? db.auditLog.count({ where: { action: "LOGIN_FAILED", entityId: userId, createdAt: { gte: window } } }) : 0,
    ipAddress ? db.auditLog.count({ where: { action: "LOGIN_FAILED", ipAddress, createdAt: { gte: window } } }) : 0,
  ]);
  return overLimit(forAccount, LIMITS.login.perAccount) || overLimit(forIp, LIMITS.login.perIp);
}

/** Whether there were too many registrations from this address in the last hour. */
export async function registerBlocked(ipAddress: string | null): Promise<boolean> {
  if (!ipAddress) return false;
  const count = await db.auditLog.count({
    where: { action: "REGISTER", ipAddress, createdAt: { gte: since(LIMITS.register.minutes) } },
  });
  return overLimit(count, LIMITS.register.perIp);
}
