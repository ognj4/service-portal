// Jedna slika (logo brenda, slika kategorije, cover uređaja, slika dela ili slajda): pregled, slanje nove i uklanjanje.
import { FramedImage } from "@/components/framed-image";
import { removeSingleImage, uploadSingleImage } from "@/app/admin/images/actions";
import { Button } from "@/components/ui/button";
import { ImageUpload } from "./image-upload";

export function SingleImageField({
  owner,
  fileId,
  title,
  description,
  ratio = "tile",
}: {
  owner: { kind: "Brand" | "Category" | "ProductModel" | "SparePart" | "HomeSlide"; id: string };
  fileId: string | null;
  title: string;
  description?: string;
  ratio?: "tile" | "product";
}) {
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
              Remove
            </Button>
          </form>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">No image yet.</p>
      )}
      <ImageUpload
        action={uploadSingleImage.bind(null, owner)}
        label={fileId ? "Replace image" : "Upload image"}
      />
    </section>
  );
}
