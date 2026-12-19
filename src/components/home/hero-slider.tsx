"use client";
// News card on the home page (right of the search). News items rotate in the same card:
// tag (NEW, Service, Sale...), title, short text, a small thumbnail and a "Learn more" button
// that opens the post on the news page. The intro background is fixed (HeroBackground) and doesn't change.
//
// Next item: when the progress bar under the card fills up (CSS animation). The bar pauses while
// the mouse is over the card or focus is in it, and with "reduce motion" (prefers-reduced-motion) it doesn't move on its own.
import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import type { HeroSlide } from "@/lib/slides/home-slides";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

const INTERVAL_MS = 7000;

export function HeroSlider({ slides, allHref }: { slides: HeroSlide[]; allHref: string }) {
  const t = useT();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const count = slides.length;
  if (count === 0) return null;

  const go = (next: number) => setIndex((next + count) % count);
  const pad = (n: number) => String(n).padStart(2, "0");

  return (
    <section
      aria-roledescription="carousel"
      aria-label={t("News")}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false);
      }}
      className="relative z-30 w-full overflow-hidden rounded-2xl border border-white/10 bg-stone-950/55 shadow-2xl shadow-black/30 backdrop-blur-md"
    >
      <div className="grid">
        {slides.map((slide, i) => (
          <SlideCard key={slide.id} slide={slide} active={i === index} label={t("{number} of {count}", { number: i + 1, count })} />
        ))}
      </div>

      <div className="flex items-center gap-3 border-t border-white/10 px-6 py-3">
        {count > 1 ? (
          <>
            <span className="font-mono text-xs tracking-wider text-stone-400 tabular-nums" aria-hidden>
              <span className="text-white">{pad(index + 1)}</span> / {pad(count)}
            </span>
            <div className="flex flex-1 items-center gap-1.5">
              {slides.map((slide, i) => (
                <button
                  key={slide.id}
                  type="button"
                  aria-label={t("Show slide {number}", { number: i + 1 })}
                  aria-current={i === index}
                  onClick={() => go(i)}
                  className={cn(
                    "relative h-1 overflow-hidden rounded-full transition-all",
                    i === index ? "w-10 bg-white/20" : "w-4 bg-white/25 hover:bg-white/50",
                  )}
                >
                  {i === index && (
                    <span
                      key={index}
                      onAnimationEnd={() => go(index + 1)}
                      style={{ animationDuration: `${INTERVAL_MS}ms`, animationPlayState: paused ? "paused" : "running" }}
                      className="absolute inset-0 origin-left animate-[hero-progress_linear_forwards] rounded-full bg-primary motion-reduce:animate-none motion-reduce:scale-x-100"
                    />
                  )}
                </button>
              ))}
            </div>
            <ArrowButton side="left" onClick={() => go(index - 1)} />
            <ArrowButton side="right" onClick={() => go(index + 1)} />
          </>
        ) : (
          <span className="flex-1" />
        )}
        <Link
          href={allHref}
          prefetch={false}
          className="ml-1 shrink-0 text-xs font-medium text-stone-300 underline-offset-4 transition hover:text-white hover:underline"
        >
          {t("All news")}
        </Link>
      </div>
    </section>
  );
}

function SlideCard({ slide, active, label }: { slide: HeroSlide; active: boolean; label: string }) {
  const t = useT();
  return (
    <div
      role="group"
      aria-roledescription="slide"
      aria-label={label}
      aria-hidden={!active}
      inert={!active}
      className={cn(
        "col-start-1 row-start-1 flex items-start gap-4 p-6 transition-all duration-500 sm:gap-5 sm:p-7",
        active ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-2 opacity-0",
      )}
    >
      <div className="grid min-w-0 flex-1 content-start gap-3">
        {slide.tag && (
          <span className="w-fit rounded bg-primary px-2 py-0.5 text-[11px] font-semibold tracking-wide text-primary-foreground uppercase">
            {slide.tag}
          </span>
        )}
        <Link href={slide.href} prefetch={false} className="text-xl leading-snug font-semibold text-white hover:underline sm:text-2xl">
          {slide.title}
        </Link>
        {slide.text && <p className="line-clamp-3 text-sm leading-relaxed text-stone-300">{slide.text}</p>}
        <Button asChild size="sm" className="mt-1 w-fit">
          <Link href={slide.href} prefetch={false}>
            {t("Learn more")}
            <ArrowRight aria-hidden />
          </Link>
        </Button>
      </div>
      {slide.imageFileId && (
        <Link
          href={slide.href}
          prefetch={false}
          tabIndex={-1}
          aria-hidden
          className="group relative hidden size-24 shrink-0 overflow-hidden rounded-xl border border-white/15 bg-stone-900 shadow-lg shadow-black/30 sm:block lg:size-28"
        >
          <Image
            src={`/api/files/${slide.imageFileId}`}
            alt=""
            fill
            sizes="112px"
            unoptimized
            className="object-cover transition duration-500 group-hover:scale-105"
          />
        </Link>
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
      aria-label={side === "left" ? t("Previous slide") : t("Next slide")}
      className="flex size-8 shrink-0 items-center justify-center rounded-full border border-white/15 text-stone-200 transition hover:border-primary hover:bg-primary hover:text-white focus-visible:ring-2 focus-visible:ring-white/50 focus-visible:outline-none"
    >
      <Icon className="size-4" aria-hidden />
    </button>
  );
}
