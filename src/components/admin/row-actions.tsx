"use client";
// Dugmad Edit i Delete u redu admin liste. Delete prvo pita za potvrdu; server sam proverava
// da li sme da se obriše (npr. deo koji se koristi) i vraća grešku koja se prikaže ispod dugmadi.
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
  /** Bez izmene (npr. poslato obaveštenje): samo Delete. */
  editHref?: string;
  deleteAction: () => Promise<{ error?: string }>;
  confirmText: string;
  /** Naziv stavke za čitače ekrana, npr. "part 013501". */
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
