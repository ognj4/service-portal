"use server";
// The user turns notification emails on or off.
import { revalidatePath } from "@/lib/i18n/revalidate";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/dal";

export async function setEmailNotifications(enabled: boolean): Promise<void> {
  const user = await requireUser();
  await db.user.update({ where: { id: user.id }, data: { emailNotifications: enabled } });
  revalidatePath("/notifications");
  revalidatePath("/profile");
}

/** Called when the user really opens the page (not on prefetch): everything so far counts as read. */
export async function markNotificationsSeen(): Promise<void> {
  const user = await requireUser();
  await db.user.update({ where: { id: user.id }, data: { notificationsSeenAt: new Date() } });
}
