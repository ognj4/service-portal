// Lista dokumenata: filter po vrsti i statusu, pretraga po nazivu i nazivu fajla.
import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { cn } from "@/lib/utils";
import { currentVersion, languageNames } from "@/lib/documents/documents";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PublishStatusBadge } from "@/components/admin/publish-status-badge";
import { RowActions } from "@/components/admin/row-actions";
import { deleteDocumentFromList } from "./actions";
import { PublishStatus } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";

export const metadata: Metadata = { title: "Documents · Admin · Service Portal" };

const PAGE_SIZE = 50;

export default function DocumentsPage(props: PageProps<"/admin/documents">) {
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Documents</h1>
        <div className="flex gap-2">
          <Button variant="outline" asChild>
            <Link href="/admin/document-types">Document types</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/admin/documents/bulk">Bulk upload</Link>
          </Button>
          <Button asChild>
            <Link href="/admin/documents/new">New document</Link>
          </Button>
        </div>
      </div>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <DocumentList searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

async function DocumentList({ searchParams }: { searchParams: PageProps<"/admin/documents">["searchParams"] }) {
  await requireAdmin();
  const params = await searchParams;
  const typeId = first(params.type);
  const status = Object.values(PublishStatus).find((s) => s === first(params.status));
  const q = first(params.q).trim().slice(0, 100);
  const page = Math.max(1, Number.parseInt(first(params.page), 10) || 1);

  const where: Prisma.DocumentWhereInput = {
    ...(typeId ? { typeId } : {}),
    ...(status ? { publishStatus: status } : {}),
    ...(q
      ? {
          OR: [
            { title: { contains: q, mode: "insensitive" } },
            { versions: { some: { file: { originalName: { contains: q, mode: "insensitive" } } } } },
          ],
        }
      : {}),
  };

  const [types, total, documents] = await Promise.all([
    db.documentType.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true } }),
    db.document.count({ where }),
    db.document.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        title: true,
        languages: true,
        publishStatus: true,
        type: { select: { name: true } },
        versions: { select: { versionLabel: true, createdAt: true } },
        _count: { select: { links: true } },
      },
    }),
  ]);
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const href = (changes: Record<string, string | number | undefined>) => {
    const merged = { type: typeId || undefined, status, q: q || undefined, page: undefined, ...changes };
    const next = new URLSearchParams();
    for (const [key, value] of Object.entries(merged)) {
      if (value !== undefined && value !== "" && !(key === "page" && String(value) === "1")) next.set(key, String(value));
    }
    const query = next.toString();
    return query ? `/admin/documents?${query}` : "/admin/documents";
  };
  const pill = (active: boolean) =>
    cn("rounded-md px-3 py-1.5 text-sm font-medium hover:bg-accent", active && "bg-accent");

  return (
    <>
      <div className="grid gap-3">
        <div className="flex flex-wrap gap-1">
          <Link href={href({ type: undefined })} className={pill(!typeId)}>
            All types
          </Link>
          {types.map((type) => (
            <Link key={type.id} href={href({ type: type.id })} className={pill(typeId === type.id)}>
              {type.name}
            </Link>
          ))}
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-1">
            <Link href={href({ status: undefined })} className={pill(!status)}>
              Any status
            </Link>
            {(["DRAFT", "PUBLISHED", "ARCHIVED"] as const).map((s) => (
              <Link key={s} href={href({ status: s })} className={pill(status === s)}>
                {s === "DRAFT" ? "Draft" : s === "PUBLISHED" ? "Published" : "Archived"}
              </Link>
            ))}
          </div>
          <form action="/admin/documents" className="flex gap-2">
            {typeId && <input type="hidden" name="type" value={typeId} />}
            {status && <input type="hidden" name="status" value={status} />}
            <label htmlFor="q" className="sr-only">
              Search documents
            </label>
            <Input id="q" name="q" type="search" defaultValue={q} placeholder="Title or file name" className="sm:w-64" />
            <Button type="submit" variant="outline">
              Search
            </Button>
          </form>
        </div>
      </div>

      {documents.length === 0 ? (
        <p className="rounded-xl border p-8 text-center text-muted-foreground">No documents found.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Document</th>
                <th className="px-4 py-3 font-medium">Languages</th>
                <th className="px-4 py-3 font-medium">Version</th>
                <th className="px-4 py-3 font-medium">Devices</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {documents.map((document) => (
                <tr key={document.id} className="align-top">
                  <td className="px-4 py-3">
                    <Link href={`/admin/documents/${document.id}`} className="font-medium hover:underline">
                      {document.title}
                    </Link>
                    <div className="text-muted-foreground">{document.type.name}</div>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{languageNames(document.languages) || "—"}</td>
                  <td className="px-4 py-3">{currentVersion(document.versions)?.versionLabel ?? "—"}</td>
                  <td className="px-4 py-3">{document._count.links}</td>
                  <td className="px-4 py-3">
                    <PublishStatusBadge status={document.publishStatus} />
                  </td>
                  <td className="px-4 py-3">
                    <RowActions
                      editHref={`/admin/documents/${document.id}`}
                      deleteAction={deleteDocumentFromList.bind(null, document.id)}
                      confirmText={`Delete "${document.title}" with all its versions permanently? This cannot be undone.`}
                      label={`document ${document.title}`}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pageCount > 1 && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">
            Page {page} of {pageCount} · {total} documents
          </span>
          <div className="flex gap-2">
            {page > 1 && (
              <Button variant="outline" size="sm" asChild>
                <Link href={href({ page: page - 1 })}>Previous</Link>
              </Button>
            )}
            {page < pageCount && (
              <Button variant="outline" size="sm" asChild>
                <Link href={href({ page: page + 1 })}>Next</Link>
              </Button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
