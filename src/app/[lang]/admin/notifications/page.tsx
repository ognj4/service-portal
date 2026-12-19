// All sent notifications and email status (sent, waiting, failed), plus a button for a new hand-written notification.
// Technicians see and delete only their own notifications; admins see all.
import { Suspense } from "react";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireContributor } from "@/lib/auth/dal";
import { canAccessAdmin } from "@/lib/auth/roles";
import { Button } from "@/components/ui/button";
import { RowActions } from "@/components/admin/row-actions";
import { AUDIENCE_LABELS } from "@/lib/notifications/content";
import { deleteNotification } from "./actions";
import { emailConfigured } from "@/lib/notifications/notifications";
import { listHref, pageCountOf, readListParams, type SortOption } from "@/lib/admin/list";
import { ListPagination, SortSelect } from "@/components/admin/list-controls";
import type { Prisma } from "@/generated/prisma/client";
import { getT, pageMetadata } from "@/lib/i18n/server";

export const generateMetadata = () => pageMetadata("Notifications", "Admin");

const DATE_TIME = { dateStyle: "medium", timeStyle: "short" } as const;

const SORTS: SortOption<Prisma.NotificationOrderByWithRelationInput[]>[] = [
  { value: "newest", label: "Newest", orderBy: [{ createdAt: "desc" }] },
  { value: "oldest", label: "Oldest", orderBy: [{ createdAt: "asc" }] },
  { value: "title", label: "Title A–Z", orderBy: [{ title: "asc" }] },
];

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

export default async function AdminNotificationsPage({ searchParams }: PageProps<"/[lang]/admin/notifications">) {
  const t = await getT();
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t("Notifications")}</h1>
          <p className="text-sm text-muted-foreground">
            {t("Notify users from a published service info or document page, or write a notification for technicians and employees. Here you see what was sent.")}
          </p>
        </div>
        <Button asChild>
          <Link href="/admin/notifications/new">{t("New notification")}</Link>
        </Button>
      </div>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
        <NotificationList searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function NotificationList({ searchParams }: Pick<PageProps<"/[lang]/admin/notifications">, "searchParams">) {
  const t = await getT();
  const user = await requireContributor();
  const params = await searchParams;
  const { page, pageSize, sort, skip, query } = readListParams((key) => first(params[key]), SORTS);
  // Technicians see only notifications they sent themselves.
  const where: Prisma.NotificationWhereInput = canAccessAdmin(user.role) ? {} : { createdById: user.id };
  const [total, notifications] = await Promise.all([
    db.notification.count({ where }),
    db.notification.findMany({
      where,
      orderBy: [...sort.orderBy, { id: "asc" }],
      skip,
      take: pageSize,
      select: {
        id: true,
        title: true,
        kind: true,
        audience: true,
        createdAt: true,
        serviceInfoId: true,
        documentVersion: { select: { documentId: true } },
        createdBy: { select: { username: true } },
      },
    }),
  ]);
  // We count emails only for the notifications on this page.
  const counts = await db.emailDelivery.groupBy({
    by: ["notificationId", "status"],
    where: { notificationId: { in: notifications.map((n) => n.id) } },
    _count: { _all: true },
  });
  const pageCount = pageCountOf(total, pageSize);
  const href = (changes: Record<string, string | number | undefined>) => listHref("/admin/notifications", query, changes);
  const count = (id: string, status: string) =>
    counts.find((c) => c.notificationId === id && c.status === status)?._count._all ?? 0;

  return (
    <>
      {!emailConfigured() && (
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-800">
          {t("Email is not set up yet. Add the SMTP settings to the server environment; until then emails wait.")}
        </p>
      )}
      {total > 0 && (
        <div className="flex justify-end">
          <SortSelect action="/admin/notifications" value={sort.value} options={SORTS} hidden={query} />
        </div>
      )}
      {notifications.length === 0 ? (
        <p className="rounded-xl border p-8 text-center text-muted-foreground">{t("No notifications yet.")}</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">{t("Notification")}</th>
                <th className="px-4 py-3 font-medium">{t("Sent to")}</th>
                <th className="px-4 py-3 font-medium">{t("Created")}</th>
                <th className="px-4 py-3 font-medium">{t("Sent")}</th>
                <th className="px-4 py-3 font-medium">{t("Waiting")}</th>
                <th className="px-4 py-3 font-medium">{t("Failed")}</th>
                <th className="px-4 py-3">
                  <span className="sr-only">{t("Actions")}</span>
                </th>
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
                    <td className="px-4 py-3 text-muted-foreground">{t(AUDIENCE_LABELS[n.audience])}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                      {t.date(n.createdAt, DATE_TIME)}
                      {n.createdBy && `, ${n.createdBy.username}`}
                    </td>
                    <td className="px-4 py-3">{count(n.id, "SENT")}</td>
                    <td className="px-4 py-3">{count(n.id, "PENDING")}</td>
                    <td className={failed > 0 ? "px-4 py-3 font-medium text-destructive" : "px-4 py-3"}>{failed}</td>
                    <td className="px-4 py-3">
                      <RowActions
                        deleteAction={deleteNotification.bind(null, n.id)}
                        confirmText={t("Delete the notification {name}? Users no longer see it.", { name: n.title })}
                        label={n.title}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <ListPagination page={page} pageCount={pageCount} pageSize={pageSize} total={total} href={href} />
    </>
  );
}
