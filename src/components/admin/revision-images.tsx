// Slike jedne revizije: mreža sličica sa dugmićima i forma za nove slike.
import Image from "next/image";
import { arrangeImage, deleteImage, setImageAlt, uploadRevisionImages } from "@/app/admin/images/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmButton } from "./confirm-button";
import { ImageUpload } from "./image-upload";

type RevisionImage = { id: string; fileId: string; alt: string | null; isPrimary: boolean };

export function RevisionImages({
  productId,
  revisionId,
  images,
}: {
  productId: string;
  revisionId: string;
  images: RevisionImage[];
}) {
  return (
    <section className="grid gap-4 border-t pt-6">
      <div>
        <h2 className="text-lg font-semibold">Images</h2>
        <p className="text-sm text-muted-foreground">
          The main image is shown in lists and opens the product page. Use the arrows to change the order.
        </p>
      </div>
      {images.length === 0 ? (
        <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">No images yet.</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {images.map((image, index) => (
            <li key={image.id} className="grid gap-2 rounded-xl border p-3">
              <div className="relative">
                <Image
                  src={`/api/files/${image.fileId}`}
                  alt={image.alt ?? ""}
                  width={400}
                  height={300}
                  unoptimized
                  className="aspect-[4/3] w-full rounded-md bg-muted/30 object-contain"
                />
                {image.isPrimary && (
                  <span className="absolute top-2 left-2 rounded-full bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground">
                    Main
                  </span>
                )}
              </div>
              <form action={setImageAlt.bind(null, image.id)} className="flex gap-2">
                <label htmlFor={`alt-${image.id}`} className="sr-only">
                  Description
                </label>
                <Input
                  id={`alt-${image.id}`}
                  name="alt"
                  defaultValue={image.alt ?? ""}
                  placeholder="Short description"
                  maxLength={200}
                  className="h-8"
                />
                <Button type="submit" size="sm" variant="outline">
                  Save
                </Button>
              </form>
              <div className="flex flex-wrap gap-1">
                {!image.isPrimary && (
                  <form action={arrangeImage.bind(null, image.id, "primary")}>
                    <Button type="submit" size="sm" variant="outline">
                      Make main
                    </Button>
                  </form>
                )}
                <form action={arrangeImage.bind(null, image.id, "earlier")}>
                  <Button type="submit" size="sm" variant="ghost" disabled={index === 0} aria-label="Move earlier">
                    ←
                  </Button>
                </form>
                <form action={arrangeImage.bind(null, image.id, "later")}>
                  <Button
                    type="submit"
                    size="sm"
                    variant="ghost"
                    disabled={index === images.length - 1}
                    aria-label="Move later"
                  >
                    →
                  </Button>
                </form>
                <form action={deleteImage.bind(null, image.id)} className="ml-auto">
                  <ConfirmButton
                    size="sm"
                    variant="ghost"
                    className="text-destructive hover:text-destructive"
                    confirmText="Delete this image? This cannot be undone."
                  >
                    Delete
                  </ConfirmButton>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}
      <ImageUpload
        action={uploadRevisionImages.bind(null, productId, revisionId)}
        multiple
        label="Add images"
      />
    </section>
  );
}
