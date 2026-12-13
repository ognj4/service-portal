// Jedna slika (logo brenda, slika kategorije, cover uređaja ili slika dela): pregled, slanje nove i uklanjanje.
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
  owner: { kind: "Brand" | "Category" | "ProductModel" | "SparePart"; id: string };
  fileId: string | null;
  title: string;
  description?: string;
  ratio?: "tile" | "product";
}) {
  return (
    <section className="grid max-w-xl gap-3 border-t pt-6">
      <div>
        <h2 className="font-medium">{title}</h2>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {fileId ? (
        <div className="flex items-end gap-4">
          <div className="w-60">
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
