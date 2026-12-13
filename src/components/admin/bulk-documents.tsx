"use client";
// Masovni upload: izbor fajlova (i po želji tabele) → predlog → izmene i provera → upload jedan po jedan.
import { useState, useTransition } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { DOCUMENT_ACCEPT, formatBytes } from "@/lib/storage/file-type";
import type { BulkRow, RowCheck } from "@/lib/documents/bulk";

type Upload = { state: "uploading" | "done" | "error"; documentId?: string; error?: string };

const cell = "h-8 w-full rounded-md border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring";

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
      setBusy("Reading files…");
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
          <Label htmlFor="bulk-files">PDF or Word files (up to 50 MB each)</Label>
          <input
            id="bulk-files"
            type="file"
            multiple
            accept={DOCUMENT_ACCEPT}
            onChange={(event) => {
              setFiles([...(event.target.files ?? [])]);
              reset();
            }}
            className="text-sm file:mr-3 file:rounded-md file:border file:bg-background file:px-3 file:py-1.5 file:text-sm"
          />
          {files.length > 0 && (
            <p className="text-xs text-muted-foreground">
              {files.length} files, {formatBytes(files.reduce((sum, f) => sum + f.size, 0))}
            </p>
          )}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="bulk-table">Table with data for the files (optional, .xlsx or .csv)</Label>
          <input
            id="bulk-table"
            type="file"
            accept=".xlsx,.csv"
            onChange={(event) => {
              setTable(event.target.files?.[0] ?? null);
              reset();
            }}
            className="text-sm file:mr-3 file:rounded-md file:border file:bg-background file:px-3 file:py-1.5 file:text-sm"
          />
        </div>
        <div>
          <Button type="button" onClick={onPrepare} disabled={files.length === 0 || !!busy}>
            Suggest data
          </Button>
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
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
            Products: article numbers separated by commas; &quot;052345 @ 2022+&quot; links only to that revision. Languages:
            codes such as &quot;en, sr&quot;.
          </p>
          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full min-w-[960px] text-sm">
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th className="w-8 px-2 py-2" />
                  <th className="px-2 py-2 font-medium">File</th>
                  <th className="px-2 py-2 font-medium">Title</th>
                  <th className="w-44 px-2 py-2 font-medium">Type</th>
                  <th className="w-24 px-2 py-2 font-medium">Languages</th>
                  <th className="w-48 px-2 py-2 font-medium">Products</th>
                  <th className="w-20 px-2 py-2 font-medium">Version</th>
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
                          aria-label={`Include ${row.fileName}`}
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
                        {up?.state === "uploading" && <div className="text-xs text-muted-foreground">Uploading…</div>}
                        {up?.state === "done" && (
                          <Link href={`/admin/documents/${up.documentId}`} className="text-xs text-green-700 hover:underline dark:text-green-400">
                            Uploaded (draft) →
                          </Link>
                        )}
                        {up?.state === "error" && <div className="text-xs text-destructive">{up.error}</div>}
                      </td>
                      <td className="px-2 py-2 align-top">
                        <input className={cell} value={row.title} disabled={locked} maxLength={200} onChange={(e) => update(i, { title: e.target.value })} aria-label="Title" />
                        {result && included[i] && <RowResult result={result} />}
                      </td>
                      <td className="px-2 py-2 align-top">
                        <select className={cell} value={row.typeId} disabled={locked} onChange={(e) => update(i, { typeId: e.target.value })} aria-label="Type">
                          <option value="">Select…</option>
                          {types.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-2 py-2 align-top">
                        <input className={cell} value={row.languages} disabled={locked} onChange={(e) => update(i, { languages: e.target.value })} aria-label="Languages" />
                      </td>
                      <td className="px-2 py-2 align-top">
                        <input className={cell} value={row.products} disabled={locked} onChange={(e) => update(i, { products: e.target.value })} aria-label="Products" />
                      </td>
                      <td className="px-2 py-2 align-top">
                        <input className={cell} value={row.versionLabel} disabled={locked} maxLength={50} onChange={(e) => update(i, { versionLabel: e.target.value })} aria-label="Version" />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" variant="outline" onClick={onCheck} disabled={!!busy || selected.length === 0}>
              Check {selected.length} files
            </Button>
            <Button type="button" onClick={onUpload} disabled={!!busy || !canUpload}>
              Upload {selected.length} documents
            </Button>
            {busy && <span className="text-sm text-muted-foreground">{busy}</span>}
            {!busy && checks && errorCount > 0 && (
              <span className="text-sm text-destructive">
                {errorCount} {errorCount === 1 ? "file has" : "files have"} errors. Fix them or leave them out.
              </span>
            )}
            {!busy && !checks && selected.length > 0 && doneCount === 0 && (
              <span className="text-sm text-muted-foreground">Check the files before uploading.</span>
            )}
            {!busy && doneCount > 0 && (
              <span className="text-sm">
                {doneCount} uploaded as drafts{failedCount > 0 && `, ${failedCount} failed`}.{" "}
                <Link href="/admin/documents?status=DRAFT" className="text-primary hover:underline">
                  Open drafts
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
  return (
    <div className="mt-1 grid gap-0.5 text-xs">
      {result.errors.map((e, i) => (
        <span key={`e${i}`} className="text-destructive">
          {e}
        </span>
      ))}
      {result.warnings.map((w, i) => (
        <span key={`w${i}`} className="text-amber-700 dark:text-amber-400">
          {w}
        </span>
      ))}
      {result.targets.length > 0 && <span className="text-muted-foreground">Links: {result.targets.join("; ")}</span>}
    </div>
  );
}
