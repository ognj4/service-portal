"use client";
// Bulk upload: choose files (and optionally a table) → suggestion → edit and check → upload one by one.
import { useState, useTransition } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { DOCUMENT_ACCEPT, formatBytes } from "@/lib/storage/file-type";
import type { BulkRow, RowCheck } from "@/lib/documents/bulk";
import { useT } from "@/lib/i18n/client";
import { Sparkles } from "lucide-react";

type Upload = { state: "uploading" | "done" | "error"; documentId?: string; error?: string };

const cell = "h-8 w-full rounded-md border border-input bg-card px-2 text-sm outline-none focus-visible:border-ring";

async function sha256(file: File): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function BulkDocuments({
  types,
  prepare,
  check,
  upload,
}: {
  types: { id: string; name: string }[];
  prepare: (formData: FormData) => Promise<{ rows?: BulkRow[]; issues?: string[]; error?: string }>;
  check: (rows: BulkRow[]) => Promise<RowCheck[]>;
  upload: (formData: FormData) => Promise<{ documentId?: string; error?: string }>;
}) {
  const t = useT();
  const [files, setFiles] = useState<File[]>([]);
  const [table, setTable] = useState<File | null>(null);
  const [rows, setRows] = useState<BulkRow[]>([]);
  const [included, setIncluded] = useState<boolean[]>([]);
  const [checks, setChecks] = useState<RowCheck[] | null>(null);
  const [uploads, setUploads] = useState<Record<number, Upload>>({});
  const [notes, setNotes] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const reset = () => {
    setRows([]);
    setChecks(null);
    setUploads({});
    setNotes([]);
    setError(null);
  };

  const onPrepare = () =>
    startTransition(async () => {
      setError(null);
      setBusy(t("Reading files…"));
      try {
        const infos = await Promise.all(files.map(async (f) => ({ name: f.name, sha256: await sha256(f) })));
        const formData = new FormData();
        formData.set("files", JSON.stringify(infos));
        if (table) formData.set("table", table);
        const result = await prepare(formData);
        if (result.error) setError(result.error);
        setRows(result.rows ?? []);
        setIncluded((result.rows ?? []).map(() => true));
        setNotes(result.issues ?? []);
        setChecks(null);
        setUploads({});
      } finally {
        setBusy(null);
      }
    });

  const selected = rows.map((row, i) => ({ row, i })).filter(({ i }) => included[i] && uploads[i]?.state !== "done");

  const onCheck = () =>
    startTransition(async () => {
      setBusy("Checking…");
      try {
        const result = await check(selected.map((s) => s.row));
        const all: RowCheck[] = rows.map(() => ({ errors: [], warnings: [], targets: [] }));
        selected.forEach((s, k) => (all[s.i] = result[k]));
        setChecks(all);
      } finally {
        setBusy(null);
      }
    });

  const errorCount = checks ? selected.filter((s) => checks[s.i].errors.length > 0).length : 0;
  const canUpload = checks !== null && selected.length > 0 && errorCount === 0;

  const onUpload = () => {
    if (!window.confirm(`Upload ${selected.length} documents as drafts?`)) return;
    startTransition(async () => {
      let done = 0;
      for (const { row, i } of selected) {
        setBusy(`Uploading ${done + 1} of ${selected.length}…`);
        setUploads((u) => ({ ...u, [i]: { state: "uploading" } }));
        const file = files.find((f) => f.name === row.fileName)!;
        const formData = new FormData();
        formData.set("file", file);
        formData.set("row", JSON.stringify(row));
        try {
          const result = await upload(formData);
          setUploads((u) => ({ ...u, [i]: result.error ? { state: "error", error: result.error } : { state: "done", documentId: result.documentId } }));
        } catch {
          setUploads((u) => ({ ...u, [i]: { state: "error", error: "Upload failed. Try again." } }));
        }
        done++;
      }
      setBusy(null);
      setChecks(null);
    });
  };

  const update = (i: number, patch: Partial<BulkRow>) => {
    setRows((r) => r.map((row, k) => (k === i ? { ...row, ...patch } : row)));
    setChecks(null);
  };

  const doneCount = Object.values(uploads).filter((u) => u.state === "done").length;
  const failedCount = Object.values(uploads).filter((u) => u.state === "error").length;

  return (
    <div className="grid gap-4">
      <div className="grid gap-4 rounded-xl border p-5">
        <div className="grid gap-2">
          <Label htmlFor="bulk-files">{t("PDF or Word files (up to 50 MB each)")}</Label>
          <input
            id="bulk-files"
            type="file"
            multiple
            accept={DOCUMENT_ACCEPT}
            onChange={(event) => {
              setFiles([...(event.target.files ?? [])]);
              reset();
            }}
            className="text-sm file:mr-3 file:rounded-md file:border file:bg-card file:px-3 file:py-1.5 file:text-sm"
          />
          {files.length > 0 && (
            <p className="text-xs text-muted-foreground">
              {t.n(files.length, "{n} files")}, {formatBytes(files.reduce((sum, f) => sum + f.size, 0))}
            </p>
          )}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="bulk-table">{t("Table with data for the files (optional, .xlsx or .csv)")}</Label>
          <input
            id="bulk-table"
            type="file"
            accept=".xlsx,.csv"
            onChange={(event) => {
              setTable(event.target.files?.[0] ?? null);
              reset();
            }}
            className="text-sm file:mr-3 file:rounded-md file:border file:bg-card file:px-3 file:py-1.5 file:text-sm"
          />
        </div>
        <div>
          <Button type="button" onClick={onPrepare} disabled={files.length === 0 || !!busy}>
            <Sparkles aria-hidden />
            {t("Suggest data")}
          </Button>
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {t.raw(error)}
        </p>
      )}
      {notes.length > 0 && (
        <ul className="grid gap-1 rounded-xl border border-amber-500/50 p-4 text-sm">
          {notes.map((n, i) => (
            <li key={i}>{n}</li>
          ))}
        </ul>
      )}

      {rows.length > 0 && (
        <section className="grid gap-3">
          <p className="text-sm text-muted-foreground">
            {t("Products: article numbers separated by commas; \"052345 @ 2022+\" links only to that revision. Languages: codes such as \"en, sr\".")}
          </p>
          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full min-w-[960px] text-sm">
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th className="w-8 px-2 py-2" />
                  <th className="px-2 py-2 font-medium">{t("File")}</th>
                  <th className="px-2 py-2 font-medium">{t("Title")}</th>
                  <th className="w-44 px-2 py-2 font-medium">{t("Type")}</th>
                  <th className="w-24 px-2 py-2 font-medium">{t("Languages")}</th>
                  <th className="w-48 px-2 py-2 font-medium">{t("Products")}</th>
                  <th className="w-20 px-2 py-2 font-medium">{t("Version")}</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((row, i) => {
                  const result = checks?.[i];
                  const up = uploads[i];
                  const locked = up?.state === "done" || up?.state === "uploading";
                  const file = files.find((f) => f.name === row.fileName);
                  return (
                    <tr key={row.fileName} className={included[i] ? "" : "opacity-50"}>
                      <td className="px-2 py-2 align-top">
                        <input
                          type="checkbox"
                          aria-label={t("Include {name}", { name: row.fileName })}
                          checked={included[i]}
                          disabled={locked}
                          onChange={(e) => {
                            setIncluded((inc) => inc.map((v, k) => (k === i ? e.target.checked : v)));
                            setChecks(null);
                          }}
                        />
                      </td>
                      <td className="max-w-56 px-2 py-2 align-top">
                        <div className="break-all">{row.fileName}</div>
                        <div className="text-xs text-muted-foreground">{file ? formatBytes(file.size) : ""}</div>
                        {up?.state === "uploading" && <div className="text-xs text-muted-foreground">{t("Uploading…")}</div>}
                        {up?.state === "done" && (
                          <Link href={`/admin/documents/${up.documentId}`} className="text-xs text-green-700 hover:underline dark:text-green-400">
                            {t("Uploaded (draft) →")}
                          </Link>
                        )}
                        {up?.state === "error" && <div className="text-xs text-destructive">{up.error}</div>}
                      </td>
                      <td className="px-2 py-2 align-top">
                        <input className={cell} value={row.title} disabled={locked} maxLength={200} onChange={(e) => update(i, { title: e.target.value })} aria-label={t("Title")} />
                        {result && included[i] && <RowResult result={result} />}
                      </td>
                      <td className="px-2 py-2 align-top">
                        <select className={cell} value={row.typeId} disabled={locked} onChange={(e) => update(i, { typeId: e.target.value })} aria-label={t("Type")}>
                          <option value="">{t("Select…")}</option>
                          {types.map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-2 py-2 align-top">
                        <input className={cell} value={row.languages} disabled={locked} onChange={(e) => update(i, { languages: e.target.value })} aria-label={t("Languages")} />
                      </td>
                      <td className="px-2 py-2 align-top">
                        <input className={cell} value={row.products} disabled={locked} onChange={(e) => update(i, { products: e.target.value })} aria-label={t("Products")} />
                      </td>
                      <td className="px-2 py-2 align-top">
                        <input className={cell} value={row.versionLabel} disabled={locked} maxLength={50} onChange={(e) => update(i, { versionLabel: e.target.value })} aria-label={t("Version")} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" variant="outline" onClick={onCheck} disabled={!!busy || selected.length === 0}>
              {t("Check {files}", { files: t.n(selected.length, "{n} files") })}
            </Button>
            <Button type="button" onClick={onUpload} disabled={!!busy || !canUpload}>
              {t("Upload {documents}", { documents: t.n(selected.length, "{n} documents") })}
            </Button>
            {busy && <span className="text-sm text-muted-foreground">{busy}</span>}
            {!busy && checks && errorCount > 0 && (
              <span className="text-sm text-destructive">
                {t("Files with errors: {count}. Fix them or leave them out.", { count: errorCount })}
              </span>
            )}
            {!busy && !checks && selected.length > 0 && doneCount === 0 && (
              <span className="text-sm text-muted-foreground">{t("Check the files before uploading.")}</span>
            )}
            {!busy && doneCount > 0 && (
              <span className="text-sm">
                {t("Uploaded as drafts: {count}", { count: doneCount })}
                {failedCount > 0 && `, ${t("failed: {count}", { count: failedCount })}`}.{" "}
                <Link href="/admin/documents?status=DRAFT" className="text-primary hover:underline">
                  {t("Open drafts")}
                </Link>
              </span>
            )}
          </div>
        </section>
      )}
    </div>
  );
}

function RowResult({ result }: { result: RowCheck }) {
  const t = useT();
  return (
    <div className="mt-1 grid gap-0.5 text-xs">
      {result.errors.map((e, i) => (
        <span key={`e${i}`} className="text-destructive">
          {t.raw(e)}
        </span>
      ))}
      {result.warnings.map((w, i) => (
        <span key={`w${i}`} className="text-amber-700 dark:text-amber-400">
          {t.raw(w)}
        </span>
      ))}
      {result.targets.length > 0 && <span className="text-muted-foreground">{t("Links: {targets}", { targets: result.targets.join("; ") })}</span>}
    </div>
  );
}
