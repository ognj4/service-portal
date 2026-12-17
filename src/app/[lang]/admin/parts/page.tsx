// Lista rezervnih delova: filter po statusu, po delovima bez linka ka webshopu i bez "Compatible with",
// pretraga po šifri, nazivu, OEM šifri i "Compatible with", sortiranje, paginacija, masovne akcije (status, brisanje)
// i izmena "Compatible with" na licu mesta.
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
import { deletePartFromList, savePartCompatibleWith } from "./actions";
import { CompatibleWithCell } from "@/components/admin/compatible-with-cell";
import type { Prisma } from "@/generated/prisma/client";
import { listHref, pageCountOf, readListParams, type SortOption } from "@/lib/admin/list";
import { HiddenFields, ListPagination, SortSelect } from "@/components/admin/list-controls";
import { getT, pageMetadata } from "@/lib/i18n/server";
import { normalizePartFilter, partListWhere } from "@/lib/parts/admin-filter";
import { PartBulkActions, SelectPagePartsCheckbox, SelectPartCheckbox } from "@/components/admin/part-bulk-actions";
import { PartStatus } from "@/generated/prisma/enums";

export const generateMetadata = () => pageMetadata("Parts", "Admin");

const SORTS: SortOption<Prisma.SparePartOrderByWithRelationInput[]>[] = [
  { value: "number", label: "Part number A–Z", orderBy: [{ partNumber: "asc" }] },
  { value: "number-desc", label: "Part number Z–A", orderBy: [{ partNumber: "desc" }] },
  { value: "newest", label: "Newest added", orderBy: [{ createdAt: "desc" }] },
  { value: "oldest", label: "Oldest added", orderBy: [{ createdAt: "asc" }] },
  { value: "updated", label: "Recently updated", orderBy: [{ updatedAt: "desc" }] },
  { value: "name", label: "Name A–Z", orderBy: [{ name: "asc" }] },
];

export default async function PartsPage(props: PageProps<"/[lang]/admin/parts">) {
  const t = await getT();
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">{t("Spare parts")}</h1>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link href="/admin/images/bulk">{t("Bulk images")}</Link>
          </Button>
          <Button asChild>
            <Link href="/admin/parts/new">{t("New part")}</Link>
          </Button>
        </div>
      </div>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
        <PartList searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

async function PartList({ searchParams }: { searchParams: PageProps<"/[lang]/admin/parts">["searchParams"] }) {
  const t = await getT();
  await requireAdmin();
  const params = await searchParams;
  const filter = normalizePartFilter({ status: first(params.status), q: first(params.q), links: first(params.links), compat: first(params.compat) });
  const { status, q = "" } = filter;
  const missing = filter.links === "missing";
  const noCompat = filter.compat === "missing";
  const { page, pageSize, sort, skip, query } = readListParams((key) => first(params[key]), SORTS);
  const shops = await db.webshop.findMany({ where: { status: "ACTIVE" }, select: { id: true } });
  const where = partListWhere(filter, shops.map((shop) => shop.id));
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
        compatibleWith: true,
        status: true,
        createdAt: true,
        replacedBy: { select: { id: true, partNumber: true } },
        _count: { select: { productParts: true } },
        webshopLinks: { where: { webshop: { status: "ACTIVE" } }, select: { webshopId: true } },
      },
    }),
  ]);
  const pageCount = pageCountOf(total, pageSize);

  const current = { status, q: q || undefined, links: missing ? "missing" : undefined, compat: noCompat ? "missing" : undefined, ...query };
  const href = (changes: Record<string, string | number | undefined>) => listHref("/admin/parts", current, changes);
  const pill = (active: boolean) =>
    cn("rounded-md px-3 py-1.5 text-sm font-medium hover:bg-accent", active && "bg-accent");

  return (
    <>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1">
          <Link href={href({ status: undefined })} className={pill(!status)}>
            {t("Any status")}
          </Link>
          {Object.values(PartStatus).map((s) => (
            <Link key={s} href={href({ status: s })} className={pill(status === s)}>
              {t(PART_STATUS_LABELS[s])}
            </Link>
          ))}
          {shops.length > 0 && (
            <Link href={href({ links: missing ? undefined : "missing" })} className={cn(pill(missing), "ml-2 border")}>
              {t("Missing webshop links")}
            </Link>
          )}
          <Link href={href({ compat: noCompat ? undefined : "missing" })} className={cn(pill(noCompat), "ml-2 border")}>
            {t("Without Compatible with")}
          </Link>
        </div>
        <form action="/admin/parts" className="flex gap-2">
          <HiddenFields values={current} omit={["q"]} />
          <label htmlFor="q" className="sr-only">
            {t("Search parts")}
          </label>
          <Input id="q" name="q" type="search" defaultValue={q} placeholder={t("Part number, name, OEM no., compatible with")} className="sm:w-80" />
          <Button type="submit" variant="outline">
            {t("Search")}
          </Button>
        </form>
      </div>
      <div className="flex justify-end">
        <SortSelect action="/admin/parts" value={sort.value} options={SORTS} hidden={current} />
      </div>

      {parts.length === 0 ? (
        <p className="rounded-xl border p-8 text-center text-muted-foreground">{t("No parts found.")}</p>
      ) : (
        <PartBulkActions key={`${JSON.stringify(filter)}:${sort.value}:${pageSize}:${page}`} pageIds={parts.map((p) => p.id)} total={total} filter={filter}>
          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-muted-foreground">
                <tr>
                  <th className="w-10 py-3 pl-4">
                    <SelectPagePartsCheckbox />
                  </th>
                  <th className="px-4 py-3 font-medium">{t("Part number")}</th>
                  <th className="px-4 py-3 font-medium">{t("Name")}</th>
                  <th className="px-4 py-3 font-medium">{t("OEM no.")}</th>
                  <th className="w-1/3 px-4 py-3 font-medium">{t("Compatible with")}</th>
                  <th className="px-4 py-3 font-medium">{t("Used in")}</th>
                  {shops.length > 0 && <th className="px-4 py-3 font-medium">{t("Webshops")}</th>}
                  <th className="px-4 py-3 font-medium">{t("Status")}</th>
                  <th className="px-4 py-3 font-medium">{t("Added")}</th>
                  <th className="px-4 py-3">
                    <span className="sr-only">{t("Actions")}</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {parts.map((part) => (
                  <tr key={part.id} className="align-top">
                    <td className="py-3 pl-4">
                      <SelectPartCheckbox id={part.id} label={part.partNumber} />
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">
                      <Link href={`/admin/parts/${part.id}`} className="font-medium hover:underline">
                        {part.partNumber}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      {part.name}
                      {part.replacedBy && (
                        <div className="text-muted-foreground">
                          {t("Replaced by")}{" "}
                          <Link href={`/admin/parts/${part.replacedBy.id}`} className="font-mono text-xs hover:underline">
                            {part.replacedBy.partNumber}
                          </Link>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{part.oemPartNumber ?? "—"}</td>
                    <td className="px-4 py-2">
                      <CompatibleWithCell
                        key={part.compatibleWith ?? ""}
                        value={part.compatibleWith}
                        label={part.partNumber}
                        save={savePartCompatibleWith.bind(null, part.id)}
                      />
                    </td>
                    <td className="px-4 py-3">{part._count.productParts}</td>
                    {shops.length > 0 && (
                      <td className={cn("px-4 py-3", part.webshopLinks.length < shops.length && "text-amber-700")}>
                        {part.webshopLinks.length} / {shops.length}
                      </td>
                    )}
                    <td className="px-4 py-3">
                      <PartStatusBadge status={part.status} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{t.date(part.createdAt)}</td>
                    <td className="px-4 py-3">
                      <RowActions
                        editHref={`/admin/parts/${part.id}`}
                        deleteAction={deletePartFromList.bind(null, part.id)}
                        confirmText={t("Delete {name} permanently? This cannot be undone.", { name: part.partNumber })}
                        label={part.partNumber}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </PartBulkActions>
      )}

      <ListPagination page={page} pageCount={pageCount} pageSize={pageSize} total={total} href={href} />
    </>
  );
}
