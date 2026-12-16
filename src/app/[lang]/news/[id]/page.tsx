// Post na blogu novosti: naslovna slika, oznaka, datum, naslov, kratak tekst, pun tekst,
// galerija dodatnih slika, dugme ka linku koji je admin zadao i još nekoliko najnovijih novosti.
import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, ExternalLink } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { NewsCard, NewsTag } from "@/components/news/news-cards";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/dal";
import { newsItem } from "@/lib/slides/home-slides";
import { getT, pageMetadata } from "@/lib/i18n/server";

export const generateMetadata = () => pageMetadata("News");

type Props = PageProps<"/[lang]/news/[id]">;

export default async function NewsDetailPage(props: Props) {
  const t = await getT();
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-4xl content-start gap-6 px-4 py-8">
        <Link href="/news" className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground hover:underline">
          <ArrowLeft className="size-4" aria-hidden />
          {t("All news")}
        </Link>
        <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
          <Details params={props.params} />
        </Suspense>
      </main>
    </div>
  );
}

async function Details({ params }: { params: Props["params"] }) {
  const [, t] = await Promise.all([requireUser(), getT()]);
  const { id } = await params;
  const item = await newsItem(id);
  if (!item) notFound();
  const paragraphs = item.body ? item.body.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean) : [];

  return (
    <>
      <article className="grid gap-8">
        <header className="grid gap-3">
          <div className="flex flex-wrap items-center gap-3">
            {item.tag && <NewsTag>{item.tag}</NewsTag>}
            <time dateTime={item.createdAt.toISOString()} className="text-sm text-muted-foreground">
              {t.date(item.createdAt)}
            </time>
          </div>
          <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">{item.title}</h1>
          {item.text && <p className="text-lg leading-relaxed text-muted-foreground">{item.text}</p>}
        </header>

        {item.imageFileId && (
          <div className="relative aspect-video overflow-hidden rounded-2xl border bg-stone-900 shadow-sm">
            <Image src={`/api/files/${item.imageFileId}`} alt="" fill sizes="(min-width: 896px) 896px, 100vw" unoptimized priority className="object-cover" />
          </div>
        )}

        {paragraphs.length > 0 && (
          <div className="grid max-w-prose gap-4 text-[1.05rem] leading-relaxed">
            {paragraphs.map((paragraph, i) => (
              <p key={i} className="whitespace-pre-line">
                {paragraph}
              </p>
            ))}
          </div>
        )}

        {item.images.length > 0 && (
          <section aria-label={t("Gallery")} className="grid gap-3">
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {item.images.map((image, i) => (
                <li key={image.id}>
                  <a
                    href={`/api/files/${image.fileId}`}
                    target="_blank"
                    rel="noreferrer"
                    title={t("Open full size")}
                    className="group relative block aspect-[4/3] overflow-hidden rounded-xl border bg-stone-900"
                  >
                    <Image
                      src={`/api/files/${image.fileId}`}
                      alt={t("Image {number}", { number: i + 1 })}
                      fill
                      sizes="(min-width: 896px) 300px, 50vw"
                      unoptimized
                      className="object-cover transition duration-500 group-hover:scale-105"
                    />
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        {item.linkUrl && (
          <div>
            <Button asChild size="lg">
              {item.external ? (
                <a href={item.linkUrl} target="_blank" rel="noreferrer">
                  {t("Open link")}
                  <ExternalLink aria-hidden />
                </a>
              ) : (
                <Link href={item.linkUrl} prefetch={false}>
                  {t("Open link")}
                  <ArrowRight aria-hidden />
                </Link>
              )}
            </Button>
          </div>
        )}
      </article>

      {item.more.length > 0 && (
        <section aria-labelledby="more-news" className="mt-6 grid gap-4 border-t pt-8">
          <div className="flex items-center justify-between gap-4">
            <h2 id="more-news" className="text-xl font-semibold">
              {t("More news")}
            </h2>
            <Link href="/news" className="text-sm font-medium text-primary hover:underline">
              {t("All news")}
            </Link>
          </div>
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {item.more.map((other) => (
              <li key={other.id}>
                <NewsCard item={other} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
