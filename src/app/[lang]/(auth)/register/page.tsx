import { Suspense } from "react";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { RegisterForm } from "@/components/auth/register-form";
import { getT } from "@/lib/i18n/server";
import { countryName } from "@/lib/i18n/config";
import { pageMetadata } from "@/lib/i18n/server";

export const generateMetadata = () => pageMetadata("Register");

export default async function RegisterPage() {
  const t = await getT();
  return (
    <Card className="w-full max-w-lg">
      <CardHeader>
        <CardTitle>{t("Create an account")}</CardTitle>
        <CardDescription>
          {t("An administrator reviews every new account. You can sign in after approval.")}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {/* Spisak zemalja se čita iz baze pri svakom zahtevu, pa ide unutar Suspense. */}
        <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
          <RegisterFormWithCountries />
        </Suspense>
      </CardContent>
    </Card>
  );
}

async function RegisterFormWithCountries() {
  await connection(); // čitaj bazu pri zahtevu, ne pri build-u
  const countries = await db.country.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, code: true, name: true },
  });
  const t = await getT();
  return <RegisterForm countries={countries.map((c) => ({ id: c.id, name: countryName(c.code, c.name, t.locale) }))} />;
}
