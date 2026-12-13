// Servisne informacije i bilteni za korisnike: pretraga i filteri po vrsti i brendu. Samo objavljeni.
import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { ServiceInfoList, SERVICE_INFO_ITEM_SELECT } from "@/components/catalog/service-info-list";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requireUser } from "@/lib/auth/dal";
import { db } from "@/lib/db";
import { cn } from "@/lib/utils";
import { PUBLIC_SERVICE_INFO, SERVICE_INFO_TYPE_LABELS, SERVICE_INFO_TYPES, isServiceInfoType } from "@/lib/service-info/service-info";
import type { Prisma } from "@/generated/prisma/client";

export const metadata: Metadata = { title: "Service info · Service Portal" };

const PAGE_SIZE = 50;

type Props = PageProps<"/service-info">;

export default function ServiceInfoPage(props: Props) {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-7xl content-start gap-6 px-4 py-8">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Service info</h1>
          <p className="text-sm text-muted-foreground">Service bulletins, technical notes, known issues and repair instructions.</p>
        </div>
        <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
          <Results searchParams={props.searchParams} />
        </Suspense>
      </main>
    </div>
  );
}

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

async function Results({ searchParams }: { searchParams: Props["searchParams"] }) {
  await requireUser();
  const params = await searchParams;
  const typeParam = first(params.type);
  const type = isServiceInfoType(typeParam) ? typeParam : undefined;
  const q = first(params.q).trim().slice(0, 100);
  const page = Math.max(1, Number.parseInt(first(params.page), 10) || 1);

  const brands = await db.brand.findMany({
    where: { status: "ACTIVE" },
    orderBy: { name: "asc" },
    select: { id: true, name: true, slug: true },
  });
  const brand = brands.find((b) => b.slug === first(params.brand));

  const where: Prisma.ServiceInfoWhereInput = {
    AND: [
      PUBLIC_SERVICE_INFO,
      type ? { type } : {},
      // Brend: bilteni tog brenda i bilteni vezani za njegove uređaje.
      brand ? { OR: [{ brandId: brand.id }, { links: { some: { productModel: { brandId: brand.id } } } }] } : {},
      q
        ? {
            OR: [
              { number: { contains: q, mode: "insensitive" } },
              { title: { contains: q, mode: "insensitive" } },
              { summary: { contains: q, mode: "insensitive" } },
            ],
          }
        : {},
    ],
  };

  const [total, items] = await Promise.all([
    db.serviceInfo.count({ where }),
    db.serviceInfo.findMany({
      where,
      orderBy: [{ issueDate: { sort: "desc", nulls: "last" } }, { publishedAt: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: SERVICE_INFO_ITEM_SELECT,
    }),
  ]);
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const href = (changes: Record<string, string | number | undefined>) => {
    const merged = { type, brand: brand?.slug, q: q || undefined, page: undefined, ...changes };
    const next = new URLSearchParams();
    for (const [key, value] of Object.entries(merged)) {
      if (value !== undefined && value !== "" && !(key === "page" && String(value) === "1")) next.set(key, String(value));
    }
    const query = next.toString();
    return query ? `/service-info?${query}` : "/service-info";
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
            <Link href={href({ brand: undefined })} className={pill(!brand)}>
              All brands
            </Link>
            {brands.map((b) => (
              <Link key={b.id} href={href({ brand: b.slug })} className={pill(brand?.id === b.id)}>
                {b.name}
              </Link>
            ))}
          </div>
          <form action="/service-info" className="flex gap-2">
            {type && <input type="hidden" name="type" value={type} />}
            {brand && <input type="hidden" name="brand" value={brand.slug} />}
            <label htmlFor="q" className="sr-only">
              Search service info
            </label>
            <Input id="q" name="q" type="search" defaultValue={q} placeholder="Number, title or text" className="sm:w-64" />
            <Button type="submit" variant="outline">
              Search
            </Button>
          </form>
        </div>
      </div>

      {items.length === 0 ? (
        <p className="rounded-xl border p-8 text-center text-muted-foreground">No service info found.</p>
      ) : (
        <ServiceInfoList items={items} showBrand />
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
