"use client";
// Galerija slika revizije: velika slika i sličice ispod. Klik na sličicu menja veliku sliku,
// klik na veliku otvara original u novom tabu.
import { useState } from "react";
import { FramedImage } from "@/components/framed-image";
import { useT } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

type GalleryImage = { id: string; fileId: string; alt: string | null };

export function ImageGallery({ images, name }: { images: GalleryImage[]; name: string }) {
  const t = useT();
  const [selectedId, setSelectedId] = useState(images[0]?.id);
  const selected = images.find((i) => i.id === selectedId) ?? images[0];

  if (!selected) {
    return (
      <div className="flex aspect-[4/3] items-center justify-center rounded-xl border bg-muted/30 text-sm text-muted-foreground">
        {t("No images")}
      </div>
    );
  }

  return (
    <div className="grid gap-3">
      <a
        href={`/api/files/${selected.fileId}`}
        target="_blank"
        rel="noreferrer"
        className="overflow-hidden rounded-xl border"
        title={t("Open full size")}
      >
        <FramedImage fileId={selected.fileId} alt={selected.alt ?? name} sizes="(min-width: 768px) 480px, 100vw" />
      </a>
      {images.length > 1 && (
        <ul className="flex flex-wrap gap-2">
          {images.map((image, index) => (
            <li key={image.id}>
              <button
                type="button"
                onClick={() => setSelectedId(image.id)}
                aria-label={t("Show image {number}", { number: index + 1 })}
                aria-pressed={image.id === selected.id}
                className={cn(
                  "block size-16 overflow-hidden rounded-md border",
                  image.id === selected.id ? "border-primary ring-2 ring-primary/30" : "hover:border-primary",
                )}
              >
                <FramedImage fileId={image.fileId} alt="" ratio="square" sizes="64px" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
