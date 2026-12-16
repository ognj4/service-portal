"use server";
// Server Actions za obaveštenja: obavesti korisnike o servisnoj informaciji ili novoj verziji
// dokumenta, i ponovo pošalji mejlove koji čekaju ili nisu uspeli.
import { revalidatePath } from "@/lib/i18n/revalidate";
import { after } from "next/server";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth/dal";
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
  const actor = await requireAdmin();
  const info = await db.serviceInfo.findUnique({
    where: { id },
    select: { number: true, title: true, summary: true, publishStatus: true },
  });
  if (!info || info.publishStatus !== "PUBLISHED") return;
  const notification = await createNotification({
    kind: "SERVICE_INFO",
    title: `${info.number}: ${info.title}`,
    message: shorten(info.summary),
    url: `/service-info/${id}`,
    serviceInfoId: id,
    createdById: actor.id,
  });
  await created(notification, actor.id, [`/admin/service-info/${id}`]);
}

/** Obaveštenje o trenutnoj verziji dokumenta (nov dokument ili nova verzija). */
export async function notifyDocumentVersion(documentId: string): Promise<void> {
  const actor = await requireAdmin();
  const document = await db.document.findUnique({
    where: { id: documentId },
    select: {
      title: true,
      description: true,
      publishStatus: true,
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
  if (!document || !version || document.publishStatus !== "PUBLISHED") return;
  const isNew = document.versions.length === 1;
  const notification = await createNotification({
    kind: "DOCUMENT_VERSION",
    title: isNew ? `New document: ${document.title}` : `New version of ${document.title}: ${version.versionLabel}`,
    message: shorten(isNew ? document.description : (version.notes ?? document.description)),
    // Dokument nema svoju stranicu: vodimo na prvi uređaj za koji je vezan.
    url: document.links[0] ? productPath(document.links[0].productModel) : "/",
    documentVersionId: version.id,
    createdById: actor.id,
  });
  await created(notification, actor.id, [`/admin/documents/${documentId}`]);
}

/** Ponovo šalje mejlove koji čekaju, a sa retryFailed i one koji nisu uspeli. */
export async function resendEmails(notificationId: string, retryFailed: boolean, path: string): Promise<void> {
  await requireAdmin();
  if (retryFailed) {
    await db.emailDelivery.updateMany({ where: { notificationId, status: "FAILED" }, data: { status: "PENDING" } });
  }
  const baseUrl = await portalBaseUrl();
  after(() => sendPendingEmails(notificationId, baseUrl));
  revalidatePath(path);
  revalidatePath("/admin/notifications");
}
