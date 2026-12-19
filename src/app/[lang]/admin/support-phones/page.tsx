// Support phones: the numbers behind the phone button in the header, one per country and an international one.
import { Suspense } from "react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { SupportPhonesForm } from "@/components/admin/support-phones-form";
import { countryName } from "@/lib/i18n/config";
import { getLocale, getT, pageMetadata } from "@/lib/i18n/server";
import { saveSupportPhones } from "./actions";

export const generateMetadata = () => pageMetadata("Support phones", "Admin");

export default async function SupportPhonesPage() {
  const t = await getT();
  return (
    <div className="grid gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("Support phones")}</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">
          {t("Numbers behind the phone button in the header. Visitors first see the number for the country they picked, then their account's country, the country they are in, or the site language. Countries without a number aren't listed; everyone else gets the international number.")}
        </p>
      </div>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
        <Phones />
      </Suspense>
    </div>
  );
}

async function Phones() {
  await requireAdmin();
  const [countries, settings, locale] = await Promise.all([
    db.country.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, code: true, name: true, supportPhone: true } }),
    db.homeSettings.findUnique({ where: { id: "home" }, select: { supportPhone: true } }),
    getLocale(),
  ]);
  return (
    <SupportPhonesForm
      action={saveSupportPhones}
      countries={countries.map((c) => ({ id: c.id, code: c.code.toUpperCase(), name: countryName(c.code, c.name, locale), phone: c.supportPhone ?? "" }))}
      international={settings?.supportPhone ?? ""}
    />
  );
}
