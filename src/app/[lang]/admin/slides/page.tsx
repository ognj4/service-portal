// Slajdovi u slideru na početnoj strani. Kad nema nijednog aktivnog, slider prikazuje
// poslednje objavljene servisne informacije.
import { Suspense } from "react";
import Link from "next/link";
import { ImageOff } from "lucide-react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { Button } from "@/components/ui/button";
import { FramedImage } from "@/components/framed-image";
import { RecordStatusBadge } from "@/components/admin/record-status-badge";
import { HOME_SLIDE_LIMIT } from "@/lib/slides/slides";
import { getT, pageMetadata } from "@/lib/i18n/server";

export const generateMetadata = () => pageMetadata("Home slides", "Admin");

export default async function HomeSlidesPage() {
  const t = await getT();
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="grid gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">{t("Home slides")}</h1>
          <p className="text-sm text-muted-foreground">
            {t("The slider next to the search on the home page shows up to {count} active slides. Without any active slide it shows the latest published service info.", { count: HOME_SLIDE_LIMIT })}
          </p>
        </div>
        <Button asChild>
          <Link href="/admin/slides/new">{t("New slide")}</Link>
        </Button>
      </div>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
        <SlideList />
      </Suspense>
    </div>
  );
}

async function SlideList() {
  const t = await getT();
  await requireAdmin();
  const slides = await db.homeSlide.findMany({
    orderBy: [{ status: "asc" }, { sortOrder: "asc" }, { createdAt: "desc" }],
    select: { id: true, title: true, tag: true, linkUrl: true, status: true, sortOrder: true, imageFileId: true },
  });

  if (slides.length === 0) {
    return (
      <p className="rounded-xl border p-8 text-center text-muted-foreground">
        {t("No slides yet. The home page shows the latest service info until you add one.")}
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-xl border">
      <table className="w-full text-sm">
        <thead className="bg-muted/50 text-left text-muted-foreground">
          <tr>
            <th className="px-4 py-3 font-medium">{t("Image")}</th>
            <th className="px-4 py-3 font-medium">{t("Title")}</th>
            <th className="px-4 py-3 font-medium">{t("Link")}</th>
            <th className="px-4 py-3 font-medium">{t("Order")}</th>
            <th className="px-4 py-3 font-medium">{t("Status")}</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {slides.map((slide) => (
            <tr key={slide.id} className={slide.status === "ARCHIVED" ? "text-muted-foreground" : undefined}>
              <td className="px-4 py-2">
                {slide.imageFileId ? (
                  <FramedImage fileId={slide.imageFileId} alt="" ratio="tile" sizes="72px" className="w-18 rounded-md border" />
                ) : (
                  <span className="flex aspect-[3/2] w-18 items-center justify-center rounded-md border bg-muted text-muted-foreground">
                    <ImageOff className="size-4" aria-label={t("No image")} />
                  </span>
                )}
              </td>
              <td className="px-4 py-3">
                <Link href={`/admin/slides/${slide.id}`} className="font-medium hover:underline">
                  {slide.title}
                </Link>
                {slide.tag && <span className="ml-2 rounded bg-primary/15 px-1.5 py-0.5 text-xs font-medium text-primary">{slide.tag}</span>}
              </td>
              <td className="max-w-64 truncate px-4 py-3 font-mono text-xs">{slide.linkUrl ?? "—"}</td>
              <td className="px-4 py-3">{slide.sortOrder}</td>
              <td className="px-4 py-3">
                <RecordStatusBadge status={slide.status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
