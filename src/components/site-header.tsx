// Zaglavlje za prijavljene korisnike: logo levo, pretraga u sredini, meni, jezik, profil i odjava desno.
// Krug sa inicijalima vodi na /profile (podaci o nalogu i promena lozinke).
// Početna i /search imaju veliko polje za pretragu, pa tamo zaglavlje ide bez nje (search={false}).
// Deo sa korisnikom čita sesiju, pa je u Suspense (ostatak zaglavlja se prikaže odmah).
import { Suspense } from "react";
import Link from "next/link";
import { logout } from "@/app/[lang]/(auth)/actions";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth/dal";
import { ROLE_LABELS, canAccessAdmin } from "@/lib/auth/roles";
import { unreadNotificationCount } from "@/lib/notifications/notifications";
import { Bell } from "lucide-react";
import { FeedbackLink } from "@/components/feedback/feedback-link";
import { HeaderSearch, HeaderSearchToggle } from "@/components/header-search";
import { LanguageButton } from "@/components/language-button";
import { initials } from "@/lib/auth/initials";
import { getT } from "@/lib/i18n/server";
import { cn } from "@/lib/utils";

export function SiteHeader({ search = true }: { search?: boolean }) {
  return (
    <header className="surface-dark relative z-30 border-b border-black/40">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-4 px-4">
        <Link href="/" className="shrink-0">
          <Logo />
        </Link>
        {search && <HeaderSearch />}
        {search && <HeaderSearchToggle />}
        <div className={cn("flex min-w-0 items-center gap-3 overflow-x-auto", !search && "ml-auto")}>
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
  const [unread, t] = await Promise.all([unreadNotificationCount(user.id), getT()]);
  return (
    <>
      {canAccessAdmin(user.role) && (
        <Button variant="ghost" size="sm" className="text-stone-200 hover:bg-white/10 hover:text-white" asChild>
          <Link href="/admin">{t("Admin")}</Link>
        </Button>
      )}
      <Button variant="ghost" size="sm" className="text-stone-200 hover:bg-white/10 hover:text-white" asChild>
        <Link href="/news">{t("News")}</Link>
      </Button>
      <Button variant="ghost" size="sm" className="text-stone-200 hover:bg-white/10 hover:text-white" asChild>
        <Link href="/service-info">{t("Service info")}</Link>
      </Button>
      <Button variant="ghost" size="sm" className="text-stone-200 hover:bg-white/10 hover:text-white" asChild>
        <Link href="/favorites">{t("Favorites")}</Link>
      </Button>
      <Button variant="ghost" size="sm" className="text-stone-200 hover:bg-white/10 hover:text-white" asChild>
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
        <FeedbackLink />
      </Suspense>
      <LanguageButton />
      <Link
        href="/profile"
        prefetch={false}
        title={`${user.firstName} ${user.lastName}${user.role !== "USER" ? ` · ${t(ROLE_LABELS[user.role])}` : ""}`}
        aria-label={t("Profile: {name}", { name: `${user.firstName} ${user.lastName}` })}
        className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground ring-2 ring-white/15 transition hover:ring-white/40 focus-visible:ring-white/60 focus-visible:outline-none"
      >
        {initials(user.firstName, user.lastName)}
      </Link>
      <form action={logout}>
        <Button type="submit" variant="outline" size="sm" className="border-stone-600 bg-transparent text-stone-100 hover:bg-primary hover:text-primary-foreground">
          {t("Sign out")}
        </Button>
      </form>
    </>
  );
}
