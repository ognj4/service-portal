// Service info and bulletins list: filter by type and status, search by number and title, sorting and pages.
import { Suspense } from "react";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireContributor } from "@/lib/auth/dal";
import { canAccessAdmin } from "@/lib/auth/roles";
import { VisibilityBadge } from "@/components/admin/visibility-badge";
import { cn } from "@/lib/utils";
import { formatIssueDate } from "@/lib/documents/documents";
import { SERVICE_INFO_TYPE_LABELS, SERVICE_INFO_TYPES, isServiceInfoType } from "@/lib/service-info/service-info";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PublishStatusBadge } from "@/components/admin/publish-status-badge";
import { RowActions } from "@/components/admin/row-actions";
import { deleteServiceInfoFromList } from "./actions";
import { PublishStatus } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import { listHref, pageCountOf, readListParams, type SortOption } from "@/lib/admin/list";
import { HiddenFields, ListPagination, SortSelect } from "@/components/admin/list-controls";
import { getT, pageMetadata } from "@/lib/i18n/server";
import { textContains, cleanSearchText } from "@/lib/search-text";
import { Search } from "lucide-react";

export const generateMetadata = () => pageMetadata("Service info", "Admin");

const SORTS: SortOption<Prisma.ServiceInfoOrderByWithRelationInput[]>[] = [
  { value: "issued", label: "Issue date, newest", orderBy: [{ issueDate: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }] },
  { value: "issued-asc", label: "Issue date, oldest", orderBy: [{ issueDate: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }] },
  { value: "newest", label: "Newest added", orderBy: [{ createdAt: "desc" }] },
  { value: "oldest", label: "Oldest added", orderBy: [{ createdAt: "asc" }] },
  { value: "updated", label: "Recently updated", orderBy: [{ updatedAt: "desc" }] },
  { value: "number", label: "Number A–Z", orderBy: [{ number: "asc" }] },
  { value: "title", label: "Title A–Z", orderBy: [{ title: "asc" }] },
];

export default async function ServiceInfoListPage(props: PageProps<"/[lang]/admin/service-info">) {
  const t = await getT();
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t("Service info")}</h1>
          <p className="text-sm text-muted-foreground">{t("Service bulletins, technical notes, known issues and similar.")}</p>
        </div>
        <Button asChild>
          <Link href="/admin/service-info/new">{t("New service info")}</Link>
        </Button>
      </div>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
        <ServiceInfoList searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

async function ServiceInfoList({ searchParams }: { searchParams: PageProps<"/[lang]/admin/service-info">["searchParams"] }) {
  const t = await getT();
  const user = await requireContributor();
  const params = await searchParams;
  const typeParam = first(params.type);
  const type = isServiceInfoType(typeParam) ? typeParam : undefined;
  const status = Object.values(PublishStatus).find((s) => s === first(params.status));
  const q = cleanSearchText(params.q);
  const { page, pageSize, sort, skip, query } = readListParams((key) => first(params[key]), SORTS);

  const where: Prisma.ServiceInfoWhereInput = {
    // Technicians see only their own posts here (they see all posts on the Service info page).
    ...(canAccessAdmin(user.role) ? {} : { createdById: user.id }),
    ...(type ? { type } : {}),
    ...(status ? { publishStatus: status } : {}),
    ...(q
      ? {
          OR: [
            { number: textContains(q) },
            { title: textContains(q) },
          ],
        }
      : {}),
  };

  const [total, items] = await Promise.all([
    db.serviceInfo.count({ where }),
    db.serviceInfo.findMany({
      where,
      orderBy: [...sort.orderBy, { id: "asc" }],
      skip,
      take: pageSize,
      select: {
        id: true,
        number: true,
        title: true,
        type: true,
        issueDate: true,
        publishStatus: true,
        visibility: true,
        createdAt: true,
        brand: { select: { name: true } },
        _count: { select: { links: true } },
      },
    }),
  ]);
  const pageCount = pageCountOf(total, pageSize);

  const current = { type, status, q: q || undefined, ...query };
  const href = (changes: Record<string, string | number | undefined>) => listHref("/admin/service-info", current, changes);
  const pill = (active: boolean) =>
    cn("rounded-md px-3 py-1.5 text-sm font-medium hover:bg-accent", active && "bg-accent");

  return (
    <>
      <div className="grid gap-3">
        <div className="flex flex-wrap gap-1">
          <Link href={href({ type: undefined })} className={pill(!type)}>
            {t("All types")}
          </Link>
          {SERVICE_INFO_TYPES.map((value) => (
            <Link key={value} href={href({ type: value })} className={pill(type === value)}>
              {t(SERVICE_INFO_TYPE_LABELS[value])}
            </Link>
          ))}
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-1">
            <Link href={href({ status: undefined })} className={pill(!status)}>
              {t("Any status")}
            </Link>
            {(["DRAFT", "PUBLISHED", "ARCHIVED"] as const).map((s) => (
              <Link key={s} href={href({ status: s })} className={pill(status === s)}>
                {s === "DRAFT" ? t("Draft") : s === "PUBLISHED" ? t("Published") : t("Archived")}
              </Link>
            ))}
          </div>
          <form action="/admin/service-info" className="flex gap-2">
            <HiddenFields values={current} omit={["q"]} />
            <label htmlFor="q" className="sr-only">
              {t("Search service info")}
            </label>
            <Input id="q" name="q" type="search" defaultValue={q} placeholder={t("Number or title")} className="sm:w-64" />
            <Button type="submit" variant="outline">
              <Search aria-hidden />
              {t("Search")}
            </Button>
          </form>
        </div>
        <div className="flex justify-end">
          <SortSelect action="/admin/service-info" value={sort.value} options={SORTS} hidden={current} />
        </div>
      </div>

      {items.length === 0 ? (
        <p className="rounded-xl border p-8 text-center text-muted-foreground">{t("No service info found.")}</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">{t("Number")}</th>
                <th className="px-4 py-3 font-medium">{t("Title")}</th>
                <th className="px-4 py-3 font-medium">{t("Brand")}</th>
                <th className="px-4 py-3 font-medium">{t("Issue date")}</th>
                <th className="px-4 py-3 font-medium">{t("Devices")}</th>
                <th className="px-4 py-3 font-medium">{t("Status")}</th>
                <th className="px-4 py-3 font-medium">{t("Added")}</th>
                <th className="px-4 py-3">
                  <span className="sr-only">{t("Actions")}</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {items.map((item) => (
                <tr key={item.id} className="align-top">
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-xs">{item.number}</td>
                  <td className="px-4 py-3">
                    <Link href={`/admin/service-info/${item.id}`} className="font-medium hover:underline">
                      {item.title}
                    </Link>
                    <div className="text-muted-foreground">{t(SERVICE_INFO_TYPE_LABELS[item.type])}</div>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{item.brand?.name ?? t("All")}</td>
                  <td className="whitespace-nowrap px-4 py-3">{formatIssueDate(item.issueDate)}</td>
                  <td className="px-4 py-3">{item._count.links}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      <PublishStatusBadge status={item.publishStatus} />
                      <VisibilityBadge visibility={item.visibility} />
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{t.date(item.createdAt)}</td>
                  <td className="px-4 py-3">
                    <RowActions
                      editHref={`/admin/service-info/${item.id}`}
                      deleteAction={deleteServiceInfoFromList.bind(null, item.id)}
                      confirmText={t("Delete {name} permanently? This cannot be undone.", { name: item.number })}
                      label={item.number}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ListPagination page={page} pageCount={pageCount} pageSize={pageSize} total={total} href={href} />
    </>
  );
}
