// Obaveštenja: pravljenje (u portalu) i slanje mejlova korisnicima preko SMTP-a.
// Mejlovi se šalju posle odgovora (after), jedan po jedan, a status svakog se čuva u EmailDelivery.
import "server-only";
import { headers } from "next/headers";
import nodemailer, { type Transporter } from "nodemailer";
import { db } from "@/lib/db";
import { serviceInfoVisibleTo } from "@/lib/service-info/service-info";
import { audienceRoles, notificationAudiences, visibleVisibilities } from "@/lib/auth/roles";
import type { Prisma } from "@/generated/prisma/client";
import type { NotificationAudience, NotificationKind, Role } from "@/generated/prisma/enums";
import { isLocale, localeForCountry, type Locale } from "@/lib/i18n/config";
import { translatorFor } from "@/lib/i18n/server";
import { NOTIFICATION_SOURCE_SELECT, absoluteUrl, notificationEmail, notificationText, unreadSince, type EmailContent } from "./content";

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
export async function sendPlainEmail(
  to: string,
  subject: string,
  text: string,
  options: { replyTo?: string } = {},
): Promise<boolean> {
  const config = smtpConfig();
  if (!config) return false;
  const transporter = nodemailer.createTransport(config.transport);
  try {
    await transporter.sendMail({ from: config.from, to, subject, text, replyTo: options.replyTo });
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

/** Aktivni korisnici kojima ide mejl za obaveštenje ove publike (prima mejlove i pripada publici). */
export function emailRecipientsWhere(audience: NotificationAudience): Prisma.UserWhereInput {
  return { status: "ACTIVE", emailNotifications: true, role: { in: audienceRoles(audience) } };
}

/**
 * Pravi obaveštenje i red za mejl svakom aktivnom korisniku iz publike koji prima mejlove.
 * Ako obaveštenje za isti događaj (servisna informacija, verzija dokumenta) već postoji,
 * ne pravi novo (vraća null). Ručno obaveštenje (MESSAGE) nije vezano ni za šta.
 */
export async function createNotification(input: {
  kind: NotificationKind;
  audience: NotificationAudience;
  title: string;
  message: string | null;
  url: string;
  serviceInfoId?: string;
  documentVersionId?: string;
  createdById: string;
}): Promise<{ id: string; recipients: number } | null> {
  const source = input.serviceInfoId
    ? { serviceInfoId: input.serviceInfoId }
    : input.documentVersionId
      ? { documentVersionId: input.documentVersionId }
      : null;
  if (source && (await db.notification.findFirst({ where: source, select: { id: true } }))) return null;
  const users = await db.user.findMany({
    where: emailRecipientsWhere(input.audience),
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
      select: { url: true, ...NOTIFICATION_SOURCE_SELECT },
    });
    if (!notification) return;
    // Mejl je na jeziku primaoca (izabran jezik naloga, inače po zemlji); sadržaj se pravi jednom po jeziku.
    const contents = new Map<Locale, EmailContent>();
    const contentFor = (locale: Locale) => {
      let content = contents.get(locale);
      if (!content) {
        const t = translatorFor(locale);
        content = notificationEmail({
          ...notificationText(notification, t),
          url: absoluteUrl(baseUrl, notification.url),
          settingsUrl: absoluteUrl(baseUrl, "/notifications"),
          t,
        });
        contents.set(locale, content);
      }
      return content;
    };
    transporter = nodemailer.createTransport(config.transport);
    for (;;) {
      const batch = await db.emailDelivery.findMany({
        where: { notificationId, status: "PENDING" },
        orderBy: { createdAt: "asc" },
        take: 50,
        select: { id: true, email: true, attempts: true, user: { select: { language: true, country: { select: { code: true } } } } },
      });
      if (batch.length === 0) break;
      for (const delivery of batch) {
        const content = contentFor(
          isLocale(delivery.user.language) ? delivery.user.language : localeForCountry(delivery.user.country.code),
        );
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

/**
 * Obaveštenja koja korisnik sa ovom ulogom vidi: namenjena su njegovoj publici (korisnik ne vidi
 * obaveštenja za zaposlene i servisere), a stavka na koju vode je i dalje objavljena i vidljiva njemu.
 */
export function notificationsVisibleTo(role: Role): Prisma.NotificationWhereInput {
  return {
    audience: { in: notificationAudiences(role) },
    OR: [
      { kind: "MESSAGE" },
      { serviceInfo: serviceInfoVisibleTo(role) },
      { documentVersion: { document: { publishStatus: "PUBLISHED", visibility: { in: visibleVisibilities(role) } } } },
    ],
  };
}

/** Broj novih obaveštenja (posle poslednjeg otvaranja stranice Notifications). */
export async function unreadNotificationCount(current: { id: string; role: Role }): Promise<number> {
  const user = await db.user.findUnique({ where: { id: current.id }, select: { notificationsSeenAt: true, createdAt: true } });
  if (!user) return 0;
  return db.notification.count({ where: { ...notificationsVisibleTo(current.role), createdAt: { gt: unreadSince(user) } } });
}
