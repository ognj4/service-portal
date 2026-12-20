// Home page, open to visitors too. From top to bottom:
//   1. intro: site-wide search and "Popular" on the left, a news card on the right;
//      the background is a fixed image (set by the admin), clicking a news item opens its post on /news
//   2. quick links (Service info, Favorites, Feedback, Notifications); visitors get a sign-in box instead
//   3. brand tiles
//   4. dark spare parts block with brands and a link to the full parts list (/parts)
//   4b. service locations: map with pins and a table below (work in progress, sample data)
//   5. a thin "Recently viewed" strip as the last section (signed-in users only)
import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, Bell, Info, LogIn, MessageSquare, Package, Star, Trash2, UserPlus, Wrench, type LucideIcon } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { SearchForm } from "@/components/catalog/search-form";
import { Tile } from "@/components/catalog/tile";
import { FramedImage } from "@/components/framed-image";
import { HeroSlider } from "@/components/home/hero-slider";
import { HeroBackground } from "@/components/home/hero-background";
import { ServiceMap } from "@/components/home/service-map";
import { SAMPLE_SERVICE_LOCATIONS } from "@/lib/service-locations";
import { Button } from "@/components/ui/button";
import { clearRecentlyViewed } from "@/app/[lang]/favorites/actions";
import { getViewer } from "@/lib/auth/dal";
import { canSeeServiceInfo } from "@/lib/auth/roles";
import { cn } from "@/lib/utils";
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
      {/* The fixed image (HeroBackground) is the background of the whole section (absolute, z-0). Text, search and the card
          are above it (z-30), and the quick links below the section (z-20) are above the image but below the search suggestions. */}
      <section className="surface-dark relative bg-gradient-to-br from-stone-900 via-stone-900 to-orange-950">
        <Suspense>
          <Background />
        </Suspense>
        <div className="mx-auto grid w-full max-w-7xl items-center gap-10 px-4 pt-14 pb-24 lg:min-h-[26rem] lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <div className="relative z-30 grid gap-2">
            <h1 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">{t("Everything for service, in one place")}</h1>
            <p className="mb-4 text-stone-400">{t("Search devices, documents and spare parts")}</p>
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
        <ServiceMap locations={SAMPLE_SERVICE_LOCATIONS} />
        <Suspense>
          <RecentlyViewed />
        </Suspense>
      </main>
    </div>
  );
}

async function Popular() {
  await getViewer();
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
  await getViewer();
  return <HeroBackground fileId={await homeHeroImage()} />;
}

async function Slides() {
  const { role } = await getViewer();
  const { slides, allHref } = await homeSlides(role);
  if (slides.length === 0) return null;
  return <HeroSlider slides={slides} allHref={allHref} />;
}

async function QuickLinks() {
  const { user } = await getViewer();
  if (!user) return <VisitorLinks />;
  const [unread, favorites, t] = await Promise.all([
    unreadNotificationCount(user),
    db.favorite.count({ where: { userId: user.id } }),
    getT(),
  ]);
  const links: { href: string; title: string; note: string; icon: LucideIcon }[] = [
    // Service info is confidential: staff only.
    ...(canSeeServiceInfo(user.role) ? [{ href: "/service-info", title: t("Service info"), note: t("Bulletins and service notes"), icon: Info }] : []),
    { href: "/favorites", title: t("Favorites"), note: t.n(favorites, "{n} devices"), icon: Star },
    { href: "/feedback", title: t("Feedback"), note: t("Report a device problem or an idea"), icon: MessageSquare },
    { href: "/notifications", title: t("Notifications"), note: unread > 0 ? t("{count} new", { count: unread }) : t("Nothing new"), icon: Bell },
  ];
  return (
    <nav aria-label={t("Quick links")} className={cn("relative z-20 -mt-10 grid grid-cols-2 gap-3", links.length === 3 ? "sm:grid-cols-3" : "lg:grid-cols-4")}>
      {links.map(({ href, title, note, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          prefetch={false}
          className="group flex min-w-0 flex-col items-start gap-3 rounded-xl border bg-card p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-primary hover:shadow-md sm:flex-row sm:items-center"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-primary transition group-hover:bg-primary group-hover:text-primary-foreground">
            <Icon className="size-5" aria-hidden />
          </span>
          <span className="grid w-full min-w-0">
            <span className="font-medium break-words">{title}</span>
            <span className="line-clamp-2 text-sm text-muted-foreground sm:truncate">{note}</span>
          </span>
        </Link>
      ))}
    </nav>
  );
}

// Visitors: instead of personal quick links, a short note with sign-in and register buttons.
async function VisitorLinks() {
  const t = await getT();
  return (
    <section className="relative z-20 -mt-10 flex flex-col gap-4 rounded-xl border bg-card p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
      <div className="grid gap-0.5">
        <span className="font-medium">{t("You are browsing as a visitor")}</span>
        <span className="text-sm text-muted-foreground">
          {t("Sign in to save favorites and get notifications.")}
        </span>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        <Button asChild>
          <Link href="/login">
            <LogIn aria-hidden /> {t("Sign in")}
          </Link>
        </Button>
        <Button variant="outline" asChild>
          <Link href="/register">
            <UserPlus aria-hidden /> {t("Register")}
          </Link>
        </Button>
      </div>
    </section>
  );
}

async function RecentlyViewed() {
  const { user } = await getViewer();
  if (!user) return null;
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
            <Trash2 aria-hidden />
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
  await getViewer();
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

// Shortcuts into the parts list are by brand (the list filtered by brand).
async function SpareParts() {
  await getViewer();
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
