// Deo admin stranice: obavesti korisnike (u portalu i mejlom) i status slanja mejlova.
import { db } from "@/lib/db";
import { emailConfigured, emailStats } from "@/lib/notifications/notifications";
import { resendEmails } from "@/app/admin/notifications/actions";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/admin/confirm-button";

const dateTime = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });

export async function NotificationPanel({
  notificationId,
  published,
  notifyAction,
  path,
  what,
}: {
  /** Postojeće obaveštenje za ovaj događaj, ako ga ima. */
  notificationId: string | null;
  published: boolean;
  notifyAction: () => Promise<void>;
  /** Admin stranica koju treba osvežiti posle slanja. */
  path: string;
  /** Šta se najavljuje, npr. "this service info" ili "version 2.0". */
  what: string;
}) {
  const configured = emailConfigured();
  const notConfigured = !configured && (
    <p className="text-sm text-amber-700">
      Email is not set up yet (SMTP settings are missing), so emails wait and are sent once it is set up.
    </p>
  );

  if (!notificationId) {
    if (!published) {
      return <p className="text-sm text-muted-foreground">Publish first, then you can notify users about {what}.</p>;
    }
    const recipients = await db.user.count({ where: { status: "ACTIVE", emailNotifications: true } });
    return (
      <div className="grid gap-2">
        <p className="text-sm text-muted-foreground">
          Users get a notification in the portal, and {recipients} {recipients === 1 ? "user gets" : "users get"} an
          email. You can notify only once about {what}.
        </p>
        {notConfigured}
        <form action={notifyAction}>
          <ConfirmButton size="sm" confirmText={`Notify all users about ${what}?`}>
            Notify users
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
        Users were notified on {notification && dateTime.format(notification.createdAt)}
        {notification?.createdBy && ` by ${notification.createdBy.username}`}.
      </p>
      <p className="text-sm text-muted-foreground">
        Emails: {stats.sent} sent
        {stats.pending > 0 && `, ${stats.pending} waiting`}
        {stats.failed > 0 && <span className="text-destructive">, {stats.failed} failed</span>}
        {stats.sending && " · sending now (refresh to see progress)"}
      </p>
      {(stats.pending > 0 || stats.failed > 0) && notConfigured}
      {configured && !stats.sending && (stats.pending > 0 || stats.failed > 0) && (
        <div className="flex gap-2">
          {stats.failed > 0 && (
            <form action={resendEmails.bind(null, notificationId, true, path)}>
              <Button type="submit" size="sm" variant="outline">
                Retry failed emails
              </Button>
            </form>
          )}
          {stats.pending > 0 && (
            <form action={resendEmails.bind(null, notificationId, false, path)}>
              <Button type="submit" size="sm" variant="outline">
                Send waiting emails
              </Button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
