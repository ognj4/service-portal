"use client";
// Header menus for a signed-in user.
// AccountMenu: the circle with initials (from xl width up) opens a dropdown with profile and sign-out.
// The menu is drawn in <body> (portal), so it is always in front of the hero section and the rest of the page.
// MobileMenu: the ☰ button (below xl) opens a side panel with all links, language, profile and sign-out,
// so on phones and narrow windows the header never has to scroll sideways.
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, LogOut, Menu, MessageSquare, Newspaper, Shield, Star, User, Wrench, X } from "lucide-react";
import { logout } from "@/app/[lang]/(auth)/actions";
import { useFeedbackHref } from "@/components/feedback/feedback-link";
import { LanguageButton } from "@/components/language-button";
import { useT } from "@/lib/i18n/client";
import { stripLocalePrefix } from "@/lib/i18n/config";
import { cn } from "@/lib/utils";

export type HeaderUser = {
  name: string;
  /** Role to show (already translated); null for a regular user. */
  role: string | null;
  initials: string;
};

const AVATAR_CLASS =
  "flex shrink-0 items-center justify-center rounded-full bg-primary font-semibold text-primary-foreground";

/* ------------------------------------------------------------------ */
/* Dropdown under the avatar (wide screen)                           */
/* ------------------------------------------------------------------ */

export function AccountMenu({ user }: { user: HeaderUser }) {
  const t = useT();
  const id = useId();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ top: number; right: number } | null>(null);

  const close = useCallback((focusTrigger = true) => {
    setOpen(false);
    if (focusTrigger) triggerRef.current?.focus();
  }, []);

  // The menu sits under the avatar, aligned to its right edge.
  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    setPosition({ top: rect.bottom + 8, right: Math.max(8, window.innerWidth - rect.right) });
  }, [open]);

  // A click outside the menu, scrolling or resizing the window closes the menu.
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      close(false);
    };
    const onScroll = (event: Event) => {
      if (menuRef.current?.contains(event.target as Node)) return;
      close(false);
    };
    const onResize = () => close(false);
    document.addEventListener("pointerdown", onPointer);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
  }, [open, close]);

  // When the menu opens, focus goes to the first item.
  useEffect(() => {
    if (open && position) menuItems(menuRef.current)[0]?.focus();
  }, [open, position]);

  const onMenuKeyDown = (event: KeyboardEvent) => {
    const items = menuItems(menuRef.current);
    const current = items.indexOf(document.activeElement as HTMLElement);
    const move = (index: number) => items[(index + items.length) % items.length]?.focus();
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        move(current + 1);
        break;
      case "ArrowUp":
        event.preventDefault();
        move(current - 1);
        break;
      case "Home":
        event.preventDefault();
        move(0);
        break;
      case "End":
        event.preventDefault();
        move(items.length - 1);
        break;
      case "Escape":
        event.preventDefault();
        close();
        break;
      case "Tab":
        close(false);
        break;
    }
  };

  const itemClass =
    "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-stone-300 transition outline-none hover:bg-white/[0.07] hover:text-white focus-visible:bg-white/[0.07] focus-visible:text-white";

  return (
    <div className="relative hidden xl:block">
      <button
        ref={triggerRef}
        type="button"
        title={user.role ? `${user.name} · ${user.role}` : user.name}
        aria-label={t("Profile: {name}", { name: user.name })}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? `${id}-menu` : undefined}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
          }
        }}
        className={cn(
          AVATAR_CLASS,
          "size-8 text-xs ring-2 ring-white/15 transition outline-none hover:ring-white/40 focus-visible:ring-white/60",
          open && "ring-white/60",
        )}
      >
        {user.initials}
      </button>

      {open &&
        position &&
        createPortal(
          <div
            ref={menuRef}
            id={`${id}-menu`}
            role="menu"
            aria-label={t("Account")}
            onKeyDown={onMenuKeyDown}
            style={{ top: position.top, right: position.right }}
            className="surface-dark fixed z-50 w-64 overflow-hidden rounded-xl border border-stone-700 p-1.5 shadow-2xl ring-1 shadow-black/40 ring-black/20 animate-in fade-in-0 zoom-in-95 slide-in-from-top-1 duration-150"
          >
            <UserCard user={user} className="px-2.5 pt-1.5 pb-2.5" />
            <div className="mb-1 h-px bg-stone-800" aria-hidden />
            <Link href="/profile" prefetch={false} role="menuitem" onClick={() => close(false)} className={itemClass}>
              <User className="size-4 text-stone-400" aria-hidden />
              {t("Profile")}
            </Link>
            <form action={logout}>
              <button type="submit" role="menuitem" className={itemClass}>
                <LogOut className="size-4 text-stone-400" aria-hidden />
                {t("Sign out")}
              </button>
            </form>
          </div>,
          document.body,
        )}
    </div>
  );
}

function menuItems(menu: HTMLElement | null): HTMLElement[] {
  return menu ? Array.from(menu.querySelectorAll<HTMLElement>('[role="menuitem"]')) : [];
}

function UserCard({ user, className }: { user: HeaderUser; className?: string }) {
  return (
    <div className={cn("flex min-w-0 items-center gap-3", className)}>
      <span className={cn(AVATAR_CLASS, "size-9 text-sm")} aria-hidden>
        {user.initials}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium text-white">{user.name}</span>
        {user.role && <span className="block truncate text-xs text-stone-400">{user.role}</span>}
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Side panel (phones and narrow windows)                                  */
/* ------------------------------------------------------------------ */

const DESKTOP_QUERY = "(min-width: 80rem)"; // Tailwind xl

export function MobileMenu({
  user,
  panel,
  serviceInfo,
  unread,
}: {
  user: HeaderUser;
  /** Admin panel (admin) or My posts (technician); null for everyone else. */
  panel: { href: string; label: string } | null;
  /** Show the Service info link (staff only, see canSeeServiceInfo). */
  serviceInfo: boolean;
  unread: number;
}) {
  const t = useT();
  const id = useId();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const pathname = stripLocalePrefix(usePathname());
  const feedbackHref = useFeedbackHref();

  const close = useCallback((focusTrigger = true) => {
    setOpen(false);
    if (focusTrigger) triggerRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();

    // The page under the panel doesn't scroll while the panel is open.
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    // Esc closes the panel (unless the language menu already used it), Tab stays inside the panel.
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        event.preventDefault();
        close();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current?.contains(document.activeElement)) return;
      const focusable = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'),
      );
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };

    // If the window gets wide enough, the panel closes (everything is back in the header).
    const media = window.matchMedia(DESKTOP_QUERY);
    const onMedia = () => media.matches && close(false);

    document.addEventListener("keydown", onKeyDown);
    media.addEventListener("change", onMedia);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", onKeyDown);
      media.removeEventListener("change", onMedia);
    };
  }, [open, close]);

  const links: { href: string; label: string; icon: ReactNode; badge?: number; prefetch?: boolean }[] = [
    ...(panel ? [{ href: panel.href, label: panel.label, icon: <Shield /> }] : []),
    { href: "/news", label: t("News"), icon: <Newspaper /> },
    ...(serviceInfo ? [{ href: "/service-info", label: t("Service info"), icon: <Wrench /> }] : []),
    { href: "/favorites", label: t("Favorites"), icon: <Star /> },
    { href: "/notifications", label: t("Notifications"), icon: <Bell />, badge: unread, prefetch: false },
    { href: feedbackHref, label: t("Feedback"), icon: <MessageSquare />, prefetch: false },
  ];

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={t("Open menu")}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? `${id}-panel` : undefined}
        onClick={() => setOpen(true)}
        className="flex size-9 shrink-0 items-center justify-center rounded-md text-stone-200 transition outline-none hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-white/40 xl:hidden"
      >
        <Menu className="size-5" aria-hidden />
      </button>

      {open &&
        createPortal(
          <div className="fixed inset-0 z-50 xl:hidden">
            <div className="absolute inset-0 bg-black/60 animate-in fade-in-0 duration-200" aria-hidden onClick={() => close()} />
            <div
              ref={panelRef}
              id={`${id}-panel`}
              role="dialog"
              aria-modal="true"
              aria-label={t("Menu")}
              className="surface-dark absolute inset-y-0 right-0 flex w-80 max-w-[85vw] flex-col border-l border-stone-800 shadow-2xl shadow-black/50 animate-in slide-in-from-right duration-200"
            >
              <div className="flex items-center gap-3 border-b border-stone-800 px-4 py-3">
                <UserCard user={user} className="flex-1" />
                <button
                  ref={closeRef}
                  type="button"
                  aria-label={t("Close menu")}
                  onClick={() => close()}
                  className="flex size-9 shrink-0 items-center justify-center rounded-md text-stone-300 transition outline-none hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-white/40"
                >
                  <X className="size-5" aria-hidden />
                </button>
              </div>

              <nav aria-label={t("Menu")} className="flex-1 overflow-y-auto p-2">
                <ul className="space-y-0.5">
                  {links.map((link) => {
                    const path = link.href.split("?")[0];
                    const active = pathname === path || pathname.startsWith(`${path}/`);
                    return (
                      <li key={path}>
                        <Link
                          href={link.href}
                          prefetch={link.prefetch}
                          aria-current={active ? "page" : undefined}
                          onClick={() => close(false)}
                          className={cn(
                            "relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition outline-none [&>svg]:size-4 [&>svg]:shrink-0",
                            "hover:bg-white/[0.07] hover:text-white focus-visible:bg-white/[0.07] focus-visible:text-white",
                            active ? "bg-white/[0.07] font-medium text-white [&>svg]:text-primary" : "text-stone-300 [&>svg]:text-stone-400",
                          )}
                        >
                          {active && <span className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-primary" aria-hidden />}
                          {link.icon}
                          <span className="flex-1">{link.label}</span>
                          {link.badge ? (
                            <span className="min-w-5 rounded-full bg-primary px-1.5 text-center text-[11px] leading-5 font-semibold text-primary-foreground">
                              {link.badge > 99 ? "99+" : link.badge}
                            </span>
                          ) : null}
                        </Link>
                      </li>
                    );
                  })}
                </ul>

                <div className="my-2 h-px bg-stone-800" aria-hidden />
                <div className="flex items-center justify-between gap-3 px-3 py-1.5">
                  <span className="text-sm text-stone-400">{t("Language")}</span>
                  <LanguageButton />
                </div>
              </nav>

              <div className="space-y-1 border-t border-stone-800 p-2">
                <Link
                  href="/profile"
                  prefetch={false}
                  aria-current={pathname === "/profile" ? "page" : undefined}
                  onClick={() => close(false)}
                  className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-stone-300 transition outline-none hover:bg-white/[0.07] hover:text-white focus-visible:bg-white/[0.07] focus-visible:text-white"
                >
                  <User className="size-4 text-stone-400" aria-hidden />
                  {t("Profile")}
                </Link>
                <form action={logout}>
                  <button
                    type="submit"
                    className="flex w-full items-center justify-center gap-2 rounded-lg border border-stone-600 bg-transparent px-3 py-2 text-sm font-medium text-stone-100 transition outline-none hover:border-primary hover:bg-primary hover:text-primary-foreground focus-visible:ring-2 focus-visible:ring-white/40"
                  >
                    <LogOut className="size-4" aria-hidden />
                    {t("Sign out")}
                  </button>
                </form>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
