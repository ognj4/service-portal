// Pločica za brend ili kategoriju: slika (ako postoji) i naziv, cela pločica je link.
import { FramedImage } from "@/components/framed-image";
import Link from "next/link";

export function Tile({
  href,
  title,
  description,
  imageFileId,
}: {
  href: string;
  title: string;
  description?: string | null;
  imageFileId?: string | null;
}) {
  return (
    <Link
      href={href}
      className="group flex flex-col overflow-hidden rounded-xl border bg-card transition hover:border-primary hover:shadow-sm"
    >
      {imageFileId ? (
        <FramedImage fileId={imageFileId} alt="" ratio="tile" sizes="300px" />
      ) : (
        <div className="flex aspect-[3/2] items-center justify-center bg-muted/30">
          <span className="text-3xl font-semibold text-muted-foreground/60" aria-hidden>
            {title.slice(0, 1).toUpperCase()}
          </span>
        </div>
      )}
      <div className="grid gap-1 border-t p-3">
        <span className="font-medium group-hover:text-primary">{title}</span>
        {description && <span className="line-clamp-2 text-sm text-muted-foreground">{description}</span>}
      </div>
    </Link>
  );
}
