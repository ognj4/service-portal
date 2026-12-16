import { Suspense } from "react";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/dal";
import { saveBrand } from "../actions";
import { CatalogForm } from "@/components/admin/catalog-form";
import { getT, pageMetadata } from "@/lib/i18n/server";

export const generateMetadata = () => pageMetadata("New brand", "Admin");

export default async function NewBrandPage() {
  const t = await getT();
  return (
    <div className="grid gap-6">
      <Link href="/admin/brands" className="text-sm text-muted-foreground hover:underline">
        {t("← All brands")}
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">{t("New brand")}</h1>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
        <NewBrandForm />
      </Suspense>
    </div>
  );
}

async function NewBrandForm() {
  await requireAdmin();
  return <CatalogForm action={saveBrand} cancelHref="/admin/brands" slugPrefix="/brands/" />;
}
