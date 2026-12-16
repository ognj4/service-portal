"use server";
// Korisnik uključuje ili isključuje mejlove sa obaveštenjima.
import { revalidatePath } from "@/lib/i18n/revalidate";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/dal";

export async function setEmailNotifications(enabled: boolean): Promise<void> {
  const user = await requireUser();
  await db.user.update({ where: { id: user.id }, data: { emailNotifications: enabled } });
  revalidatePath("/notifications");
  revalidatePath("/profile");
}

/** Poziva se kad korisnik zaista otvori stranicu (ne pri prefetch-u): sve do sada je pročitano. */
export async function markNotificationsSeen(): Promise<void> {
  const user = await requireUser();
  await db.user.update({ where: { id: user.id }, data: { notificationsSeenAt: new Date() } });
}
