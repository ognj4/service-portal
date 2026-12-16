// Povratne informacije korisnika: nove na vrhu, admin ih označava kao rešene.
import { Suspense } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth/dal";
import { db } from "@/lib/db";
import { FEEDBACK_KIND_LABELS } from "@/lib/feedback/validation";
import { cn } from "@/lib/utils";
import { setFeedbackDone } from "@/app/[lang]/feedback/actions";
import { listHref, pageCountOf, readListParams, type SortOption } from "@/lib/admin/list";
import { ListPagination, SortSelect } from "@/components/admin/list-controls";
import type { Prisma } from "@/generated/prisma/client";
import { getT, pageMetadata } from "@/lib/i18n/server";

export const generateMetadata = () => pageMetadata("Feedback", "Admin");

const DATE_TIME = { dateStyle: "medium", timeStyle: "short" } as const;

const SORTS: SortOption<Prisma.FeedbackOrderByWithRelationInput[]>[] = [
  { value: "newest", label: "Open first, newest", orderBy: [{ status: "asc" }, { createdAt: "desc" }] },
  { value: "latest", label: "Newest", orderBy: [{ createdAt: "desc" }] },
  { value: "oldest", label: "Oldest", orderBy: [{ createdAt: "asc" }] },
];

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

export default async function AdminFeedbackPage({ searchParams }: PageProps<"/[lang]/admin/feedback">) {
  const t = await getT();
  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t("Feedback")}</h1>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
        <FeedbackList searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function FeedbackList({ searchParams }: Pick<PageProps<"/[lang]/admin/feedback">, "searchParams">) {
  const t = await getT();
  await requireAdmin();
  const params = await searchParams;
  const all = first(params.show) === "all";
  const { page, pageSize, sort, skip, query } = readListParams((key) => first(params[key]), SORTS);
  const where: Prisma.FeedbackWhereInput = all ? {} : { status: "NEW" };
  const [items, open, total] = await Promise.all([
    db.feedback.findMany({
      where,
      orderBy: [...sort.orderBy, { id: "asc" }],
      skip,
      take: pageSize,
      select: {
        id: true,
        kind: true,
        message: true,
        pageUrl: true,
        status: true,
        createdAt: true,
        user: { select: { firstName: true, lastName: true, companyName: true, email: true } },
      },
    }),
    db.feedback.count({ where: { status: "NEW" } }),
    db.feedback.count({ where }),
  ]);
  const pageCount = pageCountOf(total, pageSize);
  const current = { show: all ? "all" : undefined, ...query };
  const href = (changes: Record<string, string | number | undefined>) => listHref("/admin/feedback", current, changes);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <Button variant={all ? "outline" : "default"} size="sm" asChild>
            <Link href={href({ show: undefined })}>{t("Open ({count})", { count: open })}</Link>
          </Button>
          <Button variant={all ? "default" : "outline"} size="sm" asChild>
            <Link href={href({ show: "all" })}>{t("All")}</Link>
          </Button>
        </div>
        <SortSelect action="/admin/feedback" value={sort.value} options={SORTS} hidden={current} />
      </div>
      {items.length === 0 ? (
        <p className="rounded-xl border p-8 text-center text-muted-foreground">
          {all ? t("No feedback yet.") : t("No open feedback.")}
        </p>
      ) : (
        <ul className="divide-y rounded-xl border">
          {items.map((item) => {
            const done = item.status === "DONE";
            return (
              <li key={item.id} className={cn("grid gap-2 px-4 py-3", done && "opacity-60")}>
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="rounded-full border px-2 py-0.5 text-xs font-medium">
                    {t(FEEDBACK_KIND_LABELS[item.kind])}
                  </span>
                  <span className="text-sm font-medium">
                    {item.user.firstName} {item.user.lastName}
                  </span>
                  <span className="text-sm text-muted-foreground">{item.user.companyName}</span>
                  <a href={`mailto:${item.user.email}`} className="text-sm text-muted-foreground hover:underline">
                    {item.user.email}
                  </a>
                  <span className="text-xs text-muted-foreground">{t.date(item.createdAt, DATE_TIME)}</span>
                </div>
                <p className="text-sm whitespace-pre-wrap">{item.message}</p>
                <div className="flex flex-wrap items-center gap-3">
                  {item.pageUrl && (
                    <Link href={item.pageUrl} className="text-xs text-muted-foreground hover:underline">
                      {t("Page: {url}", { url: item.pageUrl })}
                    </Link>
                  )}
                  <form action={setFeedbackDone.bind(null, item.id, !done)} className="ml-auto">
                    <Button type="submit" variant="outline" size="sm">
                      {done ? t("Reopen") : t("Mark as done")}
                    </Button>
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <ListPagination page={page} pageCount={pageCount} pageSize={pageSize} total={total} href={href} />
    </>
  );
}
