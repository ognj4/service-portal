import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { deleteHomeSlide, saveHomeSlide } from "../actions";
import { DeleteButton } from "@/components/admin/delete-button";
import { HomeSlideForm } from "@/components/admin/home-slide-form";
import { RecordStatusBadge } from "@/components/admin/record-status-badge";
import { SingleImageField } from "@/components/admin/single-image-field";
import { NewsImages } from "@/components/admin/news-images";
import { EditLayout, Panel } from "@/components/admin/form-layout";
import { getT, pageMetadata } from "@/lib/i18n/server";

export const generateMetadata = () => pageMetadata("Edit post", "Admin");

export default async function EditHomeSlidePage(props: PageProps<"/[lang]/admin/slides/[id]">) {
  const t = await getT();
  return (
    <div className="grid gap-6">
      <Link href="/admin/slides" className="text-sm text-muted-foreground hover:underline">
        {t("← All news")}
      </Link>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
        <EditSlide params={props.params} />
      </Suspense>
    </div>
  );
}

async function EditSlide({ params }: { params: PageProps<"/[lang]/admin/slides/[id]">["params"] }) {
  const t = await getT();
  await requireAdmin();
  const { id } = await params;
  const slide = await db.homeSlide.findUnique({
    where: { id },
    include: { images: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true, fileId: true } } },
  });
  if (!slide) notFound();

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{slide.title}</h1>
        <RecordStatusBadge status={slide.status} />
        {slide.status === "ACTIVE" && (
          <Link href={`/news/${slide.id}`} target="_blank" className="text-sm text-primary hover:underline">
            {t("View on the portal")}
          </Link>
        )}
      </div>
      <EditLayout
        aside={
          <>
            <SingleImageField
              owner={{ kind: "HomeSlide", id: slide.id }}
              fileId={slide.imageFileId}
              title={t("Main image")}
              description={t("Small picture in the home page card and the cover on the news page. Use a wide photo, about 16:9.")}
            />
            <NewsImages slideId={slide.id} images={slide.images} />
            <Panel title={t("Delete post")} description={t("Deletes the post and its images permanently. To hide it for a while, archive it instead.")}>
              <DeleteButton action={deleteHomeSlide.bind(null, slide.id)} confirmText={t("Delete the post “{title}”?", { title: slide.title })} />
            </Panel>
          </>
        }
      >
        <HomeSlideForm key={slide.updatedAt.toISOString()} action={saveHomeSlide.bind(null, slide.id)} initial={slide} />
      </EditLayout>
    </>
  );
}
