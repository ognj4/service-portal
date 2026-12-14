import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { Button } from "@/components/ui/button";
import { RecordStatusBadge } from "@/components/admin/record-status-badge";
import { MoveButtons } from "@/components/admin/move-buttons";
import { moveBrand } from "./actions";

export const metadata: Metadata = { title: "Brands · Admin · Service Portal" };

export default function BrandsPage() {
  return (
    <div className="grid gap-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Brands</h1>
        <Button asChild>
          <Link href="/admin/brands/new">New brand</Link>
        </Button>
      </div>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <BrandList />
      </Suspense>
    </div>
  );
}

async function BrandList() {
  await requireAdmin();
  const brands = await db.brand.findMany({
    orderBy: [{ status: "asc" }, { sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true, slug: true, status: true, sortOrder: true },
  });

  if (brands.length === 0) {
    return (
      <p className="rounded-xl border p-8 text-center text-muted-foreground">
        No brands yet. Add the first one with &quot;New brand&quot;.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-xl border">
      <table className="w-full text-sm">
        <thead className="bg-muted/50 text-left text-muted-foreground">
          <tr>
            <th className="px-4 py-3 font-medium">Name</th>
            <th className="px-4 py-3 font-medium">Address</th>
            <th className="px-4 py-3 font-medium">Order</th>
            <th className="px-4 py-3 font-medium">Status</th>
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
