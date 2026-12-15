import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { savePart, searchProductsForParts } from "../actions";
import { PartForm } from "@/components/admin/part-form";
import { SavedNotice } from "@/components/admin/form-layout";

export const metadata: Metadata = { title: "New part · Admin · Service Portal" };

type Props = PageProps<"/admin/parts/new">;

export default function NewPartPage(props: Props) {
  return (
    <div className="grid gap-6">
      <Link href="/admin/parts" className="text-sm text-muted-foreground hover:underline">
        ← All parts
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">New part</h1>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <NewPart searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function NewPart({ searchParams }: { searchParams: Props["searchParams"] }) {
  await requireAdmin();
  const { saved } = await searchParams;
  const savedPart =
    typeof saved === "string"
      ? await db.sparePart.findUnique({ where: { id: saved }, select: { id: true, partNumber: true, name: true } })
      : null;
  return (
    <>
      {savedPart && (
        <SavedNotice>
          Saved{" "}
          <Link href={`/admin/parts/${savedPart.id}`} className="font-mono font-medium underline underline-offset-4">
            {savedPart.partNumber}
          </Link>{" "}
          {savedPart.name}. Enter the next part.
        </SavedNotice>
      )}
      {/* key: posle svakog čuvanja forma kreće ispočetka, prazna. */}
      <PartForm
        key={savedPart?.id ?? "new"}
        action={savePart}
        cancelHref="/admin/parts"
        searchProducts={searchProductsForParts}
      />
    </>
  );
}
