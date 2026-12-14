// Ograničenje pokušaja prijave i registracije. Brojimo zapise u audit logu (LOGIN_FAILED, REGISTER)
// u poslednjih nekoliko minuta, pa nije potrebna posebna tabela ni Redis.
import "server-only";
import { db } from "@/lib/db";
import { LIMITS, overLimit } from "./limits";

const since = (minutes: number) => new Date(Date.now() - minutes * 60_000);

/** Da li je prijava za ovaj nalog ili sa ove adrese privremeno blokirana. */
export async function loginBlocked(userId: string | null, ipAddress: string | null): Promise<boolean> {
  const window = since(LIMITS.login.minutes);
  const [forAccount, forIp] = await Promise.all([
    userId ? db.auditLog.count({ where: { action: "LOGIN_FAILED", entityId: userId, createdAt: { gte: window } } }) : 0,
    ipAddress ? db.auditLog.count({ where: { action: "LOGIN_FAILED", ipAddress, createdAt: { gte: window } } }) : 0,
  ]);
  return overLimit(forAccount, LIMITS.login.perAccount) || overLimit(forIp, LIMITS.login.perIp);
}

/** Da li je sa ove adrese bilo previše registracija u poslednjih sat vremena. */
export async function registerBlocked(ipAddress: string | null): Promise<boolean> {
  if (!ipAddress) return false;
  const count = await db.auditLog.count({
    where: { action: "REGISTER", ipAddress, createdAt: { gte: since(LIMITS.register.minutes) } },
  });
  return overLimit(count, LIMITS.register.perIp);
}
