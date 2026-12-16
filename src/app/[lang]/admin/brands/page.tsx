import { Suspense } from "react";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { Button } from "@/components/ui/button";
import { RecordStatusBadge } from "@/components/admin/record-status-badge";
import { MoveButtons } from "@/components/admin/move-buttons";
import { moveBrand } from "./actions";
import { getT, pageMetadata } from "@/lib/i18n/server";

export const generateMetadata = () => pageMetadata("Brands", "Admin");

export default async function BrandsPage() {
  const t = await getT();
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">{t("Brands")}</h1>
        <Button asChild>
          <Link href="/admin/brands/new">{t("New brand")}</Link>
        </Button>
      </div>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
        <BrandList />
      </Suspense>
    </div>
  );
}

async function BrandList() {
  const t = await getT();
  await requireAdmin();
  const brands = await db.brand.findMany({
    orderBy: [{ status: "asc" }, { sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true, slug: true, status: true, sortOrder: true },
  });

  if (brands.length === 0) {
    return (
      <p className="rounded-xl border p-8 text-center text-muted-foreground">
        {t("No brands yet. Add the first one with \"New brand\".")}
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-xl border">
      <table className="w-full text-sm">
        <thead className="bg-muted/50 text-left text-muted-foreground">
          <tr>
            <th className="px-4 py-3 font-medium">{t("Name")}</th>
            <th className="px-4 py-3 font-medium">{t("Address")}</th>
            <th className="px-4 py-3 font-medium">{t("Order")}</th>
            <th className="px-4 py-3 font-medium">{t("Status")}</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {brands.map((brand, index) => (
            <tr key={brand.id} className={brand.status === "ARCHIVED" ? "text-muted-foreground" : undefined}>
              <td className="px-4 py-3">
                <Link href={`/admin/brands/${brand.id}`} className="font-medium hover:underline">
                  {brand.name}
                </Link>
              </td>
              <td className="px-4 py-3 font-mono text-xs">{brand.slug}</td>
              <td className="px-4 py-2">
                <MoveButtons
                  label={brand.name}
                  up={index > 0 && brands[index - 1].status === brand.status ? moveBrand.bind(null, brand.id, "up") : undefined}
                  down={
                    index < brands.length - 1 && brands[index + 1].status === brand.status
                      ? moveBrand.bind(null, brand.id, "down")
                      : undefined
                  }
                />
              </td>
              <td className="px-4 py-3">
                <RecordStatusBadge status={brand.status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
