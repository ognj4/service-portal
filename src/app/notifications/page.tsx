// Obaveštenja korisnika: nove servisne informacije i dokumenti. Nova su označena;
// posle otvaranja stranice sva se računaju kao pročitana (MarkSeen). Ovde se isključuju i mejlovi.
import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/dal";
import { db } from "@/lib/db";
import { unreadSince } from "@/lib/notifications/content";
import { VISIBLE_NOTIFICATION } from "@/lib/notifications/notifications";
import { cn } from "@/lib/utils";
import { setEmailNotifications } from "./actions";
import { MarkSeen } from "./mark-seen";

export const metadata: Metadata = { title: "Notifications · Service Portal" };

const dateTime = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });

export default function NotificationsPage() {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-4xl content-start gap-6 px-4 py-8">
        <h1 className="text-2xl font-semibold tracking-tight">Notifications</h1>
        <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
          <Notifications />
        </Suspense>
      </main>
    </div>
  );
}

async function Notifications() {
  const current = await requireUser();
  const [user, notifications] = await Promise.all([
    db.user.findUniqueOrThrow({
      where: { id: current.id },
      select: { notificationsSeenAt: true, createdAt: true, emailNotifications: true, email: true },
    }),
    db.notification.findMany({
      where: VISIBLE_NOTIFICATION,
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { id: true, title: true, message: true, url: true, createdAt: true },
    }),
  ]);
  const since = unreadSince(user);
  return (
    <>
      <MarkSeen />
      {notifications.length === 0 ? (
        <p className="rounded-xl border p-8 text-center text-muted-foreground">No notifications yet.</p>
      ) : (
        <ul className="divide-y rounded-xl border">
          {notifications.map((n) => {
            const unread = n.createdAt > since;
            return (
              <li key={n.id} className={cn("grid gap-1 px-4 py-3", unread && "bg-primary/5")}>
                <div className="flex flex-wrap items-baseline gap-x-3">
                  {unread && (
                    <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground">
                      New
                    </span>
                  )}
                  <Link href={n.url} className="font-medium hover:underline">
                    {n.title}
                  </Link>
                  <span className="text-xs text-muted-foreground">{dateTime.format(n.createdAt)}</span>
                </div>
                {n.message && <p className="line-clamp-2 text-sm text-muted-foreground">{n.message}</p>}
              </li>
            );
          })}
        </ul>
      )}

      <section className="grid gap-2 rounded-xl border p-4">
        <h2 className="flex items-center gap-2 font-medium">
          <Bell className="size-4" aria-hidden /> Email
        </h2>
        <p className="text-sm text-muted-foreground">
          {user.emailNotifications
            ? `You get an email at ${user.email} for each new notification.`
            : "You don't get emails. You still see notifications here."}
        </p>
        <form action={setEmailNotifications.bind(null, !user.emailNotifications)}>
          <Button type="submit" variant="outline" size="sm">
            {user.emailNotifications ? "Turn off emails" : "Turn on emails"}
          </Button>
        </form>
      </section>
    </>
  );
}
