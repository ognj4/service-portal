// Webshopovi: za svako tržište naziv, šablon adrese i zemlje. Linkove delova upisuješ na stranici dela.
import { Suspense } from "react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { deleteWebshop, saveWebshop } from "./actions";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { WebshopForm } from "@/components/admin/webshop-form";
import { RecordStatusBadge } from "@/components/admin/record-status-badge";
import { getT, pageMetadata } from "@/lib/i18n/server";

export const generateMetadata = () => pageMetadata("Webshops", "Admin");

export default async function WebshopsPage() {
  const t = await getT();
  return (
    <div className="grid gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("Webshops")}</h1>
        <p className="text-sm text-muted-foreground">
          {t("One webshop per market. Users see the Buy button only for webshops of their country, and only for parts that have a link on that webshop. Add links on each part's page.")}
        </p>
      </div>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
        <Webshops />
      </Suspense>
    </div>
  );
}

async function Webshops() {
  const t = await getT();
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
              {shop.countries.map((c) => c.code).join(", ")} ·{" "}
              {t("{linked} of {total} parts linked", { linked: shop._count.links, total: partCount })}
            </span>
            <form action={deleteWebshop.bind(null, shop.id)} className="ml-auto">
              <ConfirmButton
                variant="ghost"
                size="sm"
                confirmText={t("Delete {name} and its part links ({count})? To keep the links, archive it instead.", { name: shop.name, count: shop._count.links })}
              >
                {t("Delete")}
              </ConfirmButton>
            </form>
          </div>
          <p className="font-mono text-xs break-all text-muted-foreground">{shop.urlTemplate}</p>
          <details className="rounded-lg border px-4 py-3">
            <summary className="cursor-pointer text-sm font-medium">{t("Edit webshop")}</summary>
            <div className="pt-4">
              <WebshopForm
                action={saveWebshop.bind(null, shop.id)}
                initial={{ ...shop, countryIds: shop.countries.map((c) => c.id) }}
                countries={countries}
                submitLabel={t("Save")}
              />
            </div>
          </details>
        </article>
      ))}
      <section className="grid gap-3 rounded-xl border border-dashed p-5">
        <h2 className="font-medium">{t("Add webshop")}</h2>
        <WebshopForm action={saveWebshop.bind(null, null)} countries={countries} submitLabel={t("Add webshop")} />
      </section>
    </>
  );
}
