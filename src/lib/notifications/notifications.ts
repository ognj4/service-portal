// Obaveštenja: pravljenje (u portalu) i slanje mejlova korisnicima preko SMTP-a.
// Mejlovi se šalju posle odgovora (after), jedan po jedan, a status svakog se čuva u EmailDelivery.
import "server-only";
import { headers } from "next/headers";
import nodemailer, { type Transporter } from "nodemailer";
import { db } from "@/lib/db";
import { PUBLIC_SERVICE_INFO } from "@/lib/service-info/service-info";
import type { Prisma } from "@/generated/prisma/client";
import type { NotificationKind } from "@/generated/prisma/enums";
import { absoluteUrl, notificationEmail, unreadSince } from "./content";

/** SMTP podešavanja iz .env. Bez njih mejlovi čekaju (PENDING) dok se ne podese. */
function smtpConfig() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, EMAIL_FROM } = process.env;
  if (!SMTP_HOST || !EMAIL_FROM) return null;
  const port = Number(SMTP_PORT) || 587;
  return {
    from: EMAIL_FROM,
    transport: {
      host: SMTP_HOST,
      port,
      secure: port === 465,
      auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASSWORD ?? "" } : undefined,
    },
  };
}

export function emailConfigured(): boolean {
  return smtpConfig() !== null;
}

/** Jedan običan mejl (npr. adminu za novu povratnu informaciju). Bez SMTP-a ne radi ništa. */
export async function sendPlainEmail(to: string, subject: string, text: string): Promise<boolean> {
  const config = smtpConfig();
  if (!config) return false;
  const transporter = nodemailer.createTransport(config.transport);
  try {
    await transporter.sendMail({ from: config.from, to, subject, text });
    return true;
  } catch (e) {
    console.error("Sending email failed", e);
    return false;
  } finally {
    transporter.close();
  }
}

/** Adresa portala za linkove u mejlu: APP_URL iz .env, a bez nje adresa iz trenutnog zahteva. */
export async function portalBaseUrl(): Promise<string> {
  if (process.env.APP_URL) return process.env.APP_URL;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/**
 * Pravi obaveštenje i red za mejl svakom aktivnom korisniku koji prima mejlove.
 * Ako obaveštenje za isti događaj već postoji, ne pravi novo (vraća null).
 */
export async function createNotification(input: {
  kind: NotificationKind;
  title: string;
  message: string | null;
  url: string;
  serviceInfoId?: string;
  documentVersionId?: string;
  createdById: string;
}): Promise<{ id: string; recipients: number } | null> {
  const existing = await db.notification.findFirst({
    where: input.serviceInfoId ? { serviceInfoId: input.serviceInfoId } : { documentVersionId: input.documentVersionId },
    select: { id: true },
  });
  if (existing) return null;
  const users = await db.user.findMany({
    where: { status: "ACTIVE", emailNotifications: true },
    select: { id: true, email: true },
  });
  const notification = await db.notification.create({
    data: {
      ...input,
      emails: { createMany: { data: users.map((u) => ({ userId: u.id, email: u.email })) } },
    },
    select: { id: true },
  });
  return { id: notification.id, recipients: users.length };
}

// Jedno slanje po obaveštenju u isto vreme (u ovom procesu).
const running = new Set<string>();
const PAUSE_MS = 200; // najviše oko 5 mejlova u sekundi, da SMTP server ne odbije
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Šalje sve mejlove koji čekaju za ovo obaveštenje. Neuspeli se pokušaju još jednom, pa ostaju FAILED. */
export async function sendPendingEmails(notificationId: string, baseUrl: string): Promise<void> {
  const config = smtpConfig();
  if (!config || running.has(notificationId)) return;
  running.add(notificationId);
  let transporter: Transporter | null = null;
  try {
    const notification = await db.notification.findUnique({
      where: { id: notificationId },
      select: { title: true, message: true, url: true },
    });
    if (!notification) return;
    const content = notificationEmail({
      title: notification.title,
      message: notification.message,
      url: absoluteUrl(baseUrl, notification.url),
      settingsUrl: absoluteUrl(baseUrl, "/notifications"),
    });
    transporter = nodemailer.createTransport(config.transport);
    for (;;) {
      const batch = await db.emailDelivery.findMany({
        where: { notificationId, status: "PENDING" },
        orderBy: { createdAt: "asc" },
        take: 50,
        select: { id: true, email: true, attempts: true },
      });
      if (batch.length === 0) break;
      for (const delivery of batch) {
        let error: string | null = null;
        for (let attempt = 1; attempt <= 2; attempt++) {
          try {
            await transporter.sendMail({ from: config.from, to: delivery.email, ...content });
            error = null;
            break;
          } catch (e) {
            error = e instanceof Error ? e.message : String(e);
            if (attempt < 2) await sleep(2000);
          }
        }
        await db.emailDelivery.update({
          where: { id: delivery.id },
          data: error
            ? { status: "FAILED", attempts: { increment: 2 }, lastError: error.slice(0, 500) }
            : { status: "SENT", attempts: { increment: 1 }, sentAt: new Date(), lastError: null },
        });
        await sleep(PAUSE_MS);
      }
    }
  } catch (e) {
    console.error("Sending notification emails failed", e);
  } finally {
    transporter?.close();
    running.delete(notificationId);
  }
}

/** Broj mejlova po statusu, za admin panel. */
export async function emailStats(notificationId: string) {
  const rows = await db.emailDelivery.groupBy({
    by: ["status"],
    where: { notificationId },
    _count: { _all: true },
  });
  const count = (status: string) => rows.find((r) => r.status === status)?._count._all ?? 0;
  return { sent: count("SENT"), pending: count("PENDING"), failed: count("FAILED"), sending: running.has(notificationId) };
}

/** Obaveštenja koja korisnik vidi: stavka na koju vode je i dalje objavljena. */
export const VISIBLE_NOTIFICATION: Prisma.NotificationWhereInput = {
  OR: [{ serviceInfo: PUBLIC_SERVICE_INFO }, { documentVersion: { document: { publishStatus: "PUBLISHED" } } }],
};

/** Broj novih obaveštenja (posle poslednjeg otvaranja stranice Notifications). */
export async function unreadNotificationCount(userId: string): Promise<number> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { notificationsSeenAt: true, createdAt: true } });
  if (!user) return 0;
  return db.notification.count({ where: { ...VISIBLE_NOTIFICATION, createdAt: { gt: unreadSince(user) } } });
}
