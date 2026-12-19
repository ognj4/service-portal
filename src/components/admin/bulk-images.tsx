"use client";
// Bulk image upload: drag or choose files → plan by the code in the name → upload.
// Images of the same device go in order (so the order stays as in the plan), several devices in parallel.
import { useState, useTransition } from "react";
import Link from "next/link";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { byPosition, summarize, type ImageFile, type PlanRow } from "@/lib/images/bulk";
import { formatBytes, IMAGE_ACCEPT } from "@/lib/storage/file-type";
import { useT } from "@/lib/i18n/client";

type Upload = { state: "waiting" | "uploading" | "done" | "skipped" | "error"; message?: string };
type Filter = "all" | "ready" | "skip" | "error";

const PARALLEL = 3;

async function sha256(file: File): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function BulkImages({
  plan,
  upload,
  keepOnly,
}: {
  plan: (input: { files: ImageFile[]; replace: boolean }) => Promise<{ rows?: PlanRow[]; error?: string }>;
  upload: (formData: FormData) => Promise<{ imageId?: string; skipped?: string; error?: string }>;
  keepOnly: (productId: string, keepIds: string[]) => Promise<{ removed?: number; error?: string }>;
}) {
  const t = useT();
  const [files, setFiles] = useState<File[]>([]);
  const [replace, setReplace] = useState(false);
  const [rows, setRows] = useState<PlanRow[]>([]);
  const [uploads, setUploads] = useState<Record<string, Upload>>({});
  const [notes, setNotes] = useState<string[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [, startTransition] = useTransition();

  // Preview thumbnails (local URLs); old ones are released when the selection changes.
  const [previews, setPreviews] = useState<Map<string, string>>(new Map());

  const choose = (list: FileList | null) => {
    // The same name twice (e.g. from two folders): we keep the first.
    const byName = new Map<string, File>();
    for (const f of list ?? []) if (!byName.has(f.name)) byName.set(f.name, f);
    previews.forEach((url) => URL.revokeObjectURL(url));
    setPreviews(new Map([...byName.values()].map((f) => [f.name, URL.createObjectURL(f)])));
    setFiles([...byName.values()]);
    setRows([]);
    setUploads({});
    setNotes([]);
    setError(null);
  };

  const makePlan = (replaceExisting: boolean) =>
    startTransition(async () => {
      setError(null);
      setUploads({});
      setNotes([]);
      try {
        const infos: ImageFile[] = [];
        for (const [i, f] of files.entries()) {
          if (i % 25 === 0) setBusy(t("Reading files… {done} of {total}", { done: i, total: files.length }));
          infos.push({ name: f.name, size: f.size, sha256: await sha256(f) });
        }
        setBusy(t("Matching codes…"));
        const result = await plan({ files: infos, replace: replaceExisting });
        if (result.error) setError(t.raw(result.error));
        setRows(result.rows ?? []);
        setFilter("all");
      } catch {
        setError(t("Could not read the files. Try again."));
      } finally {
        setBusy(null);
      }
    });

  const summary = summarize(rows);
  const doneCount = Object.values(uploads).filter((u) => u.state === "done").length;
  const failedCount = Object.values(uploads).filter((u) => u.state === "error").length;
  const started = Object.keys(uploads).length > 0;

  const onUpload = () => {
    const ready = rows.filter((r) => r.status === "ready");
    const text = replace
      ? `Upload ${ready.length} images? Current images of the ${summary.products} matched products will be replaced.`
      : `Upload ${ready.length} images?`;
    if (!window.confirm(text)) return;

    // One group = one device or part; images in a group in order of the number in the name.
    const groups = new Map<string, PlanRow[]>();
    for (const row of ready) {
      const k = `${row.kind}:${row.targetId}`;
      groups.set(k, [...(groups.get(k) ?? []), row]);
    }
    const queue = [...groups.values()].map((g) => g.sort(byPosition));
    const set = (name: string, upload: Upload) => setUploads((u) => ({ ...u, [name]: upload }));
    setUploads(Object.fromEntries(ready.map((r) => [r.fileName, { state: "waiting" } as Upload])));

    startTransition(async () => {
      let done = 0;
      const extra: string[] = [];
      const worker = async () => {
        for (let group = queue.shift(); group; group = queue.shift()) {
          const newIds: string[] = [];
          let failed = false;
          for (const row of group) {
            set(row.fileName, { state: "uploading" });
            const formData = new FormData();
            formData.set("file", files.find((f) => f.name === row.fileName)!);
            formData.set("kind", row.kind!);
            formData.set("targetId", row.targetId!);
            if (replace) formData.set("replace", "1");
            try {
              const result = await upload(formData);
              if (result.error) {
                failed = true;
                set(row.fileName, { state: "error", message: result.error });
              } else if (result.skipped) set(row.fileName, { state: "skipped", message: result.skipped });
              else {
                newIds.push(result.imageId!);
                set(row.fileName, { state: "done" });
              }
            } catch {
              failed = true;
              set(row.fileName, { state: "error", message: t("Upload failed. Try again.") });
            }
            done++;
            setBusy(t("Uploading… {done} of {total}", { done, total: ready.length }));
          }
          const first = group[0];
          if (replace && first.kind === "product" && newIds.length > 0) {
            if (failed) extra.push(`${first.targetName} (${first.targetCode}): ${t("some images failed, so the old images were kept.")}`);
            else {
              const result = await keepOnly(first.targetId!, newIds).catch(() => ({ error: t("Could not remove the old images.") }));
              if (result.error) extra.push(`${first.targetName} (${first.targetCode}): ${t.raw(result.error)}`);
            }
          }
        }
      };
      setBusy(t("Uploading… {done} of {total}", { done: 0, total: ready.length }));
      await Promise.all(Array.from({ length: PARALLEL }, worker));
      setNotes(extra);
      setBusy(null);
    });
  };

  const shown = rows.filter((r) => filter === "all" || r.status === filter);

  return (
    <div className="grid gap-4">
      <div className="grid gap-4 rounded-xl border p-5">
        <label
          htmlFor="bulk-images"
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            if (!busy && !started) choose(e.dataTransfer.files);
          }}
          className={`grid cursor-pointer place-items-center gap-1 rounded-lg border-2 border-dashed p-8 text-center text-sm ${dragging ? "border-primary bg-primary/5" : "border-input"}`}
        >
          <span className="font-medium">{t("Drop images here or click to choose")}</span>
          <span className="text-muted-foreground">{t("JPG, PNG or WebP, up to 10 MB each. Select all files in a folder with Ctrl+A.")}</span>
          <input
            id="bulk-images"
            type="file"
            multiple
            accept={IMAGE_ACCEPT}
            className="sr-only"
            disabled={!!busy}
            onChange={(e) => choose(e.target.files)}
          />
        </label>
        {files.length > 0 && (
          <p className="text-sm text-muted-foreground">
            {t.n(files.length, "{n} files")}, {formatBytes(files.reduce((sum, f) => sum + f.size, 0))}
          </p>
        )}
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-1"
            checked={replace}
            disabled={!!busy || started}
            onChange={(e) => {
              setReplace(e.target.checked);
              if (rows.length > 0) makePlan(e.target.checked);
            }}
          />
          <span>
            {t("Replace current product images")}
            <span className="block text-muted-foreground">
              {t("Off: new images are added after the existing ones. On: matched products keep only the new images (old ones are removed after all new ones are uploaded). A part always gets the new image.")}
            </span>
          </span>
        </label>
        <div>
          <Button type="button" onClick={() => makePlan(replace)} disabled={files.length === 0 || !!busy || started}>
            <Sparkles aria-hidden />
            {t("Match images")}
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
          <p className="text-sm">
            {t("Ready to upload: {images} for {products}", {
              images: t.n(summary.ready, "{n} images"),
              products: t.n(summary.products, "{n} products"),
            })}
            {summary.parts > 0 && ` ${t("and {parts}", { parts: t.n(summary.parts, "{n} parts") })}`}.
            {summary.skipped > 0 && ` ${t("Skipped: {count}.", { count: summary.skipped })}`}
            {summary.errors > 0 && (
              <span className="text-destructive"> {t("Not matched or not valid: {count}.", { count: summary.errors })}</span>
            )}
          </p>
          <div className="flex flex-wrap gap-1" role="tablist" aria-label={t("Filter")}>
            {(
              [
                ["all", t("All ({count})", { count: rows.length })],
                ["ready", t("Ready ({count})", { count: summary.ready })],
                ["skip", t("Skipped ({count})", { count: summary.skipped })],
                ["error", t("Problems ({count})", { count: summary.errors })],
              ] as const
            ).map(([value, label]) => (
              <Button key={value} type="button" size="sm" variant={filter === value ? "default" : "outline"} onClick={() => setFilter(value)}>
                {label}
              </Button>
            ))}
          </div>
          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th className="w-16 px-2 py-2" />
                  <th className="px-2 py-2 font-medium">{t("File")}</th>
                  <th className="px-2 py-2 font-medium">{t("Goes to")}</th>
                  <th className="w-16 px-2 py-2 font-medium">{t("Image")}</th>
                  <th className="px-2 py-2 font-medium">{t("Status")}</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {shown.map((row) => {
                  const up = uploads[row.fileName];
                  return (
                    <tr key={row.fileName} className={row.status === "ready" ? "" : "bg-muted/30"}>
                      <td className="px-2 py-1">
                        {/* eslint-disable-next-line @next/next/no-img-element -- local preview, the file isn't on the server yet */}
                        <img src={previews.get(row.fileName)} alt="" loading="lazy" className="size-12 rounded border object-cover" />
                      </td>
                      <td className="max-w-56 px-2 py-2 align-top">
                        <div className="break-all">{row.fileName}</div>
                        <div className="text-xs text-muted-foreground">{formatBytes(row.size)}</div>
                      </td>
                      <td className="px-2 py-2 align-top">
                        {row.targetId ? (
                          <Link
                            href={`/admin/${row.kind === "part" ? "parts" : "products"}/${row.targetId}`}
                            target="_blank"
                            className="hover:underline"
                          >
                            {row.targetName}
                            <span className="block text-xs text-muted-foreground">
                              {row.kind === "part" ? t("Part") : t("Product")} {row.targetCode}
                            </span>
                          </Link>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="px-2 py-2 align-top">{row.kind === "product" ? row.position : row.kind === "part" ? "—" : ""}</td>
                      <td className="px-2 py-2 align-top text-xs">
                        <StatusText row={row} upload={up} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" onClick={onUpload} disabled={!!busy || started || summary.ready === 0}>
              {t("Upload {images}", { images: t.n(summary.ready, "{n} images") })}
            </Button>
            {busy && <span className="text-sm text-muted-foreground">{busy}</span>}
            {!busy && started && (
              <span className="text-sm">
                {t("Uploaded: {count}", { count: doneCount })}
                {failedCount > 0 && <span className="text-destructive">, {t("failed: {count}", { count: failedCount })}</span>}.{" "}
                {t("Choose the files again to upload more.")}
              </span>
            )}
          </div>
        </section>
      )}
      {busy && !rows.length && <p className="text-sm text-muted-foreground">{busy}</p>}
    </div>
  );
}

function StatusText({ row, upload }: { row: PlanRow; upload?: Upload }) {
  const t = useT();
  if (upload?.state === "uploading") return <span className="text-muted-foreground">{t("Uploading…")}</span>;
  if (upload?.state === "done") return <span className="text-green-700 dark:text-green-400">{t("Uploaded")}</span>;
  if (upload?.state === "skipped") return <span className="text-muted-foreground">{t("Skipped: {reason}", { reason: t.raw(upload.message ?? "") })}</span>;
  if (upload?.state === "error") return <span className="text-destructive">{t.raw(upload.message ?? "")}</span>;
  if (row.status === "error") return <span className="text-destructive">{t.raw(row.message ?? "")}</span>;
  if (row.status === "skip") return <span className="text-muted-foreground">{t("Skipped: {reason}", { reason: t.raw(row.message ?? "") })}</span>;
  return (
    <span>
      {t("Ready")}
      {row.message && <span className="block text-amber-700 dark:text-amber-400">{t.raw(row.message)}</span>}
    </span>
  );
}
