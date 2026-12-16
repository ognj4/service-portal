// Početna strana (samo za prijavljene), odozgo nadole:
//   1. uvodni deo: pretraga celog portala i "Popular" levo, kartica sa novostima desno;
//      pozadina je stalna slika (admin je menja), klik na novost vodi na njen post na blogu /news
//   2. brzi linkovi (Service info, Favorites, Notifications, Feedback)
//   3. pločice brendova
//   4. tamni blok rezervnih delova sa brendovima i linkom ka listi svih delova (/parts)
//   5. tanka traka "Recently viewed" preko cele širine, kao poslednja sekcija
import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, Bell, Info, MessageSquare, Package, Star, Wrench, type LucideIcon } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { SearchForm } from "@/components/catalog/search-form";
import { Tile } from "@/components/catalog/tile";
import { FramedImage } from "@/components/framed-image";
import { HeroSlider } from "@/components/home/hero-slider";
import { HeroBackground } from "@/components/home/hero-background";
import { Button } from "@/components/ui/button";
import { clearRecentlyViewed } from "@/app/[lang]/favorites/actions";
import { requireUser } from "@/lib/auth/dal";
import { publicBrands } from "@/lib/catalog/queries";
import { recentProducts } from "@/lib/catalog/personal";
import { productPath } from "@/lib/catalog/links";
import { popularLinks } from "@/lib/catalog/popular-queries";
import { homeHeroImage, homeSlides } from "@/lib/slides/home-slides";
import { db } from "@/lib/db";
import { unreadNotificationCount } from "@/lib/notifications/notifications";
import { getT } from "@/lib/i18n/server";

export default async function Home() {
  const t = await getT();
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader search={false} />
      {/* Stalna slika (HeroBackground) je pozadina cele sekcije (absolute, z-0). Tekst, pretraga i kartica
          su iznad (z-30), a brze veze ispod sekcije (z-20) iznad slike, ali ispod predloga pretrage. */}
      <section className="surface-dark relative bg-gradient-to-br from-stone-900 via-stone-900 to-orange-950">
        <Suspense>
          <Background />
        </Suspense>
        <div className="mx-auto grid w-full max-w-7xl items-center gap-10 px-4 pt-14 pb-24 lg:min-h-[26rem] lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <div className="relative z-30 grid gap-2">
            <h1 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">{t("Everything for service, in one place")}</h1>
            <p className="mb-4 text-stone-400">{t("Search devices, documents, service info and spare parts")}</p>
            <SearchForm />
            <Suspense>
              <Popular />
            </Suspense>
          </div>
          <Suspense fallback={<div className="relative z-30 h-64 w-full rounded-2xl border border-white/10 bg-stone-950/40" />}>
            <Slides />
          </Suspense>
        </div>
      </section>
      <main className="mx-auto grid w-full max-w-7xl content-start gap-10 px-4 pb-12">
        <Suspense fallback={<div className="-mt-10 h-[74px]" />}>
          <QuickLinks />
        </Suspense>
        <section className="grid gap-4">
          <h2 className="text-lg font-semibold">{t("Brands")}</h2>
          <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
            <Brands />
          </Suspense>
        </section>
        <Suspense fallback={<div className="h-44 rounded-2xl bg-stone-900" />}>
          <SpareParts />
        </Suspense>
        <Suspense>
          <RecentlyViewed />
        </Suspense>
      </main>
    </div>
  );
}

async function Popular() {
  await requireUser();
  const [links, t] = await Promise.all([popularLinks(), getT()]);
  if (links.length === 0) return null;
  return (
    <nav aria-label={t("Popular")} className="mt-3 flex flex-wrap items-center gap-2">
      <span className="text-xs text-stone-400">{t("Popular:")}</span>
      {links.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          prefetch={false}
          className="rounded-full border border-stone-700 bg-white/5 px-3 py-1 text-xs font-medium text-stone-200 transition hover:border-primary hover:text-white"
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}

async function Background() {
  await requireUser();
  return <HeroBackground fileId={await homeHeroImage()} />;
}

async function Slides() {
  const user = await requireUser();
  const { slides, allHref } = await homeSlides(user.role);
  if (slides.length === 0) return null;
  return <HeroSlider slides={slides} allHref={allHref} />;
}

async function QuickLinks() {
  const user = await requireUser();
  const [unread, favorites, t] = await Promise.all([
    unreadNotificationCount(user),
    db.favorite.count({ where: { userId: user.id } }),
    getT(),
  ]);
  const links: { href: string; title: string; note: string; icon: LucideIcon }[] = [
    { href: "/service-info", title: t("Service info"), note: t("Bulletins and service notes"), icon: Info },
    { href: "/favorites", title: t("Favorites"), note: t.n(favorites, "{n} devices"), icon: Star },
    { href: "/notifications", title: t("Notifications"), note: unread > 0 ? t("{count} new", { count: unread }) : t("Nothing new"), icon: Bell },
    { href: "/feedback", title: t("Feedback"), note: t("Report a device problem or an idea"), icon: MessageSquare },
  ];
  return (
    <nav aria-label={t("Quick links")} className="relative z-20 -mt-10 grid grid-cols-2 gap-3 lg:grid-cols-4">
      {links.map(({ href, title, note, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          prefetch={false}
          className="group flex items-center gap-3 rounded-xl border bg-card p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-primary hover:shadow-md"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-primary transition group-hover:bg-primary group-hover:text-primary-foreground">
            <Icon className="size-5" aria-hidden />
          </span>
          <span className="grid min-w-0">
            <span className="font-medium">{title}</span>
            <span className="truncate text-sm text-muted-foreground">{note}</span>
          </span>
        </Link>
      ))}
    </nav>
  );
}

async function RecentlyViewed() {
  const user = await requireUser();
  const [products, t] = await Promise.all([recentProducts(user.id, 12), getT()]);
  if (products.length === 0) return null;
  return (
    <section aria-labelledby="recent-title" className="grid gap-3">
      <div className="flex items-center justify-between gap-4">
        <h2 id="recent-title" className="text-lg font-semibold">
          {t("Recently viewed")}
        </h2>
        <form action={clearRecentlyViewed}>
          <Button type="submit" variant="ghost" size="sm" className="text-muted-foreground">
            {t("Clear history")}
          </Button>
        </form>
      </div>
      <ul className="flex gap-2 overflow-x-auto rounded-xl border bg-card p-2 shadow-sm">
        {products.map((product) => {
          const fileId = product.coverFileId ?? product.images[0]?.fileId;
          return (
            <li key={product.id} className="shrink-0">
              <Link
                href={productPath(product)}
                prefetch={false}
                className="group flex w-56 items-center gap-3 rounded-lg border border-transparent p-1.5 transition hover:border-border hover:bg-muted/60"
              >
                {fileId ? (
                  <FramedImage fileId={fileId} alt="" ratio="square" sizes="40px" className="size-10 shrink-0 rounded-md border" />
                ) : (
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-md border bg-muted text-muted-foreground">
                    <Package className="size-4" aria-hidden />
                  </span>
                )}
                <span className="grid min-w-0">
                  <span className="truncate text-sm font-medium group-hover:text-primary">{product.name}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {product.brand.name} · {product.modelDesignation}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

async function Brands() {
  // Zaštita na serveru: bez prijave ovde se ne stiže (preusmerenje na /login).
  await requireUser();
  const [brands, t] = await Promise.all([publicBrands(), getT()]);
  if (brands.length === 0) {
    return (
      <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">
        {t("No devices have been published yet.")}
      </p>
    );
  }
  return (
    <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      {brands.map((brand) => (
        <li key={brand.id}>
          <Tile href={`/brands/${brand.slug}`} title={brand.name} imageFileId={brand.logoFileId} />
        </li>
      ))}
    </ul>
  );
}

// Delovi još nemaju svoje kategorije, pa su prečice brendovi (lista delova filtrirana po brendu).
async function SpareParts() {
  await requireUser();
  const [count, brands, t] = await Promise.all([
    db.sparePart.count({ where: { status: { not: "ARCHIVED" } } }),
    publicBrands(),
    getT(),
  ]);
  return (
    <section
      aria-labelledby="spare-parts-title"
      className="surface-dark grid gap-5 rounded-2xl bg-gradient-to-br from-stone-900 via-stone-900 to-orange-950 p-6 shadow-sm md:grid-cols-[auto_1fr_auto] md:items-center md:p-8"
    >
      <span className="flex size-12 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <Wrench className="size-6" aria-hidden />
      </span>
      <div className="grid gap-2">
        <h2 id="spare-parts-title" className="text-xl font-semibold text-white">
          {t("Spare parts")}
        </h2>
        <p className="max-w-xl text-sm text-stone-400">
          {t.n(count, "All {n} spare parts, filtered by brand, category or the machine they fit, then ordered straight from the webshop.")}
        </p>
        {brands.length > 0 && (
          <ul className="mt-1 flex flex-wrap gap-2">
            {brands.map((brand) => (
              <li key={brand.id}>
                <Link
                  href={`/parts?brand=${encodeURIComponent(brand.slug)}`}
                  prefetch={false}
                  className="inline-flex rounded-md border border-stone-700 bg-white/5 px-3 py-1 text-xs font-medium text-stone-200 transition hover:border-primary hover:text-white"
                >
                  {brand.name}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
      <Button asChild size="lg" className="h-11 md:self-center">
        <Link href="/parts" prefetch={false}>
          {t("Browse all parts")}
          <ArrowRight aria-hidden />
        </Link>
      </Button>
    </section>
  );
}
