"use client";
// Lightbox: an image over the whole screen, with arrows between images, zoom and moving.
// Mouse: wheel or +/- buttons zoom, double click zooms in/out, dragging moves a zoomed image.
// Keyboard: ← → change the image, + − 0 zoom, Esc closes. Touch: swiping changes the image,
// pinching with two fingers zooms, a double tap zooms in/out, swiping down closes.
// The window is drawn in <body> (portal), so it is always in front of the header and the rest of the page.
// LightboxButton wraps any content (e.g. FramedImage from a server component) and opens the lightbox on click.
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, ExternalLink, Minus, Plus, X } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

export type LightboxImage = { src: string; alt: string };

type View = { scale: number; x: number; y: number };

const MIN_SCALE = 1;
const MAX_SCALE = 6;
const STEP = 1.5;
const DOUBLE_TAP_SCALE = 2.5;
/** How many pixels a finger must move to count as a swipe (change image) or a pull down (close). */
const SWIPE_MIN = 50;
const CLOSE_MIN = 90;
/** Two taps closer than this (ms) are a double tap. */
const DOUBLE_TAP_MS = 300;

const IDENTITY: View = { scale: 1, x: 0, y: 0 };
const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

export function Lightbox({
  images,
  index,
  onIndexChange,
  onClose,
}: {
  images: LightboxImage[];
  index: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
}) {
  const t = useT();
  const dialogRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [view, setViewState] = useState<View>(IDENTITY);
  const viewRef = useRef<View>(IDENTITY);
  // While a finger or the mouse moves the image there is no animation (it follows the finger directly).
  const [gesture, setGesture] = useState(false);
  const many = images.length > 1;
  const image = images[index];

  const setView = useCallback((next: View) => {
    viewRef.current = next;
    setViewState(next);
  }, []);

  /** Keeps the image on the screen: a zoomed image can't be moved further than its own edges. */
  const bounded = useCallback((next: View): View => {
    const stage = stageRef.current;
    const img = imageRef.current;
    const scale = clamp(next.scale, MIN_SCALE, MAX_SCALE);
    if (!stage || !img || scale <= 1) return { scale, x: 0, y: 0 };
    const maxX = Math.max(0, (img.offsetWidth * scale - stage.clientWidth) / 2);
    const maxY = Math.max(0, (img.offsetHeight * scale - stage.clientHeight) / 2);
    return { scale, x: clamp(next.x, -maxX, maxX), y: clamp(next.y, -maxY, maxY) };
  }, []);

  /** Zoom so that the point (clientX, clientY) stays under the finger/mouse. Without a point: the middle. */
  const zoomTo = useCallback(
    (scale: number, clientX?: number, clientY?: number) => {
      const stage = stageRef.current;
      const current = viewRef.current;
      if (!stage) return;
      const r = stage.getBoundingClientRect();
      const px = (clientX ?? r.left + r.width / 2) - (r.left + r.width / 2);
      const py = (clientY ?? r.top + r.height / 2) - (r.top + r.height / 2);
      const s = clamp(scale, MIN_SCALE, MAX_SCALE);
      const f = s / current.scale;
      setView(bounded({ scale: s, x: px - (px - current.x) * f, y: py - (py - current.y) * f }));
    },
    [bounded, setView],
  );

  const go = useCallback(
    (step: number) => {
      if (!many) return;
      // A new image starts unzoomed.
      setView(IDENTITY);
      onIndexChange((index + step + images.length) % images.length);
    },
    [many, index, images.length, onIndexChange, setView],
  );

  // Open: focus on X, the page under it doesn't scroll; close: focus goes back where it was.
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, []);

  // Keyboard.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      switch (event.key) {
        case "Escape":
          event.preventDefault();
          onClose();
          return;
        case "ArrowLeft":
          event.preventDefault();
          go(-1);
          return;
        case "ArrowRight":
          event.preventDefault();
          go(1);
          return;
        case "+":
        case "=":
          event.preventDefault();
          zoomTo(viewRef.current.scale * STEP);
          return;
        case "-":
          event.preventDefault();
          zoomTo(viewRef.current.scale / STEP);
          return;
        case "0":
          event.preventDefault();
          setView(IDENTITY);
          return;
        case "Tab": {
          // Focus stays inside the lightbox.
          const dialog = dialogRef.current;
          if (!dialog) return;
          const focusable = Array.from(dialog.querySelectorAll<HTMLElement>("a[href], button:not([disabled])"));
          const first = focusable[0];
          const last = focusable[focusable.length - 1];
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last?.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first?.focus();
          }
        }
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [go, onClose, setView, zoomTo]);

  // Mouse and touch: one pointer moves (or swipes), two pointers zoom (pinch). Wheel zooms.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const pointers = new Map<number, { x: number; y: number }>();
    let pan: { x: number; y: number; view: View; moved: boolean; onImage: boolean } | null = null;
    let pinch: { dist: number; mid: { x: number; y: number }; view: View } | null = null;
    let lastTap = { time: 0, x: 0, y: 0 };

    const center = () => {
      const r = stage.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    };
    const twoPointers = () => {
      const [a, b] = Array.from(pointers.values());
      return { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
    };

    const onDown = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if ((e.target as Element).closest("button, a")) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      stage.setPointerCapture(e.pointerId);
      if (pointers.size === 1) {
        pan = {
          x: e.clientX,
          y: e.clientY,
          view: viewRef.current,
          moved: false,
          onImage: e.target === imageRef.current,
        };
      } else if (pointers.size === 2) {
        pan = null;
        const { dist, mid } = twoPointers();
        pinch = { dist, mid, view: viewRef.current };
        setGesture(true);
      }
    };

    const onMove = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && pointers.size >= 2) {
        // The point of the image that was under the middle of the fingers stays under it.
        const { dist, mid } = twoPointers();
        const c = center();
        const start = pinch.view;
        const scale = clamp((start.scale * dist) / pinch.dist, MIN_SCALE * 0.8, MAX_SCALE);
        const ux = (pinch.mid.x - c.x - start.x) / start.scale;
        const uy = (pinch.mid.y - c.y - start.y) / start.scale;
        setView({ scale, x: mid.x - c.x - ux * scale, y: mid.y - c.y - uy * scale });
        return;
      }
      if (!pan) return;
      const dx = e.clientX - pan.x;
      const dy = e.clientY - pan.y;
      if (!pan.moved && Math.hypot(dx, dy) < 6) return;
      if (!pan.moved) setGesture(true);
      pan.moved = true;
      if (pan.view.scale > 1) {
        setView(bounded({ ...pan.view, x: pan.view.x + dx, y: pan.view.y + dy }));
      } else if (e.pointerType !== "mouse") {
        // Unzoomed on a phone: the image follows the finger (sideways = next image, down = close).
        setView({ scale: 1, x: Math.abs(dx) > Math.abs(dy) ? dx : 0, y: Math.abs(dy) >= Math.abs(dx) ? Math.max(0, dy) : 0 });
      }
    };

    const onUp = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.delete(e.pointerId);
      if (pinch) {
        if (pointers.size < 2) {
          pinch = null;
          setGesture(false);
          setView(bounded(viewRef.current));
          // The finger that stays on the screen continues moving the image.
          const rest = Array.from(pointers.values())[0];
          pan = rest ? { x: rest.x, y: rest.y, view: viewRef.current, moved: true, onImage: true } : null;
        }
        return;
      }
      const current = pan;
      pan = null;
      setGesture(false);
      if (!current) return;
      const dx = e.clientX - current.x;
      const dy = e.clientY - current.y;

      if (current.moved) {
        if (current.view.scale <= 1 && e.pointerType !== "mouse") {
          setView(IDENTITY);
          if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) >= SWIPE_MIN) go(dx < 0 ? 1 : -1);
          else if (dy >= CLOSE_MIN && Math.abs(dy) > Math.abs(dx)) onClose();
        }
        return;
      }

      // A tap or click without moving: a double tap/click zooms, one tap next to the image closes.
      const now = e.timeStamp;
      const double = now - lastTap.time < DOUBLE_TAP_MS && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30;
      lastTap = double ? { time: 0, x: 0, y: 0 } : { time: now, x: e.clientX, y: e.clientY };
      if (double) {
        if (viewRef.current.scale > 1) setView(IDENTITY);
        else zoomTo(DOUBLE_TAP_SCALE, e.clientX, e.clientY);
      } else if (!current.onImage && viewRef.current.scale <= 1) {
        // Wait a moment: the second tap of a double tap must not close the lightbox.
        const tapTime = now;
        window.setTimeout(() => {
          if (lastTap.time === tapTime) onClose();
        }, DOUBLE_TAP_MS);
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomTo(viewRef.current.scale * (e.deltaY < 0 ? 1.2 : 1 / 1.2), e.clientX, e.clientY);
    };

    stage.addEventListener("pointerdown", onDown);
    stage.addEventListener("pointermove", onMove);
    stage.addEventListener("pointerup", onUp);
    stage.addEventListener("pointercancel", onUp);
    stage.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      stage.removeEventListener("pointerdown", onDown);
      stage.removeEventListener("pointermove", onMove);
      stage.removeEventListener("pointerup", onUp);
      stage.removeEventListener("pointercancel", onUp);
      stage.removeEventListener("wheel", onWheel);
    };
  }, [bounded, go, onClose, setView, zoomTo]);

  if (!image) return null;
  const zoomed = view.scale > 1.01;
  const toolButton =
    "flex size-10 items-center justify-center rounded-full text-white/85 transition outline-none hover:bg-white/15 hover:text-white focus-visible:ring-2 focus-visible:ring-white/60 disabled:opacity-40 disabled:hover:bg-transparent";

  return createPortal(
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={image.alt || t("Image")}
      className="fixed inset-0 z-[60] flex flex-col bg-black/95 text-white animate-in fade-in-0 duration-150"
    >
      <div className="relative z-10 flex items-center gap-1 px-2 py-2 sm:px-4">
        <span className="min-w-0 flex-1 truncate px-2 text-sm text-white/75 tabular-nums">
          {many && `${index + 1} / ${images.length}`}
          {image.alt && <span className="ml-3 hidden text-white/60 sm:inline">{image.alt}</span>}
        </span>
        <button type="button" className={toolButton} aria-label={t("Zoom out")} disabled={!zoomed} onClick={() => zoomTo(view.scale / STEP)}>
          <Minus className="size-5" aria-hidden />
        </button>
        <span className="hidden w-12 text-center text-xs text-white/60 tabular-nums sm:inline">{Math.round(view.scale * 100)}%</span>
        <button
          type="button"
          className={toolButton}
          aria-label={t("Zoom in")}
          disabled={view.scale >= MAX_SCALE}
          onClick={() => zoomTo(view.scale * STEP)}
        >
          <Plus className="size-5" aria-hidden />
        </button>
        <a href={image.src} target="_blank" rel="noreferrer" className={toolButton} aria-label={t("Open original")} title={t("Open original")}>
          <ExternalLink className="size-5" aria-hidden />
        </a>
        <button ref={closeRef} type="button" className={toolButton} aria-label={t("Close")} title={t("Close")} onClick={onClose}>
          <X className="size-6" aria-hidden />
        </button>
      </div>

      <div
        ref={stageRef}
        className={cn("relative flex min-h-0 flex-1 touch-none items-center justify-center overflow-hidden select-none", zoomed ? "cursor-grab active:cursor-grabbing" : "cursor-zoom-in")}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- the image goes through /api/files (access check), and the lightbox needs the real size */}
        <img
          ref={imageRef}
          key={image.src}
          src={image.src}
          alt={image.alt}
          draggable={false}
          className={cn("max-h-full max-w-full object-contain p-2 sm:p-6", !gesture && "transition-transform duration-200 ease-out")}
          style={{ transform: `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.scale})` }}
        />
        {many && (
          <>
            <NavButton side="left" onClick={() => go(-1)} label={t("Previous image")} />
            <NavButton side="right" onClick={() => go(1)} label={t("Next image")} />
          </>
        )}
      </div>

      {many && (
        <div className="relative z-10 flex justify-center gap-1.5 py-3" aria-hidden>
          {images.map((img, i) => (
            <span key={`${img.src}-${i}`} className={cn("size-1.5 rounded-full transition", i === index ? "bg-white" : "bg-white/30")} />
          ))}
        </div>
      )}
    </div>,
    document.body,
  );
}

function NavButton({ side, onClick, label }: { side: "left" | "right"; onClick: () => void; label: string }) {
  const Icon = side === "left" ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={cn(
        "absolute top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-white ring-1 ring-white/20 transition outline-none",
        "hover:bg-primary hover:ring-primary focus-visible:ring-2 focus-visible:ring-white/60",
        side === "left" ? "left-2 sm:left-4" : "right-2 sm:right-4",
      )}
    >
      <Icon className="size-6" aria-hidden />
    </button>
  );
}

/**
 * A button around any content (usually an image) that opens the lightbox with `images`, starting at `index`.
 * The content can come from a server component.
 */
export function LightboxButton({
  images,
  index = 0,
  className,
  children,
}: {
  images: LightboxImage[];
  index?: number;
  className?: string;
  children: ReactNode;
}) {
  const t = useT();
  const [open, setOpen] = useState<number | null>(null);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(index)}
        aria-label={t("Open full size")}
        title={t("Open full size")}
        className={cn("block w-full cursor-zoom-in text-left outline-none focus-visible:ring-2 focus-visible:ring-primary/50", className)}
      >
        {children}
      </button>
      {open !== null && <Lightbox images={images} index={open} onIndexChange={setOpen} onClose={() => setOpen(null)} />}
    </>
  );
}
