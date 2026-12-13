"use client";
// Galerija slika revizije: velika slika i sličice ispod. Klik na sličicu menja veliku sliku,
// klik na veliku otvara original u novom tabu.
import { useState } from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";

type GalleryImage = { id: string; fileId: string; alt: string | null };

export function ImageGallery({ images, name }: { images: GalleryImage[]; name: string }) {
  const [selectedId, setSelectedId] = useState(images[0]?.id);
  const selected = images.find((i) => i.id === selectedId) ?? images[0];

  if (!selected) {
    return (
      <div className="flex aspect-[4/3] items-center justify-center rounded-xl border bg-muted/30 text-sm text-muted-foreground">
        No images
      </div>
    );
  }

  return (
    <div className="grid gap-3">
      <a
        href={`/api/files/${selected.fileId}`}
        target="_blank"
        rel="noreferrer"
        className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-xl border bg-muted/30 p-3"
        title="Open full size"
      >
        <Image
          src={`/api/files/${selected.fileId}`}
          alt={selected.alt ?? name}
          width={800}
          height={600}
          unoptimized
          className="max-h-full w-auto object-contain"
        />
      </a>
      {images.length > 1 && (
        <ul className="flex flex-wrap gap-2">
          {images.map((image, index) => (
            <li key={image.id}>
              <button
                type="button"
                onClick={() => setSelectedId(image.id)}
                aria-label={`Show image ${index + 1}`}
                aria-pressed={image.id === selected.id}
                className={cn(
                  "flex size-16 items-center justify-center overflow-hidden rounded-md border bg-muted/30 p-1",
                  image.id === selected.id ? "border-primary ring-2 ring-primary/30" : "hover:border-primary",
                )}
              >
                <Image
                  src={`/api/files/${image.fileId}`}
                  alt=""
                  width={64}
                  height={64}
                  unoptimized
                  className="max-h-full w-auto object-contain"
                />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
