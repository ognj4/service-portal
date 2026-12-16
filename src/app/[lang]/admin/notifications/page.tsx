// Sva poslata obaveštenja i status mejlova (poslato, čeka, neuspelo).
import { Suspense } from "react";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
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
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("Notifications")}</h1>
        <p className="text-sm text-muted-foreground">
          {t("Notify users from a published service info or document page. Here you see what was sent.")}
        </p>
      </div>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
        <NotificationList searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function NotificationList({ searchParams }: Pick<PageProps<"/[lang]/admin/notifications">, "searchParams">) {
  const t = await getT();
  await requireAdmin();
  const params = await searchParams;
  const { page, pageSize, sort, skip, query } = readListParams((key) => first(params[key]), SORTS);
  const [total, notifications] = await Promise.all([
    db.notification.count(),
    db.notification.findMany({
      orderBy: [...sort.orderBy, { id: "asc" }],
      skip,
      take: pageSize,
      select: {
        id: true,
        title: true,
        createdAt: true,
        serviceInfoId: true,
        documentVersion: { select: { documentId: true } },
        createdBy: { select: { username: true } },
      },
    }),
  ]);
  // Brojimo mejlove samo za obaveštenja na ovoj strani.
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
                <th className="px-4 py-3 font-medium">{t("Created")}</th>
                <th className="px-4 py-3 font-medium">{t("Sent")}</th>
                <th className="px-4 py-3 font-medium">{t("Waiting")}</th>
                <th className="px-4 py-3 font-medium">{t("Failed")}</th>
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
                      {t.date(n.createdAt, DATE_TIME)}
                      {n.createdBy && `, ${n.createdBy.username}`}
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
      <ListPagination page={page} pageCount={pageCount} pageSize={pageSize} total={total} href={href} />
    </>
  );
}
