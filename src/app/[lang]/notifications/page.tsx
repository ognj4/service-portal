// User's notifications: new service info and documents, and for employees and technicians also
// internal notifications written by technicians (users don't see them). New ones are marked;
// after the page opens they all count as read (MarkSeen). Emails are also turned off here.
import { Suspense } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/dal";
import { db } from "@/lib/db";
import { NOTIFICATION_SOURCE_SELECT, notificationText, unreadSince } from "@/lib/notifications/content";
import { notificationsVisibleTo } from "@/lib/notifications/notifications";
import { cn } from "@/lib/utils";
import { setEmailNotifications } from "./actions";
import { MarkSeen } from "./mark-seen";
import { getT, pageMetadata } from "@/lib/i18n/server";

export const generateMetadata = () => pageMetadata("Notifications");

export default async function NotificationsPage() {
  const t = await getT();
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-4xl content-start gap-6 px-4 py-8">
        <h1 className="text-2xl font-semibold tracking-tight">{t("Notifications")}</h1>
        <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
          <Notifications />
        </Suspense>
      </main>
    </div>
  );
}

async function Notifications() {
  const [current, t] = await Promise.all([requireUser(), getT()]);
  const [user, notifications] = await Promise.all([
    db.user.findUniqueOrThrow({
      where: { id: current.id },
      select: { notificationsSeenAt: true, createdAt: true, emailNotifications: true, email: true },
    }),
    db.notification.findMany({
      where: notificationsVisibleTo(current.role),
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        url: true,
        audience: true,
        createdAt: true,
        createdBy: { select: { firstName: true, lastName: true } },
        ...NOTIFICATION_SOURCE_SELECT,
      },
    }),
  ]);
  const since = unreadSince(user);
  return (
    <>
      <MarkSeen />
      {notifications.length === 0 ? (
        <p className="rounded-xl border p-8 text-center text-muted-foreground">{t("No notifications yet.")}</p>
      ) : (
        <ul className="divide-y rounded-xl border">
          {notifications.map((n) => {
            const unread = n.createdAt > since;
            const { title, message } = notificationText(n, t);
            const isMessage = n.kind === "MESSAGE";
            return (
              <li key={n.id} className={cn("grid gap-1 px-4 py-3", unread && "bg-primary/5")}>
                <div className="flex flex-wrap items-baseline gap-x-3">
                  {unread && (
                    <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground">
                      {t("New")}
                    </span>
                  )}
                  {n.audience !== "EVERYONE" && (
                    <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-800">
                      {t(n.audience === "TECHNICIANS" ? "Technicians only" : "Internal")}
                    </span>
                  )}
                  {isMessage ? (
                    <span className="font-medium">{title}</span>
                  ) : (
                    <Link href={n.url} className="font-medium hover:underline">
                      {title}
                    </Link>
                  )}
                  <span className="text-xs text-muted-foreground">
                    {t.date(n.createdAt, { dateStyle: "medium", timeStyle: "short" })}
                    {isMessage && n.createdBy && ` · ${n.createdBy.firstName} ${n.createdBy.lastName}`}
                  </span>
                </div>
                {message && (
                  <p className={cn("text-sm text-muted-foreground", isMessage ? "whitespace-pre-line" : "line-clamp-2")}>{message}</p>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <section className="grid gap-2 rounded-xl border p-4">
        <h2 className="flex items-center gap-2 font-medium">
          <Bell className="size-4" aria-hidden /> {t("Email")}
        </h2>
        <p className="text-sm text-muted-foreground">
          {user.emailNotifications
            ? t("You get an email at {email} for each new notification.", { email: user.email })
            : t("You don't get emails. You still see notifications here.")}
        </p>
        <form action={setEmailNotifications.bind(null, !user.emailNotifications)}>
          <Button type="submit" variant="outline" size="sm">
            {user.emailNotifications ? t("Turn off emails") : t("Turn on emails")}
          </Button>
        </form>
      </section>
    </>
  );
}
