// Blog novosti i obaveštenja: sve aktivne novosti, najnovije prve. Najnovija je istaknuta velikom
// karticom, ostale su u mreži ispod. Filter po oznaci (?tag=NEW). Klik vodi na post (/news/[id]).
import { Suspense } from "react";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { FeaturedNewsCard, NewsCard } from "@/components/news/news-cards";
import { requireUser } from "@/lib/auth/dal";
import { allNews } from "@/lib/slides/home-slides";
import { cn } from "@/lib/utils";
import { getT, pageMetadata } from "@/lib/i18n/server";

export const generateMetadata = () => pageMetadata("News");

type Props = PageProps<"/[lang]/news">;

export default async function NewsPage(props: Props) {
  const t = await getT();
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <section className="surface-dark bg-gradient-to-br from-stone-900 via-stone-900 to-orange-950">
        <div className="mx-auto grid w-full max-w-7xl gap-2 px-4 py-10">
          <h1 className="text-3xl font-semibold tracking-tight text-white">{t("News and announcements")}</h1>
          <p className="text-stone-400">{t("New devices, service notices, offers and everything else worth knowing.")}</p>
        </div>
      </section>
      <main className="mx-auto grid w-full max-w-7xl content-start gap-8 px-4 py-8">
        <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
          <NewsList searchParams={props.searchParams} />
        </Suspense>
      </main>
    </div>
  );
}

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

async function NewsList({ searchParams }: { searchParams: Props["searchParams"] }) {
  const [, t, params] = await Promise.all([requireUser(), getT(), searchParams]);
  const tagParam = first(params.tag).trim().slice(0, 30);
  const { news: all, tags } = await allNews();
  const tag = tags.includes(tagParam) ? tagParam : "";
  const news = tag ? all.filter((item) => item.tag === tag) : all;

  if (all.length === 0) {
    return (
      <p className="rounded-xl border p-8 text-center text-muted-foreground">
        {t("No news right now.")}{" "}
        <Link href="/service-info" className="font-medium text-primary hover:underline">
          {t("See service info")}
        </Link>
      </p>
    );
  }

  const [featured, ...rest] = news;
  return (
    <>
      {tags.length > 1 && (
        <nav aria-label={t("Filter by tag")} className="flex flex-wrap gap-2">
          <TagLink href="/news" active={!tag}>
            {t("All")}
          </TagLink>
          {tags.map((item) => (
            <TagLink key={item} href={`/news?tag=${encodeURIComponent(item)}`} active={item === tag}>
              {item}
            </TagLink>
          ))}
        </nav>
      )}

      {featured && <FeaturedNewsCard item={featured} />}

      {rest.length > 0 && (
        <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {rest.map((item) => (
            <li key={item.id}>
              <NewsCard item={item} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function TagLink({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      prefetch={false}
      aria-current={active ? "page" : undefined}
      className={cn(
        "rounded-full border px-3.5 py-1.5 text-sm font-medium transition",
        active ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary hover:text-primary",
      )}
    >
      {children}
    </Link>
  );
}
