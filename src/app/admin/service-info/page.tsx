// Lista servisnih informacija i biltena: filter po vrsti i statusu, pretraga po broju i naslovu.
import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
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

export const metadata: Metadata = { title: "Service info · Admin · Service Portal" };

const PAGE_SIZE = 50;

export default function ServiceInfoListPage(props: PageProps<"/admin/service-info">) {
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Service info</h1>
          <p className="text-sm text-muted-foreground">Service bulletins, technical notes, known issues and similar.</p>
        </div>
        <Button asChild>
          <Link href="/admin/service-info/new">New service info</Link>
        </Button>
      </div>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <ServiceInfoList searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

async function ServiceInfoList({ searchParams }: { searchParams: PageProps<"/admin/service-info">["searchParams"] }) {
  await requireAdmin();
  const params = await searchParams;
  const typeParam = first(params.type);
  const type = isServiceInfoType(typeParam) ? typeParam : undefined;
  const status = Object.values(PublishStatus).find((s) => s === first(params.status));
  const q = first(params.q).trim().slice(0, 100);
  const page = Math.max(1, Number.parseInt(first(params.page), 10) || 1);

  const where: Prisma.ServiceInfoWhereInput = {
    ...(type ? { type } : {}),
    ...(status ? { publishStatus: status } : {}),
    ...(q
      ? {
          OR: [
            { number: { contains: q, mode: "insensitive" } },
            { title: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [total, items] = await Promise.all([
    db.serviceInfo.count({ where }),
    db.serviceInfo.findMany({
      where,
      orderBy: [{ issueDate: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        number: true,
        title: true,
        type: true,
        issueDate: true,
        publishStatus: true,
        brand: { select: { name: true } },
        _count: { select: { links: true } },
      },
    }),
  ]);
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const href = (changes: Record<string, string | number | undefined>) => {
    const merged = { type, status, q: q || undefined, page: undefined, ...changes };
    const next = new URLSearchParams();
    for (const [key, value] of Object.entries(merged)) {
      if (value !== undefined && value !== "" && !(key === "page" && String(value) === "1")) next.set(key, String(value));
    }
    const query = next.toString();
    return query ? `/admin/service-info?${query}` : "/admin/service-info";
  };
  const pill = (active: boolean) =>
    cn("rounded-md px-3 py-1.5 text-sm font-medium hover:bg-accent", active && "bg-accent");

  return (
    <>
      <div className="grid gap-3">
        <div className="flex flex-wrap gap-1">
          <Link href={href({ type: undefined })} className={pill(!type)}>
            All types
          </Link>
          {SERVICE_INFO_TYPES.map((t) => (
            <Link key={t} href={href({ type: t })} className={pill(type === t)}>
              {SERVICE_INFO_TYPE_LABELS[t]}
            </Link>
          ))}
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-1">
            <Link href={href({ status: undefined })} className={pill(!status)}>
              Any status
            </Link>
            {(["DRAFT", "PUBLISHED", "ARCHIVED"] as const).map((s) => (
              <Link key={s} href={href({ status: s })} className={pill(status === s)}>
                {s === "DRAFT" ? "Draft" : s === "PUBLISHED" ? "Published" : "Archived"}
              </Link>
            ))}
          </div>
          <form action="/admin/service-info" className="flex gap-2">
            {type && <input type="hidden" name="type" value={type} />}
            {status && <input type="hidden" name="status" value={status} />}
            <label htmlFor="q" className="sr-only">
              Search service info
            </label>
            <Input id="q" name="q" type="search" defaultValue={q} placeholder="Number or title" className="sm:w-64" />
            <Button type="submit" variant="outline">
              Search
            </Button>
          </form>
        </div>
      </div>

      {items.length === 0 ? (
        <p className="rounded-xl border p-8 text-center text-muted-foreground">No service info found.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Number</th>
                <th className="px-4 py-3 font-medium">Title</th>
                <th className="px-4 py-3 font-medium">Brand</th>
                <th className="px-4 py-3 font-medium">Issue date</th>
                <th className="px-4 py-3 font-medium">Devices</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3">
                  <span className="sr-only">Actions</span>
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
                    <div className="text-muted-foreground">{SERVICE_INFO_TYPE_LABELS[item.type]}</div>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{item.brand?.name ?? "All"}</td>
                  <td className="whitespace-nowrap px-4 py-3">{formatIssueDate(item.issueDate)}</td>
                  <td className="px-4 py-3">{item._count.links}</td>
                  <td className="px-4 py-3">
                    <PublishStatusBadge status={item.publishStatus} />
                  </td>
                  <td className="px-4 py-3">
                    <RowActions
                      editHref={`/admin/service-info/${item.id}`}
                      deleteAction={deleteServiceInfoFromList.bind(null, item.id)}
                      confirmText={`Delete ${item.number} permanently? This cannot be undone.`}
                      label={`service info ${item.number}`}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pageCount > 1 && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">
            Page {page} of {pageCount} · {total} items
          </span>
          <div className="flex gap-2">
            {page > 1 && (
              <Button variant="outline" size="sm" asChild>
                <Link href={href({ page: page - 1 })}>Previous</Link>
              </Button>
            )}
            {page < pageCount && (
              <Button variant="outline" size="sm" asChild>
                <Link href={href({ page: page + 1 })}>Next</Link>
              </Button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
