import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { RegisterForm } from "@/components/auth/register-form";

export const metadata: Metadata = { title: "Register · Service Portal" };

export default function RegisterPage() {
  return (
    <Card className="w-full max-w-lg">
      <CardHeader>
        <CardTitle>Create an account</CardTitle>
        <CardDescription>
          An administrator reviews every new account. You can sign in after approval.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {/* Spisak zemalja se čita iz baze pri svakom zahtevu, pa ide unutar Suspense. */}
        <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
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
    select: { id: true, name: true },
  });
  return <RegisterForm countries={countries} />;
}
