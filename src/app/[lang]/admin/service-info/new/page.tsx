// Nova servisna informacija ili bilten.
import { Suspense } from "react";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { createServiceInfo } from "../actions";
import { ServiceInfoForm } from "@/components/admin/service-info-form";
import { getT, pageMetadata } from "@/lib/i18n/server";

export const generateMetadata = () => pageMetadata("New service info", "Admin");

export default async function NewServiceInfoPage() {
  const t = await getT();
  return (
    <div className="grid gap-6">
      <Link href="/admin/service-info" className="text-sm text-muted-foreground hover:underline">
        {t("← All service info")}
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">{t("New service info")}</h1>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
        <NewServiceInfo />
      </Suspense>
    </div>
  );
}

async function NewServiceInfo() {
  const t = await getT();
  await requireAdmin();
  const brands = await db.brand.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } });
  return (
    <>
      <p className="text-sm text-muted-foreground">
        {t("It is saved as a draft. After saving, link it to devices and publish it.")}
      </p>
      <ServiceInfoForm action={createServiceInfo} brands={brands} cancelHref="/admin/service-info" submitLabel={t("Save draft")} />
    </>
  );
}
