// Sva poslata obaveštenja i status mejlova (poslato, čeka, neuspelo).
import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { emailConfigured } from "@/lib/notifications/notifications";

export const metadata: Metadata = { title: "Notifications · Admin · Service Portal" };

const dateTime = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });

export default function AdminNotificationsPage() {
  return (
    <div className="grid gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Notifications</h1>
        <p className="text-sm text-muted-foreground">
          Notify users from a published service info or document page. Here you see what was sent.
        </p>
      </div>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <NotificationList />
      </Suspense>
    </div>
  );
}

async function NotificationList() {
  await requireAdmin();
  const [notifications, counts] = await Promise.all([
    db.notification.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        title: true,
        createdAt: true,
        serviceInfoId: true,
        documentVersion: { select: { documentId: true } },
        createdBy: { select: { username: true } },
      },
    }),
    db.emailDelivery.groupBy({ by: ["notificationId", "status"], _count: { _all: true } }),
  ]);
  const count = (id: string, status: string) =>
    counts.find((c) => c.notificationId === id && c.status === status)?._count._all ?? 0;

  return (
    <>
      {!emailConfigured() && (
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-800">
          Email is not set up yet. Add the SMTP settings to the server environment; until then emails wait.
        </p>
      )}
      {notifications.length === 0 ? (
        <p className="rounded-xl border p-8 text-center text-muted-foreground">No notifications yet.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Notification</th>
                <th className="px-4 py-3 font-medium">Created</th>
                <th className="px-4 py-3 font-medium">Sent</th>
                <th className="px-4 py-3 font-medium">Waiting</th>
                <th className="px-4 py-3 font-medium">Failed</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {notifications.map((n) => {
                const href = n.serviceInfoId
                  ? `/admin/service-info/${n.serviceInfoId}`
                  : n.documentVersion
                    ? `/admin/documents/${n.documentVersion.documentId}`
                    : null;
                const failed = count(n.id, "FAILED");
                return (
                  <tr key={n.id} className="align-top">
                    <td className="px-4 py-3">
                      {href ? (
                        <Link href={href} className="font-medium hover:underline">
                          {n.title}
                        </Link>
                      ) : (
                        <span className="font-medium">{n.title}</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                      {dateTime.format(n.createdAt)}
                      {n.createdBy && ` by ${n.createdBy.username}`}
                    </td>
                    <td className="px-4 py-3">{count(n.id, "SENT")}</td>
                    <td className="px-4 py-3">{count(n.id, "PENDING")}</td>
                    <td className={failed > 0 ? "px-4 py-3 font-medium text-destructive" : "px-4 py-3"}>{failed}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
