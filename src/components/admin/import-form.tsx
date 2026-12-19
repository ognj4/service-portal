"use client";
// Import form: choose a file → "Check file" (preview) → "Import" (confirm).
// The file is kept in component state and sent for both preview and import; the form doesn't reset.
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import type { ImportState } from "@/app/[lang]/admin/import/actions";
import type { ImportPreview } from "@/lib/import/import";
import { useT } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n/translate";

const KIND_LABELS: Record<string, MessageKey> = {
  brands: "Brands",
  categories: "Categories",
  products: "Products",
  parts: "Spare parts",
  productParts: "Product parts lists",
  webshopCodes: "Webshop codes",
};

const ACTION_LABELS = { create: "New", update: "Update", delete: "Remove" } as const satisfies Record<string, MessageKey>;

export function ImportForm({
  check,
  run,
  replaceLabel = "Replace whole parts lists",
  replaceHelp = "For each product in the Product parts sheet, rows that are not in the file are removed and the order follows the file. Without this, rows are only added or updated.",
}: {
  check: (formData: FormData) => Promise<ImportState>;
  run: (formData: FormData) => Promise<ImportState>;
  replaceLabel?: MessageKey;
  replaceHelp?: MessageKey;
}) {
  const t = useT();
  const [file, setFile] = useState<File | null>(null);
  const [replaceLists, setReplaceLists] = useState(false);
  const [state, setState] = useState<ImportState>({});
  const [inputKey, setInputKey] = useState(0);
  const [pending, startTransition] = useTransition();

  const send = (action: typeof check, sha256?: string) => {
    if (!file) return;
    const formData = new FormData();
    formData.set("file", file);
    if (replaceLists) formData.set("replaceLists", "on");
    if (sha256) formData.set("sha256", sha256);
    startTransition(async () => {
      const result = await action(formData);
      setState(result);
      if (result.applied) {
        setFile(null);
        setInputKey((k) => k + 1);
      }
    });
  };

  const preview = state.applied ? undefined : state.preview;

  return (
    <div className="grid gap-4">
      <div className="grid gap-4 rounded-xl border p-5">
        <div className="grid gap-2">
          <Label htmlFor="import-file">{t("File (.xlsx or .csv, up to 10 MB)")}</Label>
          <input
            key={inputKey}
            id="import-file"
            type="file"
            accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={(event) => {
              setFile(event.target.files?.[0] ?? null);
              setState({});
            }}
            className="text-sm file:mr-3 file:rounded-md file:border file:bg-card file:px-3 file:py-1.5 file:text-sm"
          />
        </div>
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-0.5"
            checked={replaceLists}
            onChange={(event) => {
              setReplaceLists(event.target.checked);
              setState((s) => (s.applied ? s : {}));
            }}
          />
          <span>
            {t(replaceLabel)}
            <span className="block text-muted-foreground">{t(replaceHelp)}</span>
          </span>
        </label>
        <div>
          <Button type="button" onClick={() => send(check)} disabled={!file || pending}>
            {pending && !preview ? t("Checking…") : t("Check file")}
          </Button>
        </div>
      </div>

      {state.error && (
        <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {t.raw(state.error)}
        </p>
      )}
      {state.applied && state.message && (
        <p role="status" className="rounded-md border border-green-600/40 bg-green-600/10 px-3 py-2 text-sm text-green-800 dark:text-green-300">
          {t.raw(state.message)}
        </p>
      )}
      {state.applied && state.preview && <SheetTable preview={state.preview} />}

      {preview && (
        <PreviewView
          preview={preview}
          pending={pending}
          onImport={() => {
            if (window.confirm(t("Import {count} changes from {file}?", { count: preview.totalChanges, file: preview.fileName }))) send(run, preview.sha256);
          }}
        />
      )}
    </div>
  );
}

function SheetTable({ preview }: { preview: ImportPreview }) {
  const t = useT();
  if (preview.sheets.length === 0) return null;
  return (
    <div className="overflow-x-auto rounded-xl border">
      <table className="w-full text-sm">
        <thead className="bg-muted/50 text-left">
          <tr>
            <th className="px-3 py-2 font-medium">{t("Sheet")}</th>
            <th className="px-3 py-2 font-medium">{t("Data")}</th>
            <th className="px-3 py-2 text-right font-medium">{t("Rows")}</th>
            <th className="px-3 py-2 text-right font-medium">{t("New")}</th>
            <th className="px-3 py-2 text-right font-medium">{t("Updated")}</th>
            <th className="px-3 py-2 text-right font-medium">{t("Unchanged")}</th>
            <th className="px-3 py-2 text-right font-medium">{t("Removed")}</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {preview.sheets.map((s) => (
            <tr key={s.sheet}>
              <td className="px-3 py-2">{s.sheet}</td>
              <td className="px-3 py-2 text-muted-foreground">{KIND_LABELS[s.kind] ? t(KIND_LABELS[s.kind]) : s.kind}</td>
              <td className="px-3 py-2 text-right">{s.rows}</td>
              <td className="px-3 py-2 text-right">{s.create}</td>
              <td className="px-3 py-2 text-right">{s.update}</td>
              <td className="px-3 py-2 text-right">{s.unchanged}</td>
              <td className="px-3 py-2 text-right">{s.delete}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PreviewView({ preview, pending, onImport }: { preview: ImportPreview; pending: boolean; onImport: () => void }) {
  const t = useT();
  const errors = preview.issues.filter((i) => i.level === "error");
  const warnings = preview.issues.filter((i) => i.level === "warning");
  const where = (i: { sheet: string; row: number | null }) => [i.sheet, i.row ? t("row {row}", { row: i.row }) : ""].filter(Boolean).join(", ");

  return (
    <section className="grid gap-4">
      <h2 className="text-lg font-semibold">{t("Preview: {file}", { file: preview.fileName })}</h2>
      <SheetTable preview={preview} />

      {errors.length > 0 && (
        <div className="grid gap-2 rounded-xl border border-destructive/40 p-4">
          <p className="font-medium text-destructive">
            {t("Errors: {count}. Fix the file and check it again; nothing will be imported.", { count: errors.length })}
          </p>
          <IssueList items={errors} where={where} />
        </div>
      )}
      {warnings.length > 0 && (
        <div className="grid gap-2 rounded-xl border border-amber-500/50 p-4">
          <p className="font-medium text-amber-700 dark:text-amber-400">
            {t("Warnings: {count}", { count: warnings.length })}
          </p>
          <IssueList items={warnings} where={where} />
        </div>
      )}
      {preview.totalIssues > preview.issues.length && (
        <p className="text-sm text-muted-foreground">{t("Showing the first {shown} of {total} messages.", { shown: preview.issues.length, total: preview.totalIssues })}</p>
      )}

      {preview.totalChanges === 0 ? (
        errors.length === 0 && <p className="text-sm text-muted-foreground">{t("No changes: the portal already has this data.")}</p>
      ) : (
        <div className="grid gap-2">
          <h3 className="font-medium">{t("Changes ({count})", { count: preview.totalChanges })}</h3>
          <ul className="max-h-96 divide-y overflow-y-auto rounded-xl border text-sm">
            {preview.changes.map((c, i) => (
              <li key={i} className="flex gap-3 px-3 py-1.5">
                <span
                  className={
                    c.action === "delete"
                      ? "w-16 shrink-0 text-destructive"
                      : c.action === "create"
                        ? "w-16 shrink-0 text-green-700 dark:text-green-400"
                        : "w-16 shrink-0 text-muted-foreground"
                  }
                >
                  {t(ACTION_LABELS[c.action])}
                </span>
                <span className="min-w-0 flex-1">{t.raw(c.text)}</span>
                <span className="shrink-0 text-muted-foreground">{where(c)}</span>
              </li>
            ))}
          </ul>
          {preview.totalChanges > preview.changes.length && (
            <p className="text-sm text-muted-foreground">{t("Showing the first {shown} of {total} changes.", { shown: preview.changes.length, total: preview.totalChanges })}</p>
          )}
        </div>
      )}

      {preview.canApply && (
        <div>
          <Button type="button" onClick={onImport} disabled={pending}>
            {pending ? t("Importing…") : t("Import {count} changes", { count: preview.totalChanges })}
          </Button>
        </div>
      )}
    </section>
  );
}

function IssueList({ items, where }: { items: { sheet: string; row: number | null; message: string }[]; where: (i: { sheet: string; row: number | null }) => string }) {
  const t = useT();
  return (
    <ul className="grid max-h-72 gap-1 overflow-y-auto text-sm">
      {items.map((item, i) => (
        <li key={i}>
          {where(item) && <span className="text-muted-foreground">{where(item)}: </span>}
          {t.raw(item.message)}
        </li>
      ))}
    </ul>
  );
}
