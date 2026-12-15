// Zaglavlje za prijavljene korisnike: logo levo, pretraga u sredini, ime i odjava desno.
// Početna i /search imaju veliko polje za pretragu, pa tamo zaglavlje ide bez nje (search={false}).
// Deo sa korisnikom čita sesiju, pa je u Suspense (ostatak zaglavlja se prikaže odmah).
import { Suspense } from "react";
import Link from "next/link";
import { logout } from "@/app/(auth)/actions";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth/dal";
import { ROLE_LABELS, canAccessAdmin } from "@/lib/auth/roles";
import { unreadNotificationCount } from "@/lib/notifications/notifications";
import { Bell } from "lucide-react";
import { FeedbackLink } from "@/components/feedback/feedback-link";
import { HeaderSearch, HeaderSearchToggle } from "@/components/header-search";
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
  const unread = await unreadNotificationCount(user.id);
  return (
    <>
      <span className="hidden text-sm text-stone-400 sm:inline">
        {user.firstName} {user.lastName}
        {user.role !== "USER" && ` · ${ROLE_LABELS[user.role]}`}
      </span>
      {canAccessAdmin(user.role) && (
        <Button variant="ghost" size="sm" className="text-stone-200 hover:bg-white/10 hover:text-white" asChild>
          <Link href="/admin">Admin</Link>
        </Button>
      )}
      <Button variant="ghost" size="sm" className="text-stone-200 hover:bg-white/10 hover:text-white" asChild>
        <Link href="/service-info">Service info</Link>
      </Button>
      <Button variant="ghost" size="sm" className="text-stone-200 hover:bg-white/10 hover:text-white" asChild>
        <Link href="/favorites">Favorites</Link>
      </Button>
      <Button variant="ghost" size="sm" className="text-stone-200 hover:bg-white/10 hover:text-white" asChild>
        <Link href="/notifications" prefetch={false} aria-label={unread > 0 ? `Notifications, ${unread} new` : "Notifications"} className="relative">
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
      <Button variant="ghost" size="sm" className="text-stone-200 hover:bg-white/10 hover:text-white" asChild>
        <Link href="/change-password">Password</Link>
      </Button>
      <form action={logout}>
        <Button type="submit" variant="outline" size="sm" className="border-stone-600 bg-transparent text-stone-100 hover:bg-primary hover:text-primary-foreground">
          Sign out
        </Button>
      </form>
    </>
  );
}
