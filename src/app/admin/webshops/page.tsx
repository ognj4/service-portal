// Webshopovi: za svako tržište naziv, šablon adrese i zemlje. Linkove delova upisuješ na stranici dela.
import type { Metadata } from "next";
import { Suspense } from "react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { deleteWebshop, saveWebshop } from "./actions";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { WebshopForm } from "@/components/admin/webshop-form";
import { RecordStatusBadge } from "@/components/admin/record-status-badge";

export const metadata: Metadata = { title: "Webshops · Admin · Service Portal" };

export default function WebshopsPage() {
  return (
    <div className="grid gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Webshops</h1>
        <p className="text-sm text-muted-foreground">
          One webshop per market. Users see the Buy button only for webshops of their country, and only for parts that
          have a link on that webshop. Add links on each part&apos;s page.
        </p>
      </div>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <Webshops />
      </Suspense>
    </div>
  );
}

async function Webshops() {
  await requireAdmin();
  const [shops, countries, partCount] = await Promise.all([
    db.webshop.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: { countries: { select: { id: true, code: true }, orderBy: { code: "asc" } }, _count: { select: { links: true } } },
    }),
    db.country.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, code: true, name: true } }),
    db.sparePart.count({ where: { status: { not: "ARCHIVED" } } }),
  ]);
  return (
    <>
      {shops.map((shop) => (
        <article key={shop.id} className="grid gap-3 rounded-xl border p-5">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-lg font-semibold">{shop.name}</h2>
            <RecordStatusBadge status={shop.status} />
            <span className="text-sm text-muted-foreground">
              {shop.countries.map((c) => c.code).join(", ")} · {shop._count.links} of {partCount} parts linked
            </span>
            <form action={deleteWebshop.bind(null, shop.id)} className="ml-auto">
              <ConfirmButton
                variant="ghost"
                size="sm"
                confirmText={`Delete ${shop.name} and its ${shop._count.links} part links? To keep the links, archive it instead.`}
              >
                Delete
              </ConfirmButton>
            </form>
          </div>
          <p className="font-mono text-xs break-all text-muted-foreground">{shop.urlTemplate}</p>
          <details className="rounded-lg border px-4 py-3">
            <summary className="cursor-pointer text-sm font-medium">Edit webshop</summary>
            <div className="pt-4">
              <WebshopForm
                action={saveWebshop.bind(null, shop.id)}
                initial={{ ...shop, countryIds: shop.countries.map((c) => c.id) }}
                countries={countries}
                submitLabel="Save"
              />
            </div>
          </details>
        </article>
      ))}
      <section className="grid gap-3 rounded-xl border border-dashed p-5">
        <h2 className="font-medium">Add webshop</h2>
        <WebshopForm action={saveWebshop.bind(null, null)} countries={countries} submitLabel="Add webshop" />
      </section>
    </>
  );
}
