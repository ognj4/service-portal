// One image (brand logo, category image, device cover, part image, slide or home page background): preview, upload a new one and remove.
import { FramedImage } from "@/components/framed-image";
import { removeSingleImage, uploadSingleImage } from "@/app/[lang]/admin/images/actions";
import { Button } from "@/components/ui/button";
import { ImageUpload } from "./image-upload";
import { getT } from "@/lib/i18n/server";
import { Trash2 } from "lucide-react";

export async function SingleImageField({
  owner,
  fileId,
  title,
  description,
  ratio = "tile",
}: {
  owner: { kind: "Brand" | "Category" | "ProductModel" | "SparePart" | "HomeSlide" | "HomeHero"; id: string };
  fileId: string | null;
  title: string;
  description?: string;
  ratio?: "tile" | "product";
}) {
  const t = await getT();
  return (
    <section className="grid gap-3 rounded-xl border p-4 sm:p-5">
      <div>
        <h2 className="font-semibold">{title}</h2>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {fileId ? (
        <div className="flex flex-wrap items-end gap-4">
          <div className="w-full max-w-60">
            <FramedImage fileId={fileId} alt={title} ratio={ratio} sizes="240px" className="rounded-lg border" />
          </div>
          <form action={removeSingleImage.bind(null, owner)}>
            <Button type="submit" variant="outline" size="sm">
              <Trash2 aria-hidden />
              {t("Remove")}
            </Button>
          </form>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{t("No image yet.")}</p>
      )}
      <ImageUpload
        action={uploadSingleImage.bind(null, owner)}
        label={fileId ? t("Replace image") : t("Upload image")}
      />
    </section>
  );
}
