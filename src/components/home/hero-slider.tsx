"use client";
// Slider na desnoj strani uvodnog dela početne: slika preko celog slajda, oznaka, naslov i kratak tekst.
// Sam prelazi na sledeći slajd na svakih nekoliko sekundi (stane dok je miš iznad ili je fokus unutra).
// Bez slike slajd dobija tamnu podlogu u tonu portala.
import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Info } from "lucide-react";
import type { HeroSlide } from "@/lib/slides/home-slides";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/client";

const INTERVAL_MS = 6000;

export function HeroSlider({ slides }: { slides: HeroSlide[] }) {
  const t = useT();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const count = slides.length;

  useEffect(() => {
    if (count < 2 || paused) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % count), INTERVAL_MS);
    return () => clearInterval(timer);
  }, [count, paused]);

  if (count === 0) return null;
  const go = (next: number) => setIndex((next + count) % count);

  return (
    <section
      aria-roledescription="carousel"
      aria-label={t("News")}
      className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-stone-700 bg-stone-800 shadow-lg"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      {slides.map((slide, i) => (
        <div
          key={slide.id}
          role="group"
          aria-roledescription="slide"
          aria-label={t("{number} of {count}", { number: i + 1, count })}
          aria-hidden={i !== index}
          className={cn(
            "absolute inset-0 transition-opacity duration-700",
            i === index ? "opacity-100" : "pointer-events-none opacity-0",
          )}
        >
          <SlideBody slide={slide} active={i === index} />
        </div>
      ))}

      {count > 1 && (
        <>
          <ArrowButton side="left" onClick={() => go(index - 1)} />
          <ArrowButton side="right" onClick={() => go(index + 1)} />
          <div className="absolute right-5 bottom-5 z-10 flex gap-1.5">
            {slides.map((slide, i) => (
              <button
                key={slide.id}
                type="button"
                aria-label={t("Show slide {number}", { number: i + 1 })}
                aria-current={i === index}
                onClick={() => go(i)}
                className={cn(
                  "h-1.5 rounded-full transition-all",
                  i === index ? "w-5 bg-white" : "w-1.5 bg-white/40 hover:bg-white/70",
                )}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function SlideBody({ slide, active }: { slide: HeroSlide; active: boolean }) {
  const content = (
    <>
      {slide.imageFileId ? (
        <Image
          src={`/api/files/${slide.imageFileId}`}
          alt=""
          fill
          sizes="(min-width: 1024px) 600px, 100vw"
          unoptimized
          className="object-cover"
        />
      ) : (
        <div className="absolute inset-0 flex items-start justify-end bg-gradient-to-br from-stone-700 via-stone-800 to-orange-950 p-6">
          <Info className="size-16 text-white/10" aria-hidden />
        </div>
      )}
      <div className="absolute inset-x-0 bottom-0 grid gap-1 bg-gradient-to-t from-black/85 via-black/50 to-transparent px-6 pt-16 pr-24 pb-5">
        {slide.tag && (
          <span className="w-fit rounded bg-primary px-2 py-0.5 text-[11px] font-semibold tracking-wide text-primary-foreground uppercase">
            {slide.tag}
          </span>
        )}
        <span className="text-lg font-semibold text-white">{slide.title}</span>
        {slide.text && <span className="line-clamp-2 text-sm text-stone-300">{slide.text}</span>}
      </div>
    </>
  );
  if (!slide.href) return content;
  const className =
    "absolute inset-0 focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-white";
  return slide.external ? (
    <a href={slide.href} target="_blank" rel="noreferrer" tabIndex={active ? 0 : -1} className={className}>
      {content}
    </a>
  ) : (
    <Link href={slide.href} prefetch={false} tabIndex={active ? 0 : -1} className={className}>
      {content}
    </Link>
  );
}

function ArrowButton({ side, onClick }: { side: "left" | "right"; onClick: () => void }) {
  const t = useT();
  const Icon = side === "left" ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={side === "left" ? t("Previous slide") : t("Next slide")}
      className={cn(
        "absolute top-1/2 z-10 flex size-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white transition hover:bg-primary",
        side === "left" ? "left-3" : "right-3",
      )}
    >
      <Icon className="size-5" aria-hidden />
    </button>
  );
}
