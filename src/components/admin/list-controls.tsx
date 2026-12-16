// Kontrole admin listi: sortiranje (padajući meni) i paginacija sa brojevima strana,
// prvom/poslednjom stranom i izborom broja stavki po strani. Sve radi preko URL-a.
import Link from "next/link";
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { DEFAULT_PAGE_SIZE, PAGE_SIZES, pageWindow, type ListQuery } from "@/lib/admin/list";
import { AutoSubmitSelect } from "@/components/catalog/auto-submit-select";
import { getT } from "@/lib/i18n/server";
import type { MessageKey } from "@/lib/i18n/translate";

/** Padajući meni za sortiranje. `hidden` su trenutni filteri koji ostaju posle promene. */
export async function SortSelect({
  action,
  value,
  options,
  hidden,
}: {
  action: string;
  value: string;
  options: readonly { value: string; label: MessageKey }[];
  hidden: ListQuery;
}) {
  const t = await getT();
  return (
    <form action={action} className="flex items-center gap-2 text-sm">
      {Object.entries(hidden).map(([key, v]) =>
        v === undefined || v === "" || key === "sort" || key === "page" ? null : (
          <input key={key} type="hidden" name={key} value={String(v)} />
        ),
      )}
      <label htmlFor="sort" className="whitespace-nowrap text-muted-foreground">
        {t("Sort by")}
      </label>
      <AutoSubmitSelect
        id="sort"
        name="sort"
        defaultValue={value}
        className="h-9 rounded-md border bg-card px-2 text-sm shadow-xs"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {t(option.label)}
          </option>
        ))}
      </AutoSubmitSelect>
      <noscript>
        <button type="submit" className="rounded-md border px-3 py-1.5">
          {t("Sort")}
        </button>
      </noscript>
    </form>
  );
}

/** Skrivena polja za GET forme (npr. pretragu), da pretraga ne izgubi filtere i sortiranje. */
export function HiddenFields({ values, omit = [] }: { values: ListQuery; omit?: string[] }) {
  return (
    <>
      {Object.entries(values).map(([key, v]) =>
        v === undefined || v === "" || key === "page" || omit.includes(key) ? null : (
          <input key={key} type="hidden" name={key} value={String(v)} />
        ),
      )}
    </>
  );
}

const cell = "inline-flex h-8 min-w-8 items-center justify-center rounded-md px-2 text-sm";

function PageLink({
  href,
  disabled,
  active,
  label,
  children,
}: {
  href: string;
  disabled?: boolean;
  active?: boolean;
  label: string;
  children: React.ReactNode;
}) {
  if (disabled) {
    return (
      <span className={cn(cell, "text-muted-foreground/50")} aria-hidden="true">
        {children}
      </span>
    );
  }
  return (
    <Link
      href={href}
      aria-label={label}
      aria-current={active ? "page" : undefined}
      className={cn(cell, active ? "bg-primary font-medium text-primary-foreground" : "hover:bg-accent")}
    >
      {children}
    </Link>
  );
}

/**
 * Paginacija: « ‹ 1 … 5 6 [7] 8 9 … 20 › » + "Showing 301–350 of 973" + izbor 25/50/100 po strani.
 * `href` pravi link sa trenutnim filterima i datim izmenama.
 */
export async function ListPagination({
  page,
  pageCount,
  pageSize,
  total,
  href,
}: {
  page: number;
  pageCount: number;
  pageSize: number;
  total: number;
  href: (changes: ListQuery) => string;
}) {
  if (total === 0) return null;
  const t = await getT();
  const from = Math.min(total, (page - 1) * pageSize + 1);
  const to = Math.min(total, page * pageSize);
  return (
    <nav aria-label={t("Pagination")} className="flex flex-col gap-3 text-sm sm:flex-row sm:items-center sm:justify-between">
      <span className="text-muted-foreground">
        {page > pageCount ? t("Page {page} is empty", { page }) : t("Showing {from}–{to} of {total}", { from, to, total })}
      </span>
      {pageCount > 1 && (
        <div className="flex flex-wrap items-center gap-1">
          <PageLink href={href({ page: 1 })} disabled={page <= 1} label={t("First page")}>
            <ChevronsLeft className="size-4" />
          </PageLink>
          <PageLink href={href({ page: page - 1 })} disabled={page <= 1} label={t("Previous page")}>
            <ChevronLeft className="size-4" />
          </PageLink>
          {pageWindow(page, pageCount).map((p, index) =>
            p === null ? (
              <span key={`gap-${index}`} className={cn(cell, "text-muted-foreground")}>
                …
              </span>
            ) : (
              <PageLink key={p} href={href({ page: p })} active={p === page} label={t("Page {page}", { page: p })}>
                {p}
              </PageLink>
            ),
          )}
          <PageLink href={href({ page: page + 1 })} disabled={page >= pageCount} label={t("Next page")}>
            <ChevronRight className="size-4" />
          </PageLink>
          <PageLink href={href({ page: pageCount })} disabled={page >= pageCount} label={t("Last page")}>
            <ChevronsRight className="size-4" />
          </PageLink>
        </div>
      )}
      <div className="flex items-center gap-1">
        <span className="mr-1 text-muted-foreground">{t("Per page")}</span>
        {PAGE_SIZES.map((size) => (
          <PageLink key={size} href={href({ size: size === DEFAULT_PAGE_SIZE ? undefined : size })} active={size === pageSize} label={t("{size} per page", { size })}>
            {size}
          </PageLink>
        ))}
      </div>
    </nav>
  );
}
