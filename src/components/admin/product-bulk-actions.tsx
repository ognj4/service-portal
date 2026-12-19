"use client";
// Bulk selection in the device list: a checkbox in every row, "select all on page",
// then "all that match the filter" (on other pages too), and buttons for changing the status.
import { createContext, useContext, useMemo, useState, useTransition } from "react";
import { Archive, EyeOff, Send, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { setProductsStatus } from "@/app/[lang]/admin/products/actions";
import type { ProductListFilter } from "@/lib/catalog/product-filter";
import type { PublishStatus } from "@/generated/prisma/enums";
import { useT } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n/translate";

type Selection = {
  pageIds: string[];
  selected: Set<string>;
  allMatching: boolean;
  toggle: (id: string, on: boolean) => void;
  togglePage: (on: boolean) => void;
};

const SelectionContext = createContext<Selection | null>(null);

function useSelection(): Selection {
  const value = useContext(SelectionContext);
  if (!value) throw new Error("Use inside ProductBulkActions.");
  return value;
}

const checkboxClass = "size-4 cursor-pointer accent-primary align-middle";

/** The page passes a `key` with the filter and page number, so a new page or filter starts with an empty selection. */
export function ProductBulkActions({
  pageIds,
  total,
  filter,
  children,
}: {
  pageIds: string[];
  /** Number of devices that match the filter, across all pages. */
  total: number;
  filter: ProductListFilter;
  children: React.ReactNode;
}) {
  const t = useT();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [allMatching, setAllMatching] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [pending, startTransition] = useTransition();

  const selection = useMemo<Selection>(
    () => ({
      pageIds,
      selected,
      allMatching,
      toggle: (id, on) => {
        setAllMatching(false);
        setSelected((prev) => {
          const next = new Set(prev);
          if (on) next.add(id);
          else next.delete(id);
          return next;
        });
      },
      togglePage: (on) => {
        setAllMatching(false);
        setSelected(on ? new Set(pageIds) : new Set());
      },
    }),
    [pageIds, selected, allMatching],
  );

  const count = allMatching ? total : selected.size;
  const wholePageSelected = pageIds.length > 0 && pageIds.every((id) => selected.has(id));

  const run = (status: PublishStatus, question: MessageKey, done: MessageKey) => {
    const what = allMatching
      ? t("all products that match the filter ({count})", { count: total })
      : t("selected products ({count})", { count });
    if (!window.confirm(t(question, { what }))) return;
    setMessage(null);
    startTransition(async () => {
      const result = await setProductsStatus(allMatching ? { filter } : { ids: [...selected] }, status);
      if (result.error) {
        setMessage({ text: t.raw(result.error), error: true });
        return;
      }
      const changed = result.changed ?? 0;
      setMessage({ text: t(done, { count: changed }) });
      setSelected(new Set());
      setAllMatching(false);
    });
  };

  return (
    <SelectionContext.Provider value={selection}>
      {(count > 0 || message) && (
        <div className="sticky top-2 z-10 grid gap-2 rounded-xl border bg-background p-3 shadow-sm" aria-live="polite">
          {count > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-2 text-sm font-medium">{t("Selected: {count}", { count })}</span>
              <Button size="sm" disabled={pending} onClick={() => run("PUBLISHED", "Publish {what}?", "Published: {count}.")}>
                <Send />
                {t("Publish")}
              </Button>
              <Button size="sm" variant="outline" disabled={pending} onClick={() => run("DRAFT", "Unpublish {what}?", "Unpublished: {count}.")}>
                <EyeOff />
                {t("Unpublish")}
              </Button>
              <Button size="sm" variant="outline" disabled={pending} onClick={() => run("ARCHIVED", "Archive {what}?", "Archived: {count}.")}>
                <Archive />
                {t("Archive")}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={pending}
                onClick={() => {
                  setSelected(new Set());
                  setAllMatching(false);
                }}
              >
                <X />
                {t("Clear")}
              </Button>
              {pending && <span className="text-sm text-muted-foreground">{t("Saving…")}</span>}
            </div>
          )}
          {wholePageSelected && !allMatching && total > pageIds.length && (
            <p className="text-sm text-muted-foreground">
              {t("All {count} on this page are selected.", { count: pageIds.length })}{" "}
              <button type="button" className="font-medium text-foreground underline" onClick={() => setAllMatching(true)}>
                {t("Select all {count} products that match the filter", { count: total })}
              </button>
            </p>
          )}
          {allMatching && (
            <p className="text-sm text-muted-foreground">{t("All {count} products that match the filter are selected, on all pages.", { count: total })}</p>
          )}
          {message && (
            <p role={message.error ? "alert" : "status"} className={message.error ? "text-sm text-destructive" : "text-sm"}>
              {message.text}
            </p>
          )}
        </div>
      )}
      {children}
    </SelectionContext.Provider>
  );
}

export function SelectPageCheckbox() {
  const t = useT();
  const { pageIds, selected, allMatching, togglePage } = useSelection();
  const checked = allMatching || (pageIds.length > 0 && pageIds.every((id) => selected.has(id)));
  const some = !checked && pageIds.some((id) => selected.has(id));
  return (
    <input
      type="checkbox"
      className={checkboxClass}
      aria-label={t("Select all products on this page")}
      checked={checked}
      ref={(el) => {
        if (el) el.indeterminate = some;
      }}
      onChange={(event) => togglePage(event.target.checked)}
    />
  );
}

export function SelectRowCheckbox({ id, label }: { id: string; label: string }) {
  const t = useT();
  const { selected, allMatching, toggle } = useSelection();
  return (
    <input
      type="checkbox"
      className={checkboxClass}
      aria-label={t("Select {name}", { name: label })}
      checked={allMatching || selected.has(id)}
      onChange={(event) => toggle(id, event.target.checked)}
    />
  );
}
