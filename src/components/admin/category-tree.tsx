"use client";
// Category tree of one brand in the admin (also the part category tree). Categories with subcategories
// collapse and expand on click; at first only the top-level categories are shown.
import { useState } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { MoveButtons } from "@/components/admin/move-buttons";
import { RecordStatusBadge } from "@/components/admin/record-status-badge";
import { useT } from "@/lib/i18n/client";
import type { PluralKey } from "@/lib/i18n/translate";

export type CategoryTreeRow = {
  id: string;
  parentId: string | null;
  name: string;
  /** Category URL; without it (part categories) the column is hidden. */
  slug?: string;
  depth: number;
  status: "ACTIVE" | "ARCHIVED";
  childCount: number;
  /** Number of devices (device categories) or parts (part categories). */
  productCount: number;
  moveUp?: () => Promise<void>;
  moveDown?: () => Promise<void>;
};

export function CategoryTree({
  brandName,
  brandArchived,
  newCategoryHref,
  rows,
  basePath = "/admin/categories",
  countKey = "{n} devices",
}: {
  brandName: string;
  brandArchived: boolean;
  newCategoryHref: string;
  rows: CategoryTreeRow[];
  /** Admin URL of categories: <basePath>/<id> and <basePath>/<id>/new. */
  basePath?: string;
  countKey?: PluralKey;
}) {
  const showSlug = rows.some((r) => r.slug !== undefined);
  const t = useT();
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [brandOpen, setBrandOpen] = useState(true);
  const parentOf = new Map(rows.map((r) => [r.id, r.parentId]));
  const withChildren = rows.filter((r) => r.childCount > 0).map((r) => r.id);

  // A row is visible when all its parents are expanded.
  const isVisible = (row: CategoryTreeRow) => {
    let parent = row.parentId;
    while (parent) {
      if (!expanded.has(parent)) return false;
      parent = parentOf.get(parent) ?? null;
    }
    return true;
  };
  const toggle = (id: string) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <section className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => setBrandOpen((open) => !open)}
          aria-expanded={brandOpen}
          className="flex items-center gap-2 rounded-md px-1 py-0.5 hover:bg-accent"
        >
          <ChevronRight
            className={cn(
              "size-5 transition-transform",
              brandOpen && "rotate-90",
            )}
          />
          <h2 className="text-lg font-semibold">{brandName}</h2>
          {brandArchived && <RecordStatusBadge status="ARCHIVED" />}
          {!brandOpen && (
            <span className="text-sm text-muted-foreground">
              ({t("Categories: {count}", { count: rows.length })})
            </span>
          )}
        </button>
        <Button variant="outline" size="sm" asChild>
          <Link href={newCategoryHref}>{t("+ Category")}</Link>
        </Button>
      </div>
      {brandOpen && rows.length === 0 && (
        <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">
          {t("No categories for {brand} yet.", { brand: brandName })}
        </p>
      )}
      {brandOpen && rows.length > 0 && (
        <>
          {withChildren.length > 1 && (
            <div className="flex gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setExpanded(new Set(withChildren))}
              >
                {t("Expand all")}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setExpanded(new Set())}
              >
                {t("Collapse all")}
              </Button>
            </div>
          )}
          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">{t("Name")}</th>
                  {showSlug && <th className="px-4 py-3 font-medium">{t("Address")}</th>}
                  <th className="px-4 py-3 font-medium">{t("Order")}</th>
                  <th className="px-4 py-3 font-medium">{t("Status")}</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.filter(isVisible).map((row) => {
                  const open = expanded.has(row.id);
                  return (
                    <tr
                      key={row.id}
                      className={cn(
                        row.status === "ARCHIVED" && "text-muted-foreground",
                        row.childCount > 0 &&
                          "cursor-pointer hover:bg-muted/30",
                      )}
                      // A click anywhere in the row (except links and buttons) opens or closes only that category.
                      onClick={(event) => {
                        if (
                          row.childCount > 0 &&
                          !(event.target as HTMLElement).closest(
                            "a, button, form",
                          )
                        )
                          toggle(row.id);
                      }}
                    >
                      <td className="px-4 py-2">
                        <div
                          className="flex items-center gap-1"
                          style={{ paddingLeft: `${row.depth * 1.5}rem` }}
                        >
                          {row.childCount > 0 ? (
                            <button
                              type="button"
                              onClick={() => toggle(row.id)}
                              aria-expanded={open}
                              aria-label={open ? t("Collapse {name}", { name: row.name }) : t("Expand {name}", { name: row.name })}
                              className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                            >
                              <ChevronRight
                                className={cn(
                                  "size-4 transition-transform",
                                  open && "rotate-90",
                                )}
                              />
                            </button>
                          ) : (
                            <span className="w-6" aria-hidden />
                          )}
                          <Link
                            href={`${basePath}/${row.id}`}
                            className={
                              row.depth === 0
                                ? "font-semibold hover:underline"
                                : "hover:underline"
                            }
                          >
                            {row.name}
                          </Link>
                          {row.childCount > 0 && (
                            <button
                              type="button"
                              onClick={() => toggle(row.id)}
                              className="rounded px-1.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
                            >
                              {open ? t("hide") : t("Subcategories: {count}", { count: row.childCount })}
                            </button>
                          )}
                          {row.productCount > 0 && (
                            <span className="text-xs text-muted-foreground">
                              · {t.n(row.productCount, countKey)}
                            </span>
                          )}
                        </div>
                      </td>
                      {showSlug && (
                        <td className="px-4 py-2 font-mono text-xs">
                          {row.slug}
                        </td>
                      )}
                      <td className="px-4 py-2">
                        <MoveButtons
                          up={row.moveUp}
                          down={row.moveDown}
                          label={row.name}
                        />
                      </td>
                      <td className="px-4 py-2">
                        <RecordStatusBadge status={row.status} />
                      </td>
                      <td className="px-4 py-2 text-right">
                        <Link
                          href={`${basePath}/${row.id}/new`}
                          className="text-xs whitespace-nowrap text-muted-foreground hover:text-foreground hover:underline"
                        >
                          {t("+ Subcategory")}
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
