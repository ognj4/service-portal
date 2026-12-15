import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/dal";
import { savePart, searchProductsForParts } from "../actions";
import { PartForm } from "@/components/admin/part-form";

export const metadata: Metadata = { title: "New part · Admin · Service Portal" };

export default function NewPartPage() {
  return (
    <div className="grid gap-6">
      <Link href="/admin/parts" className="text-sm text-muted-foreground hover:underline">
        ← All parts
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">New part</h1>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <NewPart />
      </Suspense>
    </div>
  );
}

async function NewPart() {
  await requireAdmin();
  return <PartForm action={savePart} cancelHref="/admin/parts" searchProducts={searchProductsForParts} />;
}
