"use server";
// Admin actions on users. Each action checks who calls it (requireAdmin)
// and whether they may (allowedUserActions), because anyone who knows a Server Action's ID can call it,
// whether or not they were shown the button.
import { revalidatePath } from "@/lib/i18n/revalidate";
import * as z from "zod";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth/dal";
import { generateTemporaryPassword, hashPassword } from "@/lib/auth/password";
import { allowedUserActions } from "@/lib/auth/roles";
import { clientIp } from "@/lib/auth/session";
import type { Role } from "@/generated/prisma/enums";

export type AdminActionState = { error?: string; success?: string; temporaryPassword?: string };

type UserAction = keyof ReturnType<typeof allowedUserActions>;

/** Shared start of every action: who acts, on whom, and whether they may. */
async function authorize(userId: string, action: UserAction) {
  const actor = await requireAdmin();
  const target = await db.user.findUnique({
    where: { id: userId },
    select: { id: true, username: true, role: true, status: true },
  });
  if (!target || !allowedUserActions(actor, target)[action]) {
    return { error: "You are not allowed to do this." } as const;
  }
  return { actor, target, ipAddress: await clientIp() } as const;
}

function done(userId: string, success: string): AdminActionState {
  revalidatePath("/admin/users");
  revalidatePath(`/admin/users/${userId}`);
  return { success };
}

export async function approveUser(userId: string): Promise<AdminActionState> {
  const auth = await authorize(userId, "approve");
  if ("error" in auth) return auth;
  const { actor, target, ipAddress } = auth;

  await db.user.update({
    where: { id: target.id },
    data: { status: "ACTIVE", approvedAt: new Date(), approvedById: actor.id },
  });
  await writeAudit({
    action: "UPDATE",
    entityType: "User",
    entityId: target.id,
    actorId: actor.id,
    before: { status: target.status },
    after: { status: "ACTIVE", event: "approved" },
    ipAddress,
  });
  return done(target.id, `${target.username} can now sign in.`);
}

export async function deactivateUser(userId: string): Promise<AdminActionState> {
  const auth = await authorize(userId, "deactivate");
  if ("error" in auth) return auth;
  const { actor, target, ipAddress } = auth;

  // Deactivation deletes all sessions: the user is signed out right away, on all devices.
  await db.$transaction([
    db.user.update({ where: { id: target.id }, data: { status: "DEACTIVATED" } }),
    db.session.deleteMany({ where: { userId: target.id } }),
  ]);
  await writeAudit({
    action: "UPDATE",
    entityType: "User",
    entityId: target.id,
    actorId: actor.id,
    before: { status: target.status },
    after: { status: "DEACTIVATED" },
    ipAddress,
  });
  return done(target.id, `${target.username} has been deactivated and signed out.`);
}

export async function reactivateUser(userId: string): Promise<AdminActionState> {
  const auth = await authorize(userId, "reactivate");
  if ("error" in auth) return auth;
  const { actor, target, ipAddress } = auth;

  await db.user.update({ where: { id: target.id }, data: { status: "ACTIVE" } });
  await writeAudit({
    action: "UPDATE",
    entityType: "User",
    entityId: target.id,
    actorId: actor.id,
    before: { status: target.status },
    after: { status: "ACTIVE" },
    ipAddress,
  });
  return done(target.id, `${target.username} can sign in again.`);
}

export async function resetPassword(userId: string): Promise<AdminActionState> {
  const auth = await authorize(userId, "resetPassword");
  if ("error" in auth) return auth;
  const { actor, target, ipAddress } = auth;

  // The temporary password is shown to the admin only once; the database keeps only its hash.
  const temporaryPassword = generateTemporaryPassword();
  await db.$transaction([
    db.user.update({
      where: { id: target.id },
      data: { passwordHash: await hashPassword(temporaryPassword), mustChangePassword: true },
    }),
    db.session.deleteMany({ where: { userId: target.id } }),
  ]);
  await writeAudit({
    action: "UPDATE",
    entityType: "User",
    entityId: target.id,
    actorId: actor.id,
    after: { event: "password reset", mustChangePassword: true },
    ipAddress,
  });
  return {
    ...done(target.id, `Temporary password for ${target.username}. Share it with the user; it is shown only once.`),
    temporaryPassword,
  };
}

const RoleSchema = z.enum(["USER", "EMPLOYEE", "TECHNICIAN", "ADMIN", "SUPER_ADMIN"]);

export async function changeRole(userId: string, role: Role): Promise<AdminActionState> {
  const parsed = RoleSchema.safeParse(role);
  if (!parsed.success) return { error: "Unknown role." };

  const auth = await authorize(userId, "changeRole");
  if ("error" in auth) return auth;
  const { actor, target, ipAddress } = auth;
  if (target.role === parsed.data) return { error: "The user already has this role." };

  await db.user.update({ where: { id: target.id }, data: { role: parsed.data } });
  await writeAudit({
    action: "UPDATE",
    entityType: "User",
    entityId: target.id,
    actorId: actor.id,
    before: { role: target.role },
    after: { role: parsed.data },
    ipAddress,
  });
  return done(target.id, `${target.username} is now ${parsed.data}.`);
}
