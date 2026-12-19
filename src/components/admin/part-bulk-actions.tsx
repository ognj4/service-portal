"use client";
// Bulk selection in the parts list: a checkbox in every row, "select all on page",
// then "all that match the filter" (on other pages too), and buttons for status, part category and delete.
import { createContext, useContext, useMemo, useState, useTransition } from "react";
import { Archive, CircleCheck, CircleSlash, ListTree, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { deleteParts, setPartsCategory, setPartsStatus, type PartBulkResult } from "@/app/[lang]/admin/parts/actions";
import type { PartAdminFilter } from "@/lib/parts/admin-filter";
import type { PartStatus } from "@/generated/prisma/enums";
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
  if (!value) throw new Error("Use inside PartBulkActions.");
  return value;
}

/** Value in the category picker that removes the category from parts. */
const NONE = "__none";

const checkboxClass = "size-4 cursor-pointer accent-primary align-middle";

/** The page passes a `key` with the filter and page number, so a new page or filter starts with an empty selection. */
export function PartBulkActions({
  pageIds,
  total,
  filter,
  categoryOptions,
  children,
}: {
  pageIds: string[];
  /** Number of parts that match the filter, across all pages. */
  total: number;
  filter: PartAdminFilter;
  /** Part categories with the full path; a part goes only into the last level (leaf). */
  categoryOptions: { id: string; label: string; leaf: boolean }[];
  children: React.ReactNode;
}) {
  const t = useT();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [allMatching, setAllMatching] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [pending, startTransition] = useTransition();
  const [categoryId, setCategoryId] = useState("");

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
  const clear = () => {
    setSelected(new Set());
    setAllMatching(false);
  };

  const run = (
    question: MessageKey,
    done: MessageKey,
    action: (target: Parameters<typeof deleteParts>[0]) => Promise<PartBulkResult>,
    vars: Record<string, string> = {},
  ) => {
    const what = allMatching
      ? t("all parts that match the filter ({count})", { count: total })
      : t("selected parts ({count})", { count });
    if (!window.confirm(t(question, { what, ...vars }))) return;
    setMessage(null);
    startTransition(async () => {
      const result = await action(allMatching ? { filter } : { ids: [...selected] });
      if (result.error) {
        setMessage({ text: t.raw(result.error), error: true });
        return;
      }
      const text = t(done, { count: result.changed ?? 0 });
      setMessage({
        text: result.skipped
          ? `${text} ${t("Not deleted because devices use them: {count}. Archive these instead.", { count: result.skipped })}`
          : text,
        error: Boolean(result.skipped),
      });
      clear();
    });
  };

  const status = (value: PartStatus, question: MessageKey, done: MessageKey) =>
    run(question, done, (target) => setPartsStatus(target, value));

  const setCategory = () => {
    if (!categoryId) return;
    if (categoryId === NONE) {
      run("Remove the category from {what}?", "Category removed: {count}.", (target) => setPartsCategory(target, null));
      return;
    }
    const category = categoryOptions.find((o) => o.id === categoryId)?.label ?? "";
    run("Put {what} in the category {category}?", "Category set: {count}.", (target) => setPartsCategory(target, categoryId), { category });
  };

  return (
    <SelectionContext.Provider value={selection}>
      {(count > 0 || message) && (
        <div className="sticky top-2 z-10 grid gap-2 rounded-xl border bg-background p-3 shadow-sm" aria-live="polite">
          {count > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-2 text-sm font-medium">{t("Selected: {count}", { count })}</span>
              <Button size="sm" variant="outline" disabled={pending} onClick={() => status("ACTIVE", "Mark {what} as active?", "Marked as active: {count}.")}>
                <CircleCheck />
                {t("Active")}
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={pending}
                onClick={() => status("DISCONTINUED", "Mark {what} as discontinued?", "Marked as discontinued: {count}.")}
              >
                <CircleSlash />
                {t("Discontinued")}
              </Button>
              <Button size="sm" variant="outline" disabled={pending} onClick={() => status("ARCHIVED", "Archive {what}?", "Archived: {count}.")}>
                <Archive />
                {t("Archive")}
              </Button>
              <span className="flex items-center gap-1">
                <label htmlFor="bulk-category" className="sr-only">
                  {t("Part category")}
                </label>
                <select
                  id="bulk-category"
                  value={categoryId}
                  onChange={(event) => setCategoryId(event.target.value)}
                  disabled={pending}
                  className="h-8 max-w-72 rounded-md border border-input bg-background px-2 text-sm"
                >
                  <option value="">{t("Part category…")}</option>
                  <option value={NONE}>{t("No category")}</option>
                  {categoryOptions.map((option) => (
                    <option key={option.id} value={option.id} disabled={!option.leaf}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <Button size="sm" variant="outline" disabled={pending || !categoryId} onClick={setCategory}>
                  <ListTree />
                  {t("Set category")}
                </Button>
              </span>
              <Button
                size="sm"
                variant="outline"
                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                disabled={pending}
                onClick={() => run("Delete {what} permanently? Parts that devices use are skipped. This cannot be undone.", "Deleted: {count}.", deleteParts)}
              >
                <Trash2 />
                {t("Delete")}
              </Button>
              <Button size="sm" variant="ghost" disabled={pending} onClick={clear}>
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
                {t("Select all {count} parts that match the filter", { count: total })}
              </button>
            </p>
          )}
          {allMatching && (
            <p className="text-sm text-muted-foreground">{t("All {count} parts that match the filter are selected, on all pages.", { count: total })}</p>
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

export function SelectPagePartsCheckbox() {
  const t = useT();
  const { pageIds, selected, allMatching, togglePage } = useSelection();
  const checked = allMatching || (pageIds.length > 0 && pageIds.every((id) => selected.has(id)));
  const some = !checked && pageIds.some((id) => selected.has(id));
  return (
    <input
      type="checkbox"
      className={checkboxClass}
      aria-label={t("Select all parts on this page")}
      checked={checked}
      ref={(el) => {
        if (el) el.indeterminate = some;
      }}
      onChange={(event) => togglePage(event.target.checked)}
    />
  );
}

export function SelectPartCheckbox({ id, label }: { id: string; label: string }) {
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
