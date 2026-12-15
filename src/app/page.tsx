// Početna strana: pretraga, brzi linkovi, nedavno gledani uređaji i pločice brendova. Samo za prijavljene.
// Nedavno gledani su na širokom ekranu u bočnom panelu desno, a na užem ekranu u odeljku ispod brzih linkova.
// Ispod brzih linkova je istaknuta kartica rezervnih delova: pretraga i link ka listi svih delova (/parts).
import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, Bell, Info, MessageSquare, Star, Wrench, type LucideIcon } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { SearchForm } from "@/components/catalog/search-form";
import { Tile } from "@/components/catalog/tile";
import { requireUser } from "@/lib/auth/dal";
import { publicBrands } from "@/lib/catalog/queries";
import { recentProducts } from "@/lib/catalog/personal";
import { clearRecentlyViewed } from "@/app/favorites/actions";
import { ProductList } from "@/components/catalog/product-list";
import { RecentlyViewedSidebar } from "@/components/catalog/recently-viewed-sidebar";
import { Button } from "@/components/ui/button";
import { SearchSuggest } from "@/components/catalog/search-suggest";
import { db } from "@/lib/db";
import { unreadNotificationCount } from "@/lib/notifications/notifications";
import { cn } from "@/lib/utils";

export default function Home() {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader search={false} />
      <section className="surface-dark bg-gradient-to-br from-stone-900 via-stone-900 to-orange-950">
        <div className="mx-auto grid w-full max-w-7xl gap-2 px-4 pt-12 pb-16">
          <h1 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">Find a device</h1>
          <p className="mb-4 text-stone-400">Manuals, exploded drawings and spare parts in one place</p>
          <SearchForm />
        </div>
      </section>
      <div className="mx-auto flex w-full max-w-7xl gap-8 px-4 pb-12">
        <main className="grid min-w-0 flex-1 content-start gap-10">
          <Suspense fallback={<div className="-mt-8 h-[74px]" />}>
            <QuickLinks />
          </Suspense>
          <SparePartsCard />
          <Suspense>
            <RecentlyViewed />
          </Suspense>
          <section className="grid gap-4">
            <h2 className="text-lg font-semibold">Brands</h2>
            <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
              <Brands />
            </Suspense>
          </section>
        </main>
        <RecentlyViewedSidebar className="-mt-8" />
      </div>
    </div>
  );
}

const QUICK_LINK_COLORS = {
  blue: "bg-blue-100 text-blue-700",
  amber: "bg-amber-100 text-amber-700",
  red: "bg-red-100 text-red-700",
  green: "bg-emerald-100 text-emerald-700",
} as const;

async function QuickLinks() {
  const user = await requireUser();
  const [unread, favorites] = await Promise.all([
    unreadNotificationCount(user.id),
    db.favorite.count({ where: { userId: user.id } }),
  ]);
  const links: { href: string; title: string; note: string; icon: LucideIcon; color: keyof typeof QUICK_LINK_COLORS }[] = [
    { href: "/service-info", title: "Service info", note: "Bulletins and service notes", icon: Info, color: "blue" },
    {
      href: "/favorites",
      title: "Favorites",
      note: favorites === 1 ? "1 device" : `${favorites} devices`,
      icon: Star,
      color: "amber",
    },
    {
      href: "/notifications",
      title: "Notifications",
      note: unread > 0 ? `${unread} new` : "Nothing new",
      icon: Bell,
      color: "red",
    },
    { href: "/feedback", title: "Feedback", note: "Report an error or idea", icon: MessageSquare, color: "green" },
  ];
  return (
    <nav aria-label="Quick links" className="-mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
      {links.map(({ href, title, note, icon: Icon, color }) => (
        <Link
          key={href}
          href={href}
          prefetch={false}
          className="flex items-center gap-3 rounded-xl border bg-card p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-primary hover:shadow-md"
        >
          <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg", QUICK_LINK_COLORS[color])}>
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

function SparePartsCard() {
  return (
    <section
      aria-labelledby="spare-parts-title"
      className="grid gap-4 rounded-xl border border-primary/30 bg-gradient-to-r from-orange-50 to-card p-5 shadow-sm md:grid-cols-[auto_1fr_auto] md:items-center"
    >
      <span className="flex size-12 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <Wrench className="size-6" aria-hidden />
      </span>
      <div className="grid gap-1">
        <h2 id="spare-parts-title" className="text-lg font-semibold">
          Spare parts
        </h2>
        <p className="text-sm text-muted-foreground">
          <Suspense fallback="All spare parts">
            <PartCount />
          </Suspense>
          , filtered by brand, category or the machine they fit.
        </p>
        <form action="/parts" role="search" className="mt-2 flex max-w-xl gap-2">
          <label htmlFor="parts-q" className="sr-only">
            Search spare parts
          </label>
          <SearchSuggest scope="parts" id="parts-q" name="q" placeholder="Part number, name or OEM no." maxLength={100} className="h-10 bg-background" />
          <Button type="submit" variant="outline" className="h-10">
            Search
          </Button>
        </form>
      </div>
      <Button asChild size="lg" className="h-11 md:self-center">
        <Link href="/parts" prefetch={false}>
          Browse all parts
          <ArrowRight aria-hidden />
        </Link>
      </Button>
    </section>
  );
}

async function PartCount() {
  await requireUser();
  const count = await db.sparePart.count({ where: { status: { not: "ARCHIVED" } } });
  return count === 1 ? "1 spare part" : `All ${count.toLocaleString("en")} spare parts`;
}

async function Brands() {
  // Zaštita na serveru: bez prijave ovde se ne stiže (preusmerenje na /login).
  await requireUser();
  const brands = await publicBrands();
  if (brands.length === 0) {
    return (
      <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">
        No devices have been published yet.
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

async function RecentlyViewed() {
  const user = await requireUser();
  const products = await recentProducts(user.id, 8);
  if (products.length === 0) return null;
  return (
    // Na širokom ekranu (lg) isti spisak je u bočnom panelu, pa se ovaj odeljak tada sakriva.
    <section className="grid gap-4 lg:hidden">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-lg font-semibold">Recently viewed</h2>
        <form action={clearRecentlyViewed}>
          <Button type="submit" variant="ghost" size="sm">
            Clear history
          </Button>
        </form>
      </div>
      <ProductList products={products} showBrand />
    </section>
  );
}
