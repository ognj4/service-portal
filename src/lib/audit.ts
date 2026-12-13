// Audit log: zapis ko je šta uradio. Samo dodajemo redove, nikad ne menjamo ni brišemo.
import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";

export type AuditAction =
  | "REGISTER"
  | "LOGIN"
  | "LOGIN_FAILED"
  | "LOGOUT"
  | "PASSWORD_CHANGE"
  | "CREATE"
  | "UPDATE"
  | "ARCHIVE"
  | "DELETE"
  | "PUBLISH"
  | "IMPORT";

export async function writeAudit(entry: {
  action: AuditAction;
  entityType: string;
  entityId?: string | null;
  actorId?: string | null;
  before?: Prisma.InputJsonValue;
  after?: Prisma.InputJsonValue;
  ipAddress?: string | null;
}): Promise<void> {
  await db.auditLog.create({ data: entry });
}
