"use server";
// Server Actions for notifications: notify users about service info or a new document version,
// write a notification by hand (technicians: only to technicians, or to employees and technicians),
// delete it, and resend emails that are waiting or failed.
// Technicians work only with their own items and notifications; admins with all of them.
import { revalidatePath } from "@/lib/i18n/revalidate";
import { redirect } from "next/navigation";
import { after } from "next/server";
import * as z from "zod";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { requireContributor } from "@/lib/auth/dal";
import { audienceForVisibility, canEditContent, sendableAudiences } from "@/lib/auth/roles";
import { fieldErrors, formValues, type FormState } from "@/lib/auth/validation";
import { clientIp } from "@/lib/auth/session";
import { currentVersion } from "@/lib/documents/documents";
import { productPath } from "@/lib/catalog/links";
import { createNotification, portalBaseUrl, sendPendingEmails } from "@/lib/notifications/notifications";

const shorten = (text: string | null, max = 500) =>
  text && text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;

async function created(notification: { id: string; recipients: number } | null, actorId: string, paths: string[]) {
  if (!notification) return;
  await writeAudit({
    action: "CREATE",
    entityType: "Notification",
    entityId: notification.id,
    actorId,
    after: { recipients: notification.recipients },
    ipAddress: await clientIp(),
  });
  const baseUrl = await portalBaseUrl();
  after(() => sendPendingEmails(notification.id, baseUrl));
  for (const path of paths) revalidatePath(path);
  revalidatePath("/admin/notifications");
}

export async function notifyServiceInfo(id: string): Promise<void> {
  const actor = await requireContributor();
  const info = await db.serviceInfo.findUnique({
    where: { id },
    select: { number: true, title: true, summary: true, publishStatus: true, visibility: true, createdById: true },
  });
  if (!info || info.publishStatus !== "PUBLISHED" || !canEditContent(actor, info.createdById)) return;
  const notification = await createNotification({
    kind: "SERVICE_INFO",
    audience: audienceForVisibility(info.visibility),
    title: `${info.number}: ${info.title}`,
    message: shorten(info.summary),
    url: `/service-info/${id}`,
    serviceInfoId: id,
    createdById: actor.id,
  });
  await created(notification, actor.id, [`/admin/service-info/${id}`]);
}

/** Notification about the current version of a document (new document or new version). */
export async function notifyDocumentVersion(documentId: string): Promise<void> {
  const actor = await requireContributor();
  const document = await db.document.findUnique({
    where: { id: documentId },
    select: {
      title: true,
      description: true,
      publishStatus: true,
      visibility: true,
      createdById: true,
      versions: { select: { id: true, versionLabel: true, notes: true, createdAt: true } },
      links: {
        where: { productModel: { publishStatus: "PUBLISHED" } },
        orderBy: { createdAt: "asc" },
        take: 1,
        select: { productModel: { select: { slug: true, name: true, brand: { select: { slug: true } } } } },
      },
    },
  });
  const version = document && currentVersion(document.versions);
  if (!document || !version || document.publishStatus !== "PUBLISHED" || !canEditContent(actor, document.createdById)) return;
  const isNew = document.versions.length === 1;
  const notification = await createNotification({
    kind: "DOCUMENT_VERSION",
    audience: audienceForVisibility(document.visibility),
    title: isNew ? `New document: ${document.title}` : `New version of ${document.title}: ${version.versionLabel}`,
    message: shorten(isNew ? document.description : (version.notes ?? document.description)),
    // A document has no page of its own: we link to the first device it is linked to.
    url: document.links[0] ? productPath(document.links[0].productModel) : "/",
    documentVersionId: version.id,
    createdById: actor.id,
  });
  await created(notification, actor.id, [`/admin/documents/${documentId}`]);
}

/** Resends emails that are waiting, and with retryFailed also the ones that failed. */
export async function resendEmails(notificationId: string, retryFailed: boolean, path: string): Promise<void> {
  const actor = await requireContributor();
  const notification = await db.notification.findUnique({ where: { id: notificationId }, select: { createdById: true } });
  if (!notification || !canEditContent(actor, notification.createdById)) return;
  if (retryFailed) {
    await db.emailDelivery.updateMany({ where: { notificationId, status: "FAILED" }, data: { status: "PENDING" } });
  }
  const baseUrl = await portalBaseUrl();
  after(() => sendPendingEmails(notificationId, baseUrl));
  revalidatePath(path);
  revalidatePath("/admin/notifications");
}

const MessageSchema = z.object({
  title: z.string().trim().min(1, { error: "Title is required." }).max(200, { error: "Title is too long." }),
  message: z
    .string()
    .trim()
    .min(1, { error: "Please write a few words." })
    .max(5000, { error: "Message is too long." }),
  audience: z.enum(["EVERYONE", "STAFF", "TECHNICIANS"], { error: "Choose who gets it." }),
});

/**
 * Hand-written notification (e.g. a technician tells other technicians that an engine keeps failing on a tractor).
 * Published right away, in the portal and by email. Technicians choose technicians only, or employees and technicians;
 * admins can also send to everyone.
 */
export async function createMessage(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireContributor();
  const values = formValues(formData, ["title", "message", "audience"]);
  const parsed = MessageSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  if (!sendableAudiences(actor.role).includes(parsed.data.audience)) {
    return { errors: { audience: ["Choose who gets it."] }, values };
  }
  const notification = await createNotification({
    kind: "MESSAGE",
    audience: parsed.data.audience,
    title: parsed.data.title,
    message: parsed.data.message,
    url: "/notifications",
    createdById: actor.id,
  });
  await created(notification, actor.id, ["/notifications"]);
  redirect("/admin/notifications");
}

/** Deletes a notification (and its emails that haven't been sent yet). Technicians delete only their own. */
export async function deleteNotification(id: string): Promise<{ error?: string }> {
  const actor = await requireContributor();
  const notification = await db.notification.findUnique({ where: { id }, select: { title: true, kind: true, createdById: true } });
  if (!notification || !canEditContent(actor, notification.createdById)) return {};
  await db.notification.delete({ where: { id } });
  await writeAudit({
    action: "DELETE",
    entityType: "Notification",
    entityId: id,
    actorId: actor.id,
    before: { title: notification.title, kind: notification.kind },
    ipAddress: await clientIp(),
  });
  revalidatePath("/admin/notifications");
  revalidatePath("/notifications");
  return {};
}
