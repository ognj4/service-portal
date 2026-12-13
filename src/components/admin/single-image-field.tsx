// Jedna slika (logo brenda ili slika kategorije): pregled, slanje nove i uklanjanje.
import Image from "next/image";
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
          <Image
            src={`/api/files/${fileId}`}
            alt={title}
            width={160}
            height={160}
            unoptimized
            className="size-40 rounded-lg border bg-muted/30 object-contain p-2"
          />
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
