// Service info and bulletins: search and filters by type and brand. Published only. Staff only (confidential): regular users and visitors can't open it.
import { Suspense } from "react";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { ServiceInfoList, SERVICE_INFO_ITEM_SELECT } from "@/components/catalog/service-info-list";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requireServiceInfoAccess } from "@/lib/auth/dal";
import { contentDb as db } from "@/lib/db";
import { cn } from "@/lib/utils";
import { serviceInfoVisibleTo, SERVICE_INFO_TYPE_LABELS, SERVICE_INFO_TYPES, isServiceInfoType } from "@/lib/service-info/service-info";
import type { Prisma } from "@/generated/prisma/client";
import { getT, pageMetadata } from "@/lib/i18n/server";
import { textContains, cleanSearchText } from "@/lib/search-text";
import { Search } from "lucide-react";

export const generateMetadata = () => pageMetadata("Service info");

const PAGE_SIZE = 50;

type Props = PageProps<"/[lang]/service-info">;

export default async function ServiceInfoPage(props: Props) {
  const t = await getT();
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-7xl content-start gap-6 px-4 py-8">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t("Service info")}</h1>
          <p className="text-sm text-muted-foreground">{t("Service bulletins, technical notes, known issues and repair instructions.")}</p>
        </div>
        <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
          <Results searchParams={props.searchParams} />
        </Suspense>
      </main>
    </div>
  );
}

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

async function Results({ searchParams }: { searchParams: Props["searchParams"] }) {
  const [user, t] = await Promise.all([requireServiceInfoAccess(), getT()]);
  const params = await searchParams;
  const typeParam = first(params.type);
  const type = isServiceInfoType(typeParam) ? typeParam : undefined;
  const q = cleanSearchText(params.q);
  const page = Math.max(1, Number.parseInt(first(params.page), 10) || 1);

  const brands = await db.brand.findMany({
    where: { status: "ACTIVE" },
    orderBy: { name: "asc" },
    select: { id: true, name: true, slug: true },
  });
  const brand = brands.find((b) => b.slug === first(params.brand));

  const where: Prisma.ServiceInfoWhereInput = {
    AND: [
      serviceInfoVisibleTo(user.role),
      type ? { type } : {},
      // Brand: bulletins of that brand and bulletins linked to its devices.
      brand ? { OR: [{ brandId: brand.id }, { links: { some: { productModel: { brandId: brand.id } } } }] } : {},
      q
        ? {
            OR: [
              { number: textContains(q) },
              { OR: [{ title: textContains(q) }, { titleEn: textContains(q) }, { titleSl: textContains(q) }] },
              { summary: textContains(q) },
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
            <Link href={href({ brand: undefined })} className={pill(!brand)}>
              {t("All brands")}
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
              {t("Search service info")}
            </label>
            <Input id="q" name="q" type="search" defaultValue={q} placeholder={t("Number, title or text")} className="sm:w-64" />
            <Button type="submit" variant="outline">
              <Search aria-hidden />
              {t("Search")}
            </Button>
          </form>
        </div>
      </div>

      {items.length === 0 ? (
        <p className="rounded-xl border p-8 text-center text-muted-foreground">{t("No service info found.")}</p>
      ) : (
        <ServiceInfoList items={items} showBrand />
      )}

      {pageCount > 1 && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">
            {t("Page {page} of {count}", { page, count: pageCount })} · {t.n(total, "{n} items")}
          </span>
          <div className="flex gap-2">
            {page > 1 && (
              <Button variant="outline" size="sm" asChild>
                <Link href={href({ page: page - 1 })}>{t("Previous")}</Link>
              </Button>
            )}
            {page < pageCount && (
              <Button variant="outline" size="sm" asChild>
                <Link href={href({ page: page + 1 })}>{t("Next")}</Link>
              </Button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
