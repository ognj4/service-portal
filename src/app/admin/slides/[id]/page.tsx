import type { Metadata } from "next";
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
import { EditLayout, Panel } from "@/components/admin/form-layout";

export const metadata: Metadata = { title: "Edit slide · Admin · Service Portal" };

export default function EditHomeSlidePage(props: PageProps<"/admin/slides/[id]">) {
  return (
    <div className="grid gap-6">
      <Link href="/admin/slides" className="text-sm text-muted-foreground hover:underline">
        ← All slides
      </Link>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <EditSlide params={props.params} />
      </Suspense>
    </div>
  );
}

async function EditSlide({ params }: { params: PageProps<"/admin/slides/[id]">["params"] }) {
  await requireAdmin();
  const { id } = await params;
  const slide = await db.homeSlide.findUnique({ where: { id } });
  if (!slide) notFound();

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{slide.title}</h1>
        <RecordStatusBadge status={slide.status} />
      </div>
      <EditLayout
        aside={
          <>
            <SingleImageField
              owner={{ kind: "HomeSlide", id: slide.id }}
              fileId={slide.imageFileId}
              title="Image"
              description="Use a wide photo, about 16:9."
            />
            <Panel title="Delete slide" description="Deletes the slide permanently. To hide it for a while, archive it instead.">
              <DeleteButton action={deleteHomeSlide.bind(null, slide.id)} confirmText={`Delete the slide “${slide.title}”?`} />
            </Panel>
          </>
        }
      >
        <HomeSlideForm key={slide.updatedAt.toISOString()} action={saveHomeSlide.bind(null, slide.id)} initial={slide} />
      </EditLayout>
    </>
  );
}
