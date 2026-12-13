// Jedna slika (logo brenda ili slika kategorije): pregled, slanje nove i uklanjanje.
import { FramedImage } from "@/components/framed-image";
import { removeSingleImage, uploadSingleImage } from "@/app/admin/images/actions";
import { Button } from "@/components/ui/button";
import { ImageUpload } from "./image-upload";

export function SingleImageField({
  owner,
  fileId,
  title,
}: {
  owner: { kind: "Brand" | "Category"; id: string };
  fileId: string | null;
  title: string;
}) {
  return (
    <section className="grid max-w-xl gap-3 border-t pt-6">
      <h2 className="font-medium">{title}</h2>
      {fileId ? (
        <div className="flex items-end gap-4">
          <div className="w-60">
            <FramedImage fileId={fileId} alt={title} ratio="tile" sizes="240px" className="rounded-lg border" />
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
