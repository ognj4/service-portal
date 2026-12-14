// Pločica za brend ili kategoriju: slika (ako postoji) i naziv, cela pločica je link.
import { FramedImage } from "@/components/framed-image";
import Link from "next/link";
import { tileGradient } from "@/lib/tile-color";
import { cn } from "@/lib/utils";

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
      className="group flex flex-col overflow-hidden rounded-xl border bg-card shadow-sm transition hover:-translate-y-0.5 hover:border-primary hover:shadow-md"
    >
      {imageFileId ? (
        <FramedImage fileId={imageFileId} alt="" ratio="tile" sizes="300px" />
      ) : (
        <div className={cn("flex aspect-[3/2] items-center justify-center bg-gradient-to-br", tileGradient(title))}>
          <span className="text-4xl font-bold text-white drop-shadow-sm" aria-hidden>
            {title.slice(0, 1).toUpperCase()}
          </span>
        </div>
      )}
      <div className="grid gap-1 p-3">
        <span className="font-medium group-hover:text-primary">{title}</span>
        {description && <span className="line-clamp-2 text-sm text-muted-foreground">{description}</span>}
      </div>
    </Link>
  );
}
