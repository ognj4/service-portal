"use client";
// Edit and Delete buttons in an admin list row. Delete asks for confirmation first; the server checks
// whether it may be deleted (e.g. a part that is in use) and returns an error shown below the buttons.
import { useState, useTransition } from "react";
import Link from "next/link";
import { Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/client";

export function RowActions({
  editHref,
  deleteAction,
  confirmText,
  label,
}: {
  /** No edit (e.g. a sent notification): Delete only. */
  editHref?: string;
  deleteAction: () => Promise<{ error?: string }>;
  confirmText: string;
  /** Item name for screen readers, e.g. "part 013501". */
  label: string;
}) {
  const t = useT();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="grid justify-items-end gap-1">
      <div className="flex gap-1">
        {editHref && (
          <Button variant="outline" size="sm" asChild>
            <Link href={editHref} aria-label={t("Edit {name}", { name: label })} title={t("Edit")}>
              <Pencil />
              {t("Edit")}
            </Link>
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="text-destructive hover:bg-destructive/10 hover:text-destructive"
          disabled={pending}
          aria-label={t("Delete {name}", { name: label })}
          title={t("Delete")}
          onClick={() => {
            if (!window.confirm(confirmText)) return;
            setError(null);
            startTransition(async () => {
              const result = await deleteAction();
              if (result.error) setError(result.error);
            });
          }}
        >
          <Trash2 />
          {pending ? t("Deleting…") : t("Delete")}
        </Button>
      </div>
      {error && (
        <p role="alert" className="max-w-64 text-right text-xs text-destructive">
          {t.raw(error)}
        </p>
      )}
    </div>
  );
}
