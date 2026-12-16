// Zaglavlje za prijavljene korisnike: logo levo, pretraga u sredini, meni, jezik i profil desno.
// Od širine xl linkovi stoje u zaglavlju, a krug sa inicijalima otvara meni sa profilom i odjavom.
// Ispod xl (telefon, uži prozor) ostaju samo pretraga, zvonce i dugme ☰ koje otvara bočni panel
// sa svim linkovima, jezikom, profilom i odjavom (zaglavlje se tako nikad ne skroluje u stranu).
// Početna i /search imaju veliko polje za pretragu, pa tamo zaglavlje ide bez nje (search={false}).
// Deo sa korisnikom čita sesiju, pa je u Suspense (ostatak zaglavlja se prikaže odmah).
import { Suspense } from "react";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth/dal";
import { ROLE_LABELS, canAccessAdmin, canContribute } from "@/lib/auth/roles";
import { unreadNotificationCount } from "@/lib/notifications/notifications";
import { Bell } from "lucide-react";
import { FeedbackLink } from "@/components/feedback/feedback-link";
import { HeaderSearch, HeaderSearchToggle } from "@/components/header-search";
import { AccountMenu, MobileMenu, type HeaderUser } from "@/components/header-menu";
import { LanguageButton } from "@/components/language-button";
import { initials } from "@/lib/auth/initials";
import { getT } from "@/lib/i18n/server";
import { cn } from "@/lib/utils";

const NAV_BUTTON = "text-stone-200 hover:bg-white/10 hover:text-white";

export function SiteHeader({ search = true }: { search?: boolean }) {
  return (
    <header className="surface-dark relative z-30 border-b border-black/40">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-2 px-4 sm:gap-4">
        <Link href="/" className="min-w-0 shrink-0">
          <Logo />
        </Link>
        {search && <HeaderSearch />}
        {search && <HeaderSearchToggle />}
        <div className={cn("flex shrink-0 items-center gap-1 xl:gap-3", !search && "ml-auto")}>
          <Suspense>
            <UserMenu />
          </Suspense>
        </div>
      </div>
    </header>
  );
}

async function UserMenu() {
  const user = await getCurrentUser();
  if (!user) return null;
  const [unread, t] = await Promise.all([unreadNotificationCount(user), getT()]);
  // Admin vidi ceo admin panel; serviser samo svoje objave (servisne informacije, dokumenti, obaveštenja).
  const panel = canAccessAdmin(user.role)
    ? { href: "/admin", label: t("Admin") }
    : canContribute(user.role)
      ? { href: "/admin/service-info", label: t("My posts") }
      : null;
  const headerUser: HeaderUser = {
    name: `${user.firstName} ${user.lastName}`,
    role: user.role !== "USER" ? t(ROLE_LABELS[user.role]) : null,
    initials: initials(user.firstName, user.lastName),
  };
  return (
    <>
      <nav aria-label={t("Menu")} className="hidden items-center gap-1 xl:flex">
        {panel && (
          <Button variant="ghost" size="sm" className={NAV_BUTTON} asChild>
            <Link href={panel.href}>{panel.label}</Link>
          </Button>
        )}
        <Button variant="ghost" size="sm" className={NAV_BUTTON} asChild>
          <Link href="/news">{t("News")}</Link>
        </Button>
        <Button variant="ghost" size="sm" className={NAV_BUTTON} asChild>
          <Link href="/service-info">{t("Service info")}</Link>
        </Button>
        <Button variant="ghost" size="sm" className={NAV_BUTTON} asChild>
          <Link href="/favorites">{t("Favorites")}</Link>
        </Button>
        <Suspense>
          <FeedbackLink />
        </Suspense>
      </nav>
      <Button variant="ghost" size="sm" className={NAV_BUTTON} asChild>
        <Link href="/notifications" prefetch={false} aria-label={unread > 0 ? t("Notifications, {count} new", { count: unread }) : t("Notifications")} className="relative">
          <Bell className="size-4" aria-hidden />
          {unread > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-4 rounded-full bg-primary px-1 text-center text-[10px] leading-4 font-semibold text-primary-foreground">
              {unread > 99 ? "99+" : unread}
            </span>
          )}
        </Link>
      </Button>
      <div className="hidden xl:block">
        <LanguageButton />
      </div>
      <AccountMenu user={headerUser} />
      <Suspense>
        <MobileMenu user={headerUser} panel={panel} unread={unread} />
      </Suspense>
    </>
  );
}
