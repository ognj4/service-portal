// Part of an admin page: notify users (in the portal and by email) and email sending status.
import { db } from "@/lib/db";
import { emailConfigured, emailRecipientsWhere, emailStats } from "@/lib/notifications/notifications";
import type { NotificationAudience } from "@/generated/prisma/enums";
import { resendEmails } from "@/app/[lang]/admin/notifications/actions";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { getT } from "@/lib/i18n/server";
import { RotateCcw, Send } from "lucide-react";

const DATE_TIME = { dateStyle: "medium", timeStyle: "short" } as const;

export async function NotificationPanel({
  notificationId,
  published,
  audience,
  notifyAction,
  path,
  what,
}: {
  /** Existing notification for this event, if there is one. */
  notificationId: string | null;
  published: boolean;
  /** Who it goes to: an internal item only to employees and technicians (audienceForVisibility). */
  audience: NotificationAudience;
  notifyAction: () => Promise<void>;
  /** Admin page to refresh after sending. */
  path: string;
  /** What is announced, e.g. "this service info" or "version 2.0". */
  what: string;
}) {
  const t = await getT();
  const configured = emailConfigured();
  const notConfigured = !configured && (
    <p className="text-sm text-amber-700">
      {t("Email is not set up yet (SMTP settings are missing), so emails wait and are sent once it is set up.")}
    </p>
  );

  if (!notificationId) {
    if (!published) {
      return <p className="text-sm text-muted-foreground">{t("Publish first, then you can notify users about {what}.", { what })}</p>;
    }
    const recipients = await db.user.count({ where: emailRecipientsWhere(audience) });
    const internal = audience !== "EVERYONE";
    return (
      <div className="grid gap-2">
        <p className="text-sm text-muted-foreground">
          {internal
            ? t("Only employees and technicians get a notification in the portal, and an email goes to {users}. You can notify only once about {what}.", {
                users: t.n(recipients, "{n} users"),
                what,
              })
            : t("Users get a notification in the portal, and an email goes to {users}. You can notify only once about {what}.", {
                users: t.n(recipients, "{n} users"),
                what,
              })}
        </p>
        {notConfigured}
        <form action={notifyAction}>
          <ConfirmButton size="sm" confirmText={t("Notify all users about {what}?", { what })}>
            {t("Notify users")}
          </ConfirmButton>
        </form>
      </div>
    );
  }

  const [notification, stats] = await Promise.all([
    db.notification.findUnique({
      where: { id: notificationId },
      select: { createdAt: true, createdBy: { select: { username: true } } },
    }),
    emailStats(notificationId),
  ]);
  return (
    <div className="grid gap-2">
      <p className="text-sm">
        {notification?.createdBy
          ? t("Users were notified on {date} by {user}.", {
              date: t.date(notification.createdAt, DATE_TIME),
              user: notification.createdBy.username,
            })
          : notification && t("Users were notified on {date}.", { date: t.date(notification.createdAt, DATE_TIME) })}
      </p>
      <p className="text-sm text-muted-foreground">
        {t("Emails: {count} sent", { count: stats.sent })}
        {stats.pending > 0 && `, ${t("{count} waiting", { count: stats.pending })}`}
        {stats.failed > 0 && <span className="text-destructive">, {t("{count} failed", { count: stats.failed })}</span>}
        {stats.sending && ` · ${t("sending now (refresh to see progress)")}`}
      </p>
      {(stats.pending > 0 || stats.failed > 0) && notConfigured}
      {configured && !stats.sending && (stats.pending > 0 || stats.failed > 0) && (
        <div className="flex gap-2">
          {stats.failed > 0 && (
            <form action={resendEmails.bind(null, notificationId, true, path)}>
              <Button type="submit" size="sm" variant="outline">
                <RotateCcw aria-hidden />
                {t("Retry failed emails")}
              </Button>
            </form>
          )}
          {stats.pending > 0 && (
            <form action={resendEmails.bind(null, notificationId, false, path)}>
              <Button type="submit" size="sm" variant="outline">
                <Send aria-hidden />
                {t("Send waiting emails")}
              </Button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
