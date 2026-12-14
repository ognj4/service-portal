// Zaglavlje za prijavljene korisnike: logo levo, ime i odjava desno.
// Deo sa korisnikom čita sesiju, pa je u Suspense (ostatak zaglavlja se prikaže odmah).
import { Suspense } from "react";
import Link from "next/link";
import { logout } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth/dal";
import { ROLE_LABELS, canAccessAdmin } from "@/lib/auth/roles";
import { unreadNotificationCount } from "@/lib/notifications/notifications";
import { Bell } from "lucide-react";
import { FeedbackLink } from "@/components/feedback/feedback-link";

export function SiteHeader() {
  return (
    <header className="border-b">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-2 px-4">
        <Link href="/" className="flex items-center gap-2">
          <span className="size-3 rounded-sm bg-primary" aria-hidden />
          <span className="font-semibold">Service Portal</span>
        </Link>
        <div className="ml-auto flex items-center gap-3">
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
      <span className="hidden text-sm text-muted-foreground sm:inline">
        {user.firstName} {user.lastName}
        {user.role !== "USER" && ` · ${ROLE_LABELS[user.role]}`}
      </span>
      {canAccessAdmin(user.role) && (
        <Button variant="ghost" size="sm" asChild>
          <Link href="/admin">Admin</Link>
        </Button>
      )}
      <Button variant="ghost" size="sm" asChild>
        <Link href="/service-info">Service info</Link>
      </Button>
      <Button variant="ghost" size="sm" asChild>
        <Link href="/favorites">Favorites</Link>
      </Button>
      <Button variant="ghost" size="sm" asChild>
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
      <Button variant="ghost" size="sm" asChild>
        <Link href="/change-password">Password</Link>
      </Button>
      <form action={logout}>
        <Button type="submit" variant="outline" size="sm">
          Sign out
        </Button>
      </form>
    </>
  );
}
