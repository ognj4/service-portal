// Lista rezervnih delova: filter po statusu i po delovima bez linka ka webshopu, pretraga po šifri, nazivu i OEM šifri, sortiranje i paginacija.
import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { cn } from "@/lib/utils";
import { PART_STATUS_LABELS } from "@/lib/parts/parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PartStatusBadge } from "@/components/admin/part-status-badge";
import { RowActions } from "@/components/admin/row-actions";
import { deletePartFromList } from "./actions";
import { PartStatus } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import { listHref, pageCountOf, readListParams, type SortOption } from "@/lib/admin/list";
import { HiddenFields, ListPagination, SortSelect } from "@/components/admin/list-controls";

export const metadata: Metadata = { title: "Parts · Admin · Service Portal" };

const SORTS: SortOption<Prisma.SparePartOrderByWithRelationInput[]>[] = [
  { value: "number", label: "Part number A–Z", orderBy: [{ partNumber: "asc" }] },
  { value: "number-desc", label: "Part number Z–A", orderBy: [{ partNumber: "desc" }] },
  { value: "newest", label: "Newest added", orderBy: [{ createdAt: "desc" }] },
  { value: "oldest", label: "Oldest added", orderBy: [{ createdAt: "asc" }] },
  { value: "updated", label: "Recently updated", orderBy: [{ updatedAt: "desc" }] },
  { value: "name", label: "Name A–Z", orderBy: [{ name: "asc" }] },
];

const dateFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" });

export default function PartsPage(props: PageProps<"/admin/parts">) {
  return (
    <div className="grid gap-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Spare parts</h1>
        <div className="flex gap-2">
          <Button variant="outline" asChild>
            <Link href="/admin/images/bulk">Bulk images</Link>
          </Button>
          <Button asChild>
            <Link href="/admin/parts/new">New part</Link>
          </Button>
        </div>
      </div>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <PartList searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

async function PartList({ searchParams }: { searchParams: PageProps<"/admin/parts">["searchParams"] }) {
  await requireAdmin();
  const params = await searchParams;
  const status = Object.values(PartStatus).find((s) => s === first(params.status));
  const q = first(params.q).trim().slice(0, 100);
  const { page, pageSize, sort, skip, query } = readListParams((key) => first(params[key]), SORTS);
  const missing = first(params.links) === "missing";
  const shops = await db.webshop.findMany({ where: { status: "ACTIVE" }, select: { id: true } });

  const contains = { contains: q, mode: "insensitive" } as const;
  const where: Prisma.SparePartWhereInput = {
    ...(status ? { status } : {}),
    ...(q ? { OR: [{ partNumber: contains }, { name: contains }, { oemPartNumber: contains }] } : {}),
    // Bez linka na bar jednom aktivnom webshopu.
    ...(missing && shops.length > 0
      ? { AND: [{ OR: shops.map((shop) => ({ webshopLinks: { none: { webshopId: shop.id } } })) }] }
      : {}),
  };
  const [total, parts] = await Promise.all([
    db.sparePart.count({ where }),
    db.sparePart.findMany({
      where,
      orderBy: [...sort.orderBy, { id: "asc" }],
      skip,
      take: pageSize,
      select: {
        id: true,
        partNumber: true,
        name: true,
        oemPartNumber: true,
        status: true,
        createdAt: true,
        replacedBy: { select: { id: true, partNumber: true } },
        _count: { select: { productParts: true } },
        webshopLinks: { where: { webshop: { status: "ACTIVE" } }, select: { webshopId: true } },
      },
    }),
  ]);
  const pageCount = pageCountOf(total, pageSize);

  const current = { status, q: q || undefined, links: missing ? "missing" : undefined, ...query };
  const href = (changes: Record<string, string | number | undefined>) => listHref("/admin/parts", current, changes);
  const pill = (active: boolean) =>
    cn("rounded-md px-3 py-1.5 text-sm font-medium hover:bg-accent", active && "bg-accent");

  return (
    <>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1">
          <Link href={href({ status: undefined })} className={pill(!status)}>
            Any status
          </Link>
          {Object.values(PartStatus).map((s) => (
            <Link key={s} href={href({ status: s })} className={pill(status === s)}>
              {PART_STATUS_LABELS[s]}
            </Link>
          ))}
          {shops.length > 0 && (
            <Link href={href({ links: missing ? undefined : "missing" })} className={cn(pill(missing), "ml-2 border")}>
              Missing webshop links
            </Link>
          )}
        </div>
        <form action="/admin/parts" className="flex gap-2">
          <HiddenFields values={current} omit={["q"]} />
          <label htmlFor="q" className="sr-only">
            Search parts
          </label>
          <Input id="q" name="q" type="search" defaultValue={q} placeholder="Part number, name, OEM no." className="sm:w-64" />
          <Button type="submit" variant="outline">
            Search
          </Button>
        </form>
      </div>
      <div className="flex justify-end">
        <SortSelect action="/admin/parts" value={sort.value} options={SORTS} hidden={current} />
      </div>

      {parts.length === 0 ? (
        <p className="rounded-xl border p-8 text-center text-muted-foreground">No parts found.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Part number</th>
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">OEM no.</th>
                <th className="px-4 py-3 font-medium">Used in</th>
                {shops.length > 0 && <th className="px-4 py-3 font-medium">Webshops</th>}
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Added</th>
                <th className="px-4 py-3">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {parts.map((part) => (
                <tr key={part.id} className="align-top">
                  <td className="px-4 py-3 font-mono text-xs">
                    <Link href={`/admin/parts/${part.id}`} className="font-medium hover:underline">
                      {part.partNumber}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    {part.name}
                    {part.replacedBy && (
                      <div className="text-muted-foreground">
                        Replaced by{" "}
                        <Link href={`/admin/parts/${part.replacedBy.id}`} className="font-mono text-xs hover:underline">
                          {part.replacedBy.partNumber}
                        </Link>
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{part.oemPartNumber ?? "—"}</td>
                  <td className="px-4 py-3">{part._count.productParts}</td>
                  {shops.length > 0 && (
                    <td className={cn("px-4 py-3", part.webshopLinks.length < shops.length && "text-amber-700")}>
                      {part.webshopLinks.length} / {shops.length}
                    </td>
                  )}
                  <td className="px-4 py-3">
                    <PartStatusBadge status={part.status} />
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{dateFormat.format(part.createdAt)}</td>
                  <td className="px-4 py-3">
                    <RowActions
                      editHref={`/admin/parts/${part.id}`}
                      deleteAction={deletePartFromList.bind(null, part.id)}
                      confirmText={`Delete ${part.partNumber} permanently? This cannot be undone.`}
                      label={`part ${part.partNumber}`}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ListPagination page={page} pageCount={pageCount} pageSize={pageSize} total={total} noun="parts" href={href} />
    </>
  );
}
