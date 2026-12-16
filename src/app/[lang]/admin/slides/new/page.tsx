import { Suspense } from "react";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/dal";
import { saveHomeSlide } from "../actions";
import { HomeSlideForm } from "@/components/admin/home-slide-form";
import { getT, pageMetadata } from "@/lib/i18n/server";

export const generateMetadata = () => pageMetadata("New post", "Admin");

export default async function NewHomeSlidePage() {
  const t = await getT();
  return (
    <div className="grid gap-6">
      <Link href="/admin/slides" className="text-sm text-muted-foreground hover:underline">
        {t("← All news")}
      </Link>
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t("New post")}</h1>
        <p className="text-sm text-muted-foreground">{t("After saving you can add the main image and the gallery.")}</p>
      </div>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
        <NewSlideForm />
      </Suspense>
    </div>
  );
}

async function NewSlideForm() {
  const t = await getT();
  await requireAdmin();
  return <HomeSlideForm action={saveHomeSlide.bind(null, null)} submitLabel={t("Save and add images")} />;
}
