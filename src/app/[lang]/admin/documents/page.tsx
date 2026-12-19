// Document list: filter by type and status, search by title and file name, sorting and pages.
import { Suspense } from "react";
import Link from "next/link";
import { db } from "@/lib/db";
import { getCurrentUser, requireContributor } from "@/lib/auth/dal";
import { canAccessAdmin } from "@/lib/auth/roles";
import { VisibilityBadge } from "@/components/admin/visibility-badge";
import { cn } from "@/lib/utils";
import { currentVersion, languageNames } from "@/lib/documents/documents";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PublishStatusBadge } from "@/components/admin/publish-status-badge";
import { RowActions } from "@/components/admin/row-actions";
import { deleteDocumentFromList } from "./actions";
import { PublishStatus } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import { listHref, pageCountOf, readListParams, type SortOption } from "@/lib/admin/list";
import { HiddenFields, ListPagination, SortSelect } from "@/components/admin/list-controls";
import { getT, pageMetadata } from "@/lib/i18n/server";
import { textContains, cleanSearchText } from "@/lib/search-text";
import { Search } from "lucide-react";

export const generateMetadata = () => pageMetadata("Documents", "Admin");

const SORTS: SortOption<Prisma.DocumentOrderByWithRelationInput[]>[] = [
  { value: "updated", label: "Recently updated", orderBy: [{ updatedAt: "desc" }] },
  { value: "newest", label: "Newest added", orderBy: [{ createdAt: "desc" }] },
  { value: "oldest", label: "Oldest added", orderBy: [{ createdAt: "asc" }] },
  { value: "title", label: "Title A–Z", orderBy: [{ title: "asc" }] },
  { value: "title-desc", label: "Title Z–A", orderBy: [{ title: "desc" }] },
  { value: "type", label: "Type", orderBy: [{ type: { sortOrder: "asc" } }, { title: "asc" }] },
];

export default async function DocumentsPage(props: PageProps<"/[lang]/admin/documents">) {
  const t = await getT();
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">{t("Documents")}</h1>
        <div className="flex flex-wrap gap-2">
          <Suspense>
            <AdminButtons />
          </Suspense>
          <Button asChild>
            <Link href="/admin/documents/new">{t("New document")}</Link>
          </Button>
        </div>
      </div>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
        <DocumentList searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

/** Document types and bulk upload: admins only (technicians add documents one at a time). */
async function AdminButtons() {
  const [user, t] = await Promise.all([getCurrentUser(), getT()]);
  if (!user || !canAccessAdmin(user.role)) return null;
  return (
    <>
      <Button variant="outline" asChild>
        <Link href="/admin/document-types">{t("Document types")}</Link>
      </Button>
      <Button variant="outline" asChild>
        <Link href="/admin/documents/bulk">{t("Bulk upload")}</Link>
      </Button>
    </>
  );
}

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

async function DocumentList({ searchParams }: { searchParams: PageProps<"/[lang]/admin/documents">["searchParams"] }) {
  const t = await getT();
  const user = await requireContributor();
  const params = await searchParams;
  const typeId = first(params.type);
  const status = Object.values(PublishStatus).find((s) => s === first(params.status));
  const q = cleanSearchText(params.q);
  const { page, pageSize, sort, skip, query } = readListParams((key) => first(params[key]), SORTS);

  const where: Prisma.DocumentWhereInput = {
    // Technicians see only their own documents here.
    ...(canAccessAdmin(user.role) ? {} : { createdById: user.id }),
    ...(typeId ? { typeId } : {}),
    ...(status ? { publishStatus: status } : {}),
    ...(q
      ? {
          OR: [
            { title: textContains(q) },
            { versions: { some: { file: { originalName: textContains(q) } } } },
          ],
        }
      : {}),
  };

  const [types, total, documents] = await Promise.all([
    db.documentType.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true } }),
    db.document.count({ where }),
    db.document.findMany({
      where,
      orderBy: [...sort.orderBy, { id: "asc" }],
      skip,
      take: pageSize,
      select: {
        id: true,
        title: true,
        languages: true,
        publishStatus: true,
        visibility: true,
        createdAt: true,
        type: { select: { name: true } },
        versions: { select: { versionLabel: true, createdAt: true } },
        _count: { select: { links: true } },
      },
    }),
  ]);
  const pageCount = pageCountOf(total, pageSize);

  const current = { type: typeId || undefined, status, q: q || undefined, ...query };
  const href = (changes: Record<string, string | number | undefined>) => listHref("/admin/documents", current, changes);
  const pill = (active: boolean) =>
    cn("rounded-md px-3 py-1.5 text-sm font-medium hover:bg-accent", active && "bg-accent");

  return (
    <>
      <div className="grid gap-3">
        <div className="flex flex-wrap gap-1">
          <Link href={href({ type: undefined })} className={pill(!typeId)}>
            {t("All types")}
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
              {t("Any status")}
            </Link>
            {(["DRAFT", "PUBLISHED", "ARCHIVED"] as const).map((s) => (
              <Link key={s} href={href({ status: s })} className={pill(status === s)}>
                {s === "DRAFT" ? t("Draft") : s === "PUBLISHED" ? t("Published") : t("Archived")}
              </Link>
            ))}
          </div>
          <form action="/admin/documents" className="flex gap-2">
            <HiddenFields values={current} omit={["q"]} />
            <label htmlFor="q" className="sr-only">
              {t("Search documents")}
            </label>
            <Input id="q" name="q" type="search" defaultValue={q} placeholder={t("Title or file name")} className="sm:w-64" />
            <Button type="submit" variant="outline">
              <Search aria-hidden />
              {t("Search")}
            </Button>
          </form>
        </div>
        <div className="flex justify-end">
          <SortSelect action="/admin/documents" value={sort.value} options={SORTS} hidden={current} />
        </div>
      </div>

      {documents.length === 0 ? (
        <p className="rounded-xl border p-8 text-center text-muted-foreground">{t("No documents found.")}</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">{t("Document")}</th>
                <th className="px-4 py-3 font-medium">{t("Languages")}</th>
                <th className="px-4 py-3 font-medium">{t("Version")}</th>
                <th className="px-4 py-3 font-medium">{t("Devices")}</th>
                <th className="px-4 py-3 font-medium">{t("Status")}</th>
                <th className="px-4 py-3 font-medium">{t("Added")}</th>
                <th className="px-4 py-3">
                  <span className="sr-only">{t("Actions")}</span>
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
                    <div className="flex flex-wrap gap-1">
                      <PublishStatusBadge status={document.publishStatus} />
                      <VisibilityBadge visibility={document.visibility} />
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{t.date(document.createdAt)}</td>
                  <td className="px-4 py-3">
                    <RowActions
                      editHref={`/admin/documents/${document.id}`}
                      deleteAction={deleteDocumentFromList.bind(null, document.id)}
                      confirmText={t("Delete {name} and all its versions permanently? This cannot be undone.", { name: `"${document.title}"` })}
                      label={document.title}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ListPagination page={page} pageCount={pageCount} pageSize={pageSize} total={total} href={href} />
    </>
  );
}
