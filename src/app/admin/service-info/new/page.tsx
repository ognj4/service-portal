// Nova servisna informacija ili bilten.
import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { createServiceInfo } from "../actions";
import { ServiceInfoForm } from "@/components/admin/service-info-form";

export const metadata: Metadata = { title: "New service info · Admin · Service Portal" };

export default function NewServiceInfoPage() {
  return (
    <div className="grid gap-6">
      <Link href="/admin/service-info" className="text-sm text-muted-foreground hover:underline">
        ← All service info
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">New service info</h1>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <NewServiceInfo />
      </Suspense>
    </div>
  );
}

async function NewServiceInfo() {
  await requireAdmin();
  const brands = await db.brand.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } });
  return (
    <>
      <p className="text-sm text-muted-foreground">
        It is saved as a draft. After saving, link it to devices and publish it.
      </p>
      <ServiceInfoForm action={createServiceInfo} brands={brands} cancelHref="/admin/service-info" submitLabel="Save draft" />
    </>
  );
}
