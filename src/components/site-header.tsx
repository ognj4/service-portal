// Site header: logo on the left, search in the middle, menu, language and profile on the right.
// From xl width up the links sit in the header, and the circle with initials opens a menu with
// profile and sign-out. Below xl (phones, narrow windows) only search, the bell and a ☰ button stay;
// ☰ opens a side panel with all links, language, profile and sign-out, so the header never scrolls sideways.
// Visitors (not signed in) get News, the language button and a Sign in button.
// Next to the language is the support phone button (flag of the viewer's country, menu with the numbers).
// The home page and /search have a big search box, so there the header has none (search={false}).
// The user part reads the session, so it is in Suspense (the rest of the header shows right away).
import { Suspense } from "react";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth/dal";
import { ROLE_LABELS, canAccessAdmin, canContribute, canSeeServiceInfo } from "@/lib/auth/roles";
import { unreadNotificationCount } from "@/lib/notifications/notifications";
import { Bell, LogIn, Newspaper, Shield, Star, Wrench } from "lucide-react";
import { FeedbackLink } from "@/components/feedback/feedback-link";
import { HeaderSearch, HeaderSearchToggle } from "@/components/header-search";
import { AccountMenu, MobileMenu, type HeaderUser } from "@/components/header-menu";
import { LanguageButton } from "@/components/language-button";
import { SupportPhoneButton } from "@/components/support/support-phone-button";
import { initials } from "@/lib/auth/initials";
import { getT } from "@/lib/i18n/server";
import { cn } from "@/lib/utils";

const NAV_BUTTON = "text-stone-200 hover:bg-white/10 hover:text-white";

export function SiteHeader({ search = true }: { search?: boolean }) {
  return (
    <header className="surface-dark relative z-30 border-b border-black/40">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-2 px-4 sm:gap-4">
        <Link href="/" className="min-w-0 shrink-0">
          {/* On the narrowest phones only the mark, so the phone, language and sign-in buttons fit. */}
          <Logo textClassName="max-[27rem]:sr-only" />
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
  if (!user) return <VisitorMenu />;
  const [unread, t] = await Promise.all([unreadNotificationCount(user), getT()]);
  // Admins see the whole admin panel; technicians only their own posts (service info, documents, notifications).
  const panel = canAccessAdmin(user.role)
    ? { href: "/admin", label: t("Admin") }
    : canContribute(user.role)
      ? { href: "/admin/service-info", label: t("My posts") }
      : null;
  // Service info is confidential: only staff get the link (the pages check it again on the server).
  const serviceInfo = canSeeServiceInfo(user.role);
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
            <Link href={panel.href}>
              <Shield aria-hidden />
              {panel.label}
            </Link>
          </Button>
        )}
        <Button variant="ghost" size="sm" className={NAV_BUTTON} asChild>
          <Link href="/news">
            <Newspaper aria-hidden />
            {t("News")}
          </Link>
        </Button>
        {serviceInfo && (
          <Button variant="ghost" size="sm" className={NAV_BUTTON} asChild>
            <Link href="/service-info">
              <Wrench aria-hidden />
              {t("Service info")}
            </Link>
          </Button>
        )}
        <Button variant="ghost" size="sm" className={NAV_BUTTON} asChild>
          <Link href="/favorites">
            <Star aria-hidden />
            {t("Favorites")}
          </Link>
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
      <Suspense>
        <SupportPhoneButton />
      </Suspense>
      <div className="hidden xl:block">
        <LanguageButton />
      </div>
      <AccountMenu user={headerUser} />
      <Suspense>
        <MobileMenu user={headerUser} panel={panel} serviceInfo={serviceInfo} unread={unread} />
      </Suspense>
    </>
  );
}

async function VisitorMenu() {
  const t = await getT();
  return (
    <>
      <Button variant="ghost" size="sm" className={cn(NAV_BUTTON, "hidden sm:inline-flex")} asChild>
        <Link href="/news">
          <Newspaper aria-hidden />
          {t("News")}
        </Link>
      </Button>
      <Suspense>
        <SupportPhoneButton />
      </Suspense>
      <LanguageButton />
      <Button size="sm" asChild>
        <Link href="/login">
          <LogIn className="max-[27rem]:hidden" aria-hidden />
          {t("Sign in")}
        </Link>
      </Button>
    </>
  );
}
