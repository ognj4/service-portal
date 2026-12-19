// News cards for the news page (/news) and for "More news" below a post.
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Newspaper } from "lucide-react";
import { newsPath } from "@/lib/slides/slides";
import { cn } from "@/lib/utils";
import { getT } from "@/lib/i18n/server";

export type NewsCardItem = { id: string; title: string; text: string | null; tag: string | null; imageFileId: string | null; createdAt: Date };

export function NewsTag({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("w-fit rounded bg-primary px-2 py-0.5 text-[11px] font-semibold tracking-wide text-primary-foreground uppercase", className)}>
      {children}
    </span>
  );
}

function Cover({ fileId, sizes, priority }: { fileId: string | null; sizes: string; priority?: boolean }) {
  return fileId ? (
    <Image
      src={`/api/files/${fileId}`}
      alt=""
      fill
      sizes={sizes}
      unoptimized
      priority={priority}
      className="object-cover transition duration-500 group-hover:scale-105"
    />
  ) : (
    <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-stone-800 via-stone-900 to-orange-950">
      <Newspaper className="size-12 text-white/15" aria-hidden />
    </div>
  );
}

/** Newest item: a big card, image on the left and text on the right. */
export async function FeaturedNewsCard({ item }: { item: NewsCardItem }) {
  const t = await getT();
  return (
    <Link
      href={newsPath(item.id)}
      prefetch={false}
      className="group grid overflow-hidden rounded-2xl border bg-card shadow-sm transition hover:border-primary hover:shadow-md md:grid-cols-[3fr_2fr]"
    >
      <div className="relative aspect-video overflow-hidden bg-stone-900 md:aspect-auto md:min-h-80">
        <Cover fileId={item.imageFileId} sizes="(min-width: 768px) 60vw, 100vw" priority />
      </div>
      <div className="grid content-center gap-3 p-6 md:p-8">
        <div className="flex flex-wrap items-center gap-3">
          {item.tag && <NewsTag>{item.tag}</NewsTag>}
          <time dateTime={item.createdAt.toISOString()} className="text-sm text-muted-foreground">
            {t.date(item.createdAt)}
          </time>
        </div>
        <h2 className="text-2xl leading-snug font-semibold tracking-tight group-hover:text-primary md:text-3xl">{item.title}</h2>
        {item.text && <p className="line-clamp-4 leading-relaxed text-muted-foreground">{item.text}</p>}
        <span className="mt-2 flex items-center gap-1 font-medium text-primary">
          {t("Read more")}
          <ArrowRight className="size-4 transition group-hover:translate-x-0.5" aria-hidden />
        </span>
      </div>
    </Link>
  );
}

/** News card in the grid (also used below a post, "More news"). */
export async function NewsCard({ item }: { item: NewsCardItem }) {
  const t = await getT();
  return (
    <Link
      href={newsPath(item.id)}
      prefetch={false}
      className="group flex h-full flex-col overflow-hidden rounded-xl border bg-card shadow-sm transition hover:-translate-y-0.5 hover:border-primary hover:shadow-md"
    >
      <div className="relative aspect-video overflow-hidden bg-stone-900">
        <Cover fileId={item.imageFileId} sizes="(min-width: 1024px) 400px, (min-width: 640px) 50vw, 100vw" />
        {item.tag && <NewsTag className="absolute top-3 left-3">{item.tag}</NewsTag>}
      </div>
      <div className="grid flex-1 content-start gap-1.5 p-5">
        <time dateTime={item.createdAt.toISOString()} className="text-xs text-muted-foreground">
          {t.date(item.createdAt)}
        </time>
        <span className="text-lg leading-snug font-semibold group-hover:text-primary">{item.title}</span>
        {item.text && <span className="line-clamp-3 text-sm text-muted-foreground">{item.text}</span>}
      </div>
      <span className="flex items-center gap-1 px-5 pb-5 text-sm font-medium text-primary">
        {t("Read more")}
        <ArrowRight className="size-4 transition group-hover:translate-x-0.5" aria-hidden />
      </span>
    </Link>
  );
}
