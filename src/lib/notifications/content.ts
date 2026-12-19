// Notification and email content (title, text, HTML) in the user's language. Pure functions, easy to test.
import { translated } from "@/lib/i18n/content";
import type { Translator } from "@/lib/i18n/translate";
import type { NotificationAudience, NotificationKind } from "@/generated/prisma/enums";
import type { MessageKey } from "@/lib/i18n/translate";

/** Who the notification is for (shown in the admin panel and the form). */
export const AUDIENCE_LABELS = {
  EVERYONE: "Everyone",
  STAFF: "Employees and technicians",
  TECHNICIANS: "Technicians only",
} as const satisfies Record<NotificationAudience, MessageKey>;

export type EmailContent = { subject: string; text: string; html: string };

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Full link: portal URL + path ("https://portal.example.com" + "/service-info/abc"). */
export function absoluteUrl(baseUrl: string, path: string): string {
  return baseUrl.replace(/\/+$/, "") + (path.startsWith("/") ? path : `/${path}`);
}

/** Shortened text (description in the notification). */
export function shortenText(text: string | null, max = 500): string | null {
  return text && text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

type Translatable<F extends string> = { [K in F | `${F}En` | `${F}Sl`]?: string | null };

/** A notification with the item it refers to (titles with translations), so it can be shown in the user's language. */
export type NotificationSource = {
  kind: NotificationKind;
  title: string;
  message: string | null;
  serviceInfo: ({ number: string } & Translatable<"title" | "summary">) | null;
  documentVersion:
    | {
        id: string;
        versionLabel: string;
        notes: string | null;
        document: Translatable<"title" | "description"> & { versions: { id: string }[] };
      }
    | null;
};

/** Translated fields for the Prisma select that notificationText needs. */
export const NOTIFICATION_SOURCE_SELECT = {
  kind: true,
  title: true,
  message: true,
  serviceInfo: { select: { number: true, title: true, titleEn: true, titleSl: true, summary: true, summaryEn: true, summarySl: true } },
  documentVersion: {
    select: {
      id: true,
      versionLabel: true,
      notes: true,
      document: {
        select: {
          title: true,
          titleEn: true,
          titleSl: true,
          description: true,
          descriptionEn: true,
          descriptionSl: true,
          // First version of a document: if the notification is for it, it was a new document.
          versions: { orderBy: { createdAt: "asc" }, take: 1, select: { id: true } },
        },
      },
    },
  },
} as const;

/**
 * Notification title and text in the user's language. The saved title (from when it was sent) is used
 * only when the item no longer exists.
 */
export function notificationText(n: NotificationSource, t: Translator): { title: string; message: string | null } {
  const text = <F extends string>(item: Translatable<F>, field: F) =>
    translated(item as Record<string, unknown>, field, t.locale) || null;
  if (n.kind === "SERVICE_INFO" && n.serviceInfo) {
    return { title: `${n.serviceInfo.number}: ${text(n.serviceInfo, "title")}`, message: shortenText(text(n.serviceInfo, "summary")) };
  }
  if (n.kind === "DOCUMENT_VERSION" && n.documentVersion) {
    const { document } = n.documentVersion;
    const title = text(document, "title") ?? "";
    const isNew = document.versions[0]?.id === n.documentVersion.id;
    return isNew
      ? { title: t("New document: {title}", { title }), message: shortenText(text(document, "description")) }
      : {
          title: t("New version of {title}: {version}", { title, version: n.documentVersion.versionLabel }),
          message: shortenText(n.documentVersion.notes ?? text(document, "description")),
        };
  }
  return { title: n.title, message: n.message };
}

export function notificationEmail({
  title,
  message,
  url,
  settingsUrl,
  t,
}: {
  title: string;
  message: string | null;
  /** Full link to the item in the portal. */
  url: string;
  /** Full link to the page where the user turns off emails. */
  settingsUrl: string;
  /** Translation into the recipient's language. */
  t: Translator;
}): EmailContent {
  const subject = `${t("Service Portal")}: ${title}`.replace(/[\r\n]+/g, " ").slice(0, 200);
  const text = [
    title,
    message ?? "",
    `${t("Open in the portal")}: ${url}`,
    "",
    `${t("You receive this email because you have an account on the Service Portal.")} ${t("Turn off emails")}: ${settingsUrl}`,
  ]
    .filter((line, i) => i !== 1 || line)
    .join("\n\n");
  const html = `<!doctype html>
<html><body style="font-family:Arial,sans-serif;color:#1f2937;line-height:1.5">
<h2 style="margin:0 0 12px">${escapeHtml(title)}</h2>
${message ? `<p style="white-space:pre-line">${escapeHtml(message)}</p>` : ""}
<p><a href="${escapeHtml(url)}" style="display:inline-block;background:#f97316;color:#fff;padding:8px 16px;border-radius:6px;text-decoration:none">${escapeHtml(t("Open in the portal"))}</a></p>
<p style="font-size:12px;color:#6b7280">${escapeHtml(t("You receive this email because you have an account on the Service Portal."))}
<a href="${escapeHtml(settingsUrl)}" style="color:#6b7280">${escapeHtml(t("Turn off emails"))}</a></p>
</body></html>`;
  return { subject, text, html };
}

/** Since when notifications count as new: the last time the page was opened, otherwise account creation. */
export function unreadSince(user: { notificationsSeenAt: Date | null; createdAt: Date }): Date {
  return user.notificationsSeenAt && user.notificationsSeenAt > user.createdAt ? user.notificationsSeenAt : user.createdAt;
}
