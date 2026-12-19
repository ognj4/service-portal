// Device images: a grid of thumbnails with buttons and a form for new images.
import { FramedImage } from "@/components/framed-image";
import { LightboxButton } from "@/components/lightbox";
import { arrangeImage, deleteImage, setImageAlt, uploadProductImages } from "@/app/[lang]/admin/images/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmButton } from "./confirm-button";
import { ImageUpload } from "./image-upload";
import { getT } from "@/lib/i18n/server";
import { Save, Star } from "lucide-react";

type ProductImage = { id: string; fileId: string; alt: string | null; isPrimary: boolean };

export async function ProductImages({ productId, images }: { productId: string; images: ProductImage[] }) {
  const t = await getT();
  return (
    <section className="grid gap-4">
      <div>
        <h2 className="text-lg font-semibold">{t("Images")}</h2>
        <p className="text-sm text-muted-foreground">
          {t("Gallery on the product page. The main image is used in lists when there is no cover image. Use the arrows to change the order.")}
        </p>
      </div>
      {images.length === 0 ? (
        <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">{t("No images yet.")}</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {images.map((image, index) => (
            <li key={image.id} className="grid gap-2 rounded-xl border p-3">
              <div className="relative">
                <LightboxButton
                  images={images.map((img) => ({ src: `/api/files/${img.fileId}`, alt: img.alt ?? "" }))}
                  index={index}
                  className="rounded-md"
                >
                  <FramedImage fileId={image.fileId} alt={image.alt ?? ""} className="rounded-md border" />
                </LightboxButton>
                {image.isPrimary && (
                  <span className="pointer-events-none absolute top-2 left-2 rounded-full bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground">
                    {t("Main")}
                  </span>
                )}
              </div>
              <form action={setImageAlt.bind(null, image.id)} className="flex gap-2">
                <label htmlFor={`alt-${image.id}`} className="sr-only">
                  {t("Description")}
                </label>
                <Input
                  id={`alt-${image.id}`}
                  name="alt"
                  defaultValue={image.alt ?? ""}
                  placeholder={t("Short description")}
                  maxLength={200}
                  className="h-8"
                />
                <Button type="submit" size="sm" variant="outline">
                  <Save aria-hidden />
                  {t("Save")}
                </Button>
              </form>
              <div className="flex flex-wrap gap-1">
                {!image.isPrimary && (
                  <form action={arrangeImage.bind(null, image.id, "primary")}>
                    <Button type="submit" size="sm" variant="outline">
                      <Star aria-hidden />
                      {t("Make main")}
                    </Button>
                  </form>
                )}
                <form action={arrangeImage.bind(null, image.id, "earlier")}>
                  <Button type="submit" size="sm" variant="ghost" disabled={index === 0} aria-label={t("Move earlier")}>
                    ←
                  </Button>
                </form>
                <form action={arrangeImage.bind(null, image.id, "later")}>
                  <Button
                    type="submit"
                    size="sm"
                    variant="ghost"
                    disabled={index === images.length - 1}
                    aria-label={t("Move later")}
                  >
                    →
                  </Button>
                </form>
                <form action={deleteImage.bind(null, image.id)} className="ml-auto">
                  <ConfirmButton
                    size="sm"
                    variant="ghost"
                    className="text-destructive hover:text-destructive"
                    confirmText={t("Delete this image? This cannot be undone.")}
                  >
                    {t("Delete")}
                  </ConfirmButton>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}
      <ImageUpload
        action={uploadProductImages.bind(null, productId)}
        multiple
        label={t("Add images")}
      />
    </section>
  );
}
