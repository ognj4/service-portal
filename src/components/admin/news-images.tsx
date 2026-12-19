// News gallery in the admin: thumbnails with move and delete, and a form for new images.
// On the news page (/news/[id]) the images are shown below the text, in this order.
import { FramedImage } from "@/components/framed-image";
import { deleteNewsImage, moveNewsImage, uploadNewsImages } from "@/app/[lang]/admin/images/actions";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "./confirm-button";
import { ImageUpload } from "./image-upload";
import { getT } from "@/lib/i18n/server";

export async function NewsImages({ slideId, images }: { slideId: string; images: { id: string; fileId: string }[] }) {
  const t = await getT();
  return (
    <section className="grid gap-3 rounded-xl border p-4 sm:p-5">
      <div>
        <h2 className="font-semibold">{t("Gallery")}</h2>
        <p className="text-sm text-muted-foreground">{t("More images, shown below the text on the news page.")}</p>
      </div>
      {images.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("No images yet.")}</p>
      ) : (
        <ul className="grid grid-cols-2 gap-3">
          {images.map((image, index) => (
            <li key={image.id} className="grid gap-1">
              <FramedImage fileId={image.fileId} alt="" ratio="tile" sizes="160px" className="rounded-md border" />
              <div className="flex items-center">
                <form action={moveNewsImage.bind(null, image.id, "earlier")}>
                  <Button type="submit" size="sm" variant="ghost" disabled={index === 0} aria-label={t("Move earlier")}>
                    ←
                  </Button>
                </form>
                <form action={moveNewsImage.bind(null, image.id, "later")}>
                  <Button type="submit" size="sm" variant="ghost" disabled={index === images.length - 1} aria-label={t("Move later")}>
                    →
                  </Button>
                </form>
                <form action={deleteNewsImage.bind(null, image.id)} className="ml-auto">
                  <ConfirmButton size="sm" variant="ghost" className="text-destructive hover:text-destructive" confirmText={t("Delete this image? This cannot be undone.")}>
                    {t("Delete")}
                  </ConfirmButton>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}
      <ImageUpload action={uploadNewsImages.bind(null, slideId)} multiple label={t("Add images")} />
    </section>
  );
}
