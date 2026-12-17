import { Suspense } from "react";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { savePart } from "../actions";
import { PartForm } from "@/components/admin/part-form";
import { partCategorySelectOptions } from "../../part-categories/options";
import { SavedNotice } from "@/components/admin/form-layout";
import { getT, pageMetadata } from "@/lib/i18n/server";

export const generateMetadata = () => pageMetadata("New part", "Admin");

type Props = PageProps<"/[lang]/admin/parts/new">;

export default async function NewPartPage(props: Props) {
  const t = await getT();
  return (
    <div className="grid gap-6">
      <Link href="/admin/parts" className="text-sm text-muted-foreground hover:underline">
        {t("← All parts")}
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">{t("New part")}</h1>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
        <NewPart searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function NewPart({ searchParams }: { searchParams: Props["searchParams"] }) {
  const t = await getT();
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
          {t("Saved:")}{" "}
          <Link href={`/admin/parts/${savedPart.id}`} className="font-mono font-medium underline underline-offset-4">
            {savedPart.partNumber}
          </Link>{" "}
          {savedPart.name}. {t("Enter the next part.")}
        </SavedNotice>
      )}
      {/* key: posle svakog čuvanja forma kreće ispočetka, prazna. */}
      <PartForm
        key={savedPart?.id ?? "new"}
        action={savePart}
        cancelHref="/admin/parts"
        categoryOptions={await partCategorySelectOptions()}
      />
    </>
  );
}
