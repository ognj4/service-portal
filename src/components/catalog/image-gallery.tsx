"use client";
// Image gallery: a big image and thumbnails below. A click on a thumbnail changes the big image,
// a click on the big one opens it over the whole screen (lightbox, with zoom). With several images you can also switch with the arrows
// on the image, the keyboard arrows (while focus is in the gallery) and swiping on phones.
import { useRef, useState, type KeyboardEvent, type TouchEvent } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { FramedImage } from "@/components/framed-image";
import { Lightbox } from "@/components/lightbox";
import { useT } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

type GalleryImage = { id: string; fileId: string; alt: string | null };

/** How many pixels a finger must move sideways to count as a swipe. */
const SWIPE_MIN = 40;

export function ImageGallery({ images, name }: { images: GalleryImage[]; name: string }) {
  const t = useT();
  const [selectedId, setSelectedId] = useState(images[0]?.id);
  const [lightbox, setLightbox] = useState(false);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const index = Math.max(0, images.findIndex((i) => i.id === selectedId));
  const selected = images[index];
  const many = images.length > 1;

  if (!selected) {
    return (
      <div className="flex aspect-[4/3] items-center justify-center rounded-xl border bg-muted/30 text-sm text-muted-foreground">
        {t("No images")}
      </div>
    );
  }

  function go(step: number) {
    setSelectedId(images[(index + step + images.length) % images.length].id);
  }

  function onKeyDown(e: KeyboardEvent) {
    // The lightbox has its own keys (its events also come here through the React tree).
    if (!many || lightbox) return;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      go(-1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      go(1);
    }
  }

  function onTouchStart(e: TouchEvent) {
    const touch = e.touches[0];
    touchStart.current = { x: touch.clientX, y: touch.clientY };
    swiped.current = false;
  }

  function onTouchEnd(e: TouchEvent) {
    const start = touchStart.current;
    touchStart.current = null;
    if (!many || !start) return;
    const touch = e.changedTouches[0];
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) < SWIPE_MIN || Math.abs(dx) < Math.abs(dy)) return;
    swiped.current = true;
    go(dx < 0 ? 1 : -1);
  }

  return (
    <div className="grid gap-3" onKeyDown={onKeyDown}>
      <div className="group relative" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        <button
          type="button"
          className="block w-full cursor-zoom-in overflow-hidden rounded-xl border outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
          aria-label={t("Open full size")}
          title={t("Open full size")}
          onClick={() => {
            // After a swipe we don't open the lightbox.
            if (swiped.current) {
              swiped.current = false;
              return;
            }
            setLightbox(true);
          }}
        >
          <FramedImage fileId={selected.fileId} alt={selected.alt ?? name} sizes="(min-width: 768px) 480px, 100vw" />
        </button>
        {many && (
          <>
            <ArrowButton side="left" onClick={() => go(-1)} />
            <ArrowButton side="right" onClick={() => go(1)} />
            <span className="pointer-events-none absolute right-3 bottom-3 rounded-full bg-background/90 px-2 py-0.5 text-xs text-muted-foreground tabular-nums shadow-sm">
              {index + 1} / {images.length}
            </span>
          </>
        )}
      </div>
      {many && (
        <ul className="flex flex-wrap gap-2">
          {images.map((image, i) => (
            <li key={image.id}>
              <button
                type="button"
                onClick={() => setSelectedId(image.id)}
                aria-label={t("Show image {number}", { number: i + 1 })}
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
      {lightbox && (
        <Lightbox
          images={images.map((image) => ({ src: `/api/files/${image.fileId}`, alt: image.alt ?? name }))}
          index={index}
          onIndexChange={(i) => setSelectedId(images[i].id)}
          onClose={() => setLightbox(false)}
        />
      )}
    </div>
  );
}

function ArrowButton({ side, onClick }: { side: "left" | "right"; onClick: () => void }) {
  const t = useT();
  const Icon = side === "left" ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={side === "left" ? t("Previous image") : t("Next image")}
      className={cn(
        "absolute top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-full border bg-background/90 text-foreground shadow-sm transition",
        "hover:border-primary hover:bg-primary hover:text-white focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:outline-none",
        "md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100",
        side === "left" ? "left-3" : "right-3",
      )}
    >
      <Icon className="size-5" aria-hidden />
    </button>
  );
}
