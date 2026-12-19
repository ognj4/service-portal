"use client";
// Admin panel menu.
// From md width up: a column of links to the left of the content (the current section is highlighted).
// Below md (phones): an "Admin menu" button with the current section's name opens a side panel
// with all sections, in the same style as the side menu in the header. This way the menu never
// stretches sideways or breaks names over several lines.
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BadgeCheck,
  Bell,
  ChevronDown,
  Cog,
  ListTree,
  FileText,
  FolderTree,
  LayoutDashboard,
  Menu,
  MessageSquare,
  Newspaper,
  Package,
  Phone,
  Store,
  Tag,
  Upload,
  Users,
  Wrench,
  X,
} from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { stripLocalePrefix } from "@/lib/i18n/config";
import type { MessageKey } from "@/lib/i18n/translate";
import { cn } from "@/lib/utils";

type AdminLink = {
  href: string;
  label: MessageKey;
  icon: ReactNode;
  /** Other paths that belong to the same section (e.g. document types are part of Documents). */
  also?: string[];
};

const LINKS: AdminLink[] = [
  { href: "/admin", label: "Dashboard", icon: <LayoutDashboard /> },
  { href: "/admin/brands", label: "Brands", icon: <Tag /> },
  { href: "/admin/categories", label: "Categories", icon: <FolderTree />, also: ["/admin/specifications"] },
  { href: "/admin/products", label: "Products", icon: <Package />, also: ["/admin/images"] },
  { href: "/admin/documents", label: "Documents", icon: <FileText />, also: ["/admin/document-types"] },
  { href: "/admin/service-info", label: "Service info", icon: <Wrench /> },
  { href: "/admin/notifications", label: "Notifications", icon: <Bell /> },
  { href: "/admin/slides", label: "News and home", icon: <Newspaper /> },
  { href: "/admin/parts", label: "Parts", icon: <Cog /> },
  { href: "/admin/part-categories", label: "Part categories", icon: <ListTree /> },
  { href: "/admin/webshops", label: "Webshops", icon: <Store /> },
  { href: "/admin/support-phones", label: "Support phones", icon: <Phone /> },
  { href: "/admin/import", label: "Import", icon: <Upload /> },
  { href: "/admin/data-quality", label: "Data quality", icon: <BadgeCheck /> },
  { href: "/admin/feedback", label: "Feedback", icon: <MessageSquare /> },
  { href: "/admin/users", label: "Users", icon: <Users /> },
];

/** Sections a technician sees (only their own posts). */
const CONTRIBUTOR_LINKS = new Set(["/admin/service-info", "/admin/documents", "/admin/notifications"]);

const DESKTOP_QUERY = "(min-width: 48rem)"; // Tailwind md

const under = (pathname: string, path: string) => pathname === path || pathname.startsWith(`${path}/`);

/** Section a path belongs to. The dashboard only for exactly /admin. */
function activeHref(pathname: string, links: AdminLink[]): string | null {
  if (pathname === "/admin") return "/admin";
  const link = links.find(
    (l) => l.href !== "/admin" && (under(pathname, l.href) || l.also?.some((path) => under(pathname, path))),
  );
  return link?.href ?? null;
}

/** `limited`: a technician, sees only the sections of their own posts. */
export function AdminNav({ limited = false }: { limited?: boolean }) {
  const t = useT();
  const pathname = stripLocalePrefix(usePathname());
  const links = limited ? LINKS.filter((l) => CONTRIBUTOR_LINKS.has(l.href)).map((l) => ({ ...l, also: undefined })) : LINKS;
  const active = activeHref(pathname, links);
  const current = links.find((l) => l.href === active);
  const heading = limited ? t("My posts") : t("Admin");

  return (
    <>
      {/* Wide screen: column on the left */}
      <nav className="hidden md:flex md:flex-col md:gap-1" aria-label={heading}>
        <p className="px-3 pb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">{heading}</p>
        {links.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            aria-current={link.href === active ? "page" : undefined}
            className={cn(
              "flex items-center gap-2.5 rounded-md px-3 py-2 text-sm hover:bg-accent hover:text-accent-foreground [&>svg]:size-4 [&>svg]:shrink-0",
              link.href === active
                ? "bg-accent font-medium text-accent-foreground [&>svg]:text-primary"
                : "[&>svg]:text-muted-foreground",
            )}
          >
            {link.icon}
            <span className="min-w-0 truncate">{t(link.label)}</span>
          </Link>
        ))}
      </nav>

      {/* Phone: button and side panel */}
      <MobileAdminNav links={links} heading={heading} menuLabel={limited ? heading : t("Admin menu")} active={active} currentLabel={current ? t(current.label) : null} />
    </>
  );
}

function MobileAdminNav({
  links,
  heading,
  menuLabel,
  active,
  currentLabel,
}: {
  links: AdminLink[];
  heading: string;
  menuLabel: string;
  active: string | null;
  currentLabel: string | null;
}) {
  const t = useT();
  const id = useId();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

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

    // Esc closes the panel, Tab stays inside the panel.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        event.preventDefault();
        close();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current?.contains(document.activeElement)) return;
      const focusable = Array.from(panelRef.current.querySelectorAll<HTMLElement>("a[href], button:not([disabled])"));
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

    // When the window gets wide enough, the menu is a left column again, so the panel closes.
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

  return (
    <div className="md:hidden">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? `${id}-panel` : undefined}
        onClick={() => setOpen(true)}
        className="flex w-full items-center gap-3 rounded-xl border bg-card px-3 py-2.5 text-left text-sm shadow-xs transition outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50"
      >
        <Menu className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <span className="min-w-0 flex-1 truncate">
          <span className="font-medium">{menuLabel}</span>
          {currentLabel && <span className="text-muted-foreground"> · {currentLabel}</span>}
        </span>
        <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </button>

      {open &&
        createPortal(
          <div className="fixed inset-0 z-50 md:hidden">
            <div className="absolute inset-0 bg-black/60 animate-in fade-in-0 duration-200" aria-hidden onClick={() => close()} />
            <div
              ref={panelRef}
              id={`${id}-panel`}
              role="dialog"
              aria-modal="true"
              aria-label={menuLabel}
              className="surface-dark absolute inset-y-0 left-0 flex w-80 max-w-[85vw] flex-col border-r border-stone-800 shadow-2xl shadow-black/50 animate-in slide-in-from-left duration-200"
            >
              <div className="flex items-center gap-3 border-b border-stone-800 px-4 py-3">
                <span className="flex-1 text-xs font-medium uppercase tracking-wide text-stone-400">{heading}</span>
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

              <nav aria-label={heading} className="flex-1 overflow-y-auto p-2">
                <ul className="space-y-0.5">
                  {links.map((link) => {
                    const isActive = link.href === active;
                    return (
                      <li key={link.href}>
                        <Link
                          href={link.href}
                          aria-current={isActive ? "page" : undefined}
                          onClick={() => close(false)}
                          className={cn(
                            "relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition outline-none [&>svg]:size-4 [&>svg]:shrink-0",
                            "hover:bg-white/[0.07] hover:text-white focus-visible:bg-white/[0.07] focus-visible:text-white",
                            isActive
                              ? "bg-white/[0.07] font-medium text-white [&>svg]:text-primary"
                              : "text-stone-300 [&>svg]:text-stone-400",
                          )}
                        >
                          {isActive && <span className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-primary" aria-hidden />}
                          {link.icon}
                          <span className="flex-1">{t(link.label)}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </nav>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
