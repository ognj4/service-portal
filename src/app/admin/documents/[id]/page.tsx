// Stranica jednog dokumenta u admin panelu: objava, verzije fajla, veze sa uređajima,
// izmena podataka i brisanje.
import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { currentVersion, formatIssueDate, languageNames } from "@/lib/documents/documents";
import { formatBytes } from "@/lib/storage/file-type";
import {
  addDocumentLink,
  addDocumentVersion,
  deleteDocument,
  removeDocumentLink,
  setDocumentStatus,
  updateDocument,
} from "../actions";
import { documentTypes } from "../options";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { DeleteButton } from "@/components/admin/delete-button";
import { DocumentForm, VersionUploadForm } from "@/components/admin/document-form";
import { DocumentLinkForm } from "@/components/admin/document-link-form";
import { PublishStatusBadge } from "@/components/admin/publish-status-badge";
import { NotificationPanel } from "@/components/admin/notification-panel";
import { notifyDocumentVersion } from "@/app/admin/notifications/actions";
import type { PublishStatus } from "@/generated/prisma/enums";

export const metadata: Metadata = { title: "Document · Admin · Service Portal" };

const dateTime = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });

type Props = PageProps<"/admin/documents/[id]">;

export default function DocumentPage(props: Props) {
  return (
    <div className="grid gap-6">
      <Link href="/admin/documents" className="text-sm text-muted-foreground hover:underline">
        ← All documents
      </Link>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <DocumentDetails params={props.params} />
      </Suspense>
    </div>
  );
}

async function DocumentDetails({ params }: { params: Props["params"] }) {
  await requireAdmin();
  const { id } = await params;
  const [document, types, products] = await Promise.all([
    db.document.findUnique({
      where: { id },
      include: {
        type: { select: { name: true } },
        versions: {
          orderBy: { createdAt: "desc" },
          include: {
            file: { select: { id: true, originalName: true, sizeBytes: true, mimeType: true } },
            uploadedBy: { select: { username: true } },
            notification: { select: { id: true } },
          },
        },
        links: {
          orderBy: { createdAt: "asc" },
          include: {
            productModel: { select: { id: true, name: true, articleNumber: true, brand: { select: { name: true } } } },
            productRevision: { select: { label: true } },
          },
        },
      },
    }),
    documentTypes(),
    db.productModel.findMany({
      orderBy: [{ brand: { name: "asc" } }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        articleNumber: true,
        brand: { select: { name: true } },
        revisions: { orderBy: [{ sortOrder: "asc" }, { label: "asc" }], select: { id: true, label: true } },
      },
    }),
  ]);
  if (!document) notFound();
  const current = currentVersion(document.versions);

  const statusButtons: { status: PublishStatus; label: string; variant: "default" | "outline" }[] =
    document.publishStatus === "PUBLISHED"
      ? [
          { status: "DRAFT", label: "Unpublish", variant: "outline" },
          { status: "ARCHIVED", label: "Archive", variant: "outline" },
        ]
      : document.publishStatus === "DRAFT"
        ? [
            { status: "PUBLISHED", label: "Publish", variant: "default" },
            { status: "ARCHIVED", label: "Archive", variant: "outline" },
          ]
        : [{ status: "DRAFT", label: "Restore as draft", variant: "outline" }];

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{document.title}</h1>
        <PublishStatusBadge status={document.publishStatus} />
        <div className="ml-auto flex flex-wrap gap-2">
          {statusButtons.map((button) => (
            <form key={button.status} action={setDocumentStatus.bind(null, document.id, button.status)}>
              <Button type="submit" variant={button.variant} size="sm">
                {button.label}
              </Button>
            </form>
          ))}
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        {document.type.name}
        {document.languages.length > 0 && ` · ${languageNames(document.languages)}`}
        {document.market && ` · ${document.market}`}
        {document.publishStatus === "DRAFT" && " · Draft: users don't see this document until you publish it."}
      </p>

      <section className="grid gap-3">
        <div>
          <h2 className="text-lg font-semibold">Devices</h2>
          <p className="text-sm text-muted-foreground">
            The document is shown on the pages of these devices. Link to a single revision if it applies only to
            that revision.
          </p>
        </div>
        {document.links.length === 0 ? (
          <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">
            Not linked to any device yet. Users find documents on device pages.
          </p>
        ) : (
          <ul className="divide-y rounded-xl border text-sm">
            {document.links.map((link) => (
              <li key={link.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <Link href={`/admin/products/${link.productModel.id}`} className="font-medium hover:underline">
                  {link.productModel.name}
                </Link>
                <span className="text-muted-foreground">
                  {link.productModel.brand.name} · {link.productModel.articleNumber} ·{" "}
                  {link.productRevision ? `revision ${link.productRevision.label} only` : "all revisions"}
                </span>
                <form action={removeDocumentLink.bind(null, link.id)} className="ml-auto">
                  <ConfirmButton
                    variant="ghost"
                    size="sm"
                    confirmText={`Remove the link to ${link.productModel.name}?`}
                  >
                    Remove
                  </ConfirmButton>
                </form>
              </li>
            ))}
          </ul>
        )}
        <DocumentLinkForm
          action={addDocumentLink.bind(null, document.id)}
          products={products.map((p) => ({
            productId: p.id,
            label: `${p.brand.name} · ${p.name} (${p.articleNumber})`,
            revisions: p.revisions,
          }))}
        />
      </section>

      <section className="grid gap-3 border-t pt-6">
        <div>
          <h2 className="text-lg font-semibold">Versions</h2>
          <p className="text-sm text-muted-foreground">
            Users see the current version first. Older versions are listed below it as outdated.
          </p>
        </div>
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Version</th>
                <th className="px-4 py-3 font-medium">Issue date</th>
                <th className="px-4 py-3 font-medium">File</th>
                <th className="px-4 py-3 font-medium">Uploaded</th>
                <th className="px-4 py-3 font-medium" />
              </tr>
            </thead>
            <tbody className="divide-y">
              {document.versions.map((version) => (
                <tr key={version.id} className="align-top">
                  <td className="px-4 py-3">
                    <span className="font-medium">{version.versionLabel}</span>
                    {version.id === current?.id && (
                      <span className="ml-2 rounded-full bg-primary/15 px-2 py-0.5 text-xs font-medium text-primary">
                        Current
                      </span>
                    )}
                    {version.notes && <div className="text-muted-foreground">{version.notes}</div>}
                  </td>
                  <td className="px-4 py-3">{formatIssueDate(version.issueDate)}</td>
                  <td className="px-4 py-3">
                    <div className="break-all">{version.file.originalName}</div>
                    <div className="text-muted-foreground">{formatBytes(version.file.sizeBytes)}</div>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {dateTime.format(version.createdAt)}
                    {version.uploadedBy && ` by ${version.uploadedBy.username}`}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2 whitespace-nowrap">
                      {version.file.mimeType === "application/pdf" && (
                        <a
                          href={`/api/files/${version.file.id}`}
                          target="_blank"
                          rel="noreferrer"
                          className="font-medium hover:underline"
                        >
                          View
                        </a>
                      )}
                      <a href={`/api/files/${version.file.id}?download`} className="font-medium hover:underline">
                        Download
                      </a>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {current && (
          <div className="grid gap-2 rounded-xl border p-4">
            <h3 className="text-sm font-medium">Notify users about version {current.versionLabel}</h3>
            <NotificationPanel
              notificationId={current.notification?.id ?? null}
              published={document.publishStatus === "PUBLISHED"}
              notifyAction={notifyDocumentVersion.bind(null, document.id)}
              path={`/admin/documents/${document.id}`}
              what={document.versions.length === 1 ? "this document" : `version ${current.versionLabel}`}
            />
          </div>
        )}
        <details className="rounded-xl border p-4">
          <summary className="cursor-pointer text-sm font-medium">Upload a new version</summary>
          <div className="pt-4">
            <VersionUploadForm action={addDocumentVersion.bind(null, document.id)} />
          </div>
        </details>
      </section>

      <section className="grid gap-3 border-t pt-6">
        <h2 className="text-lg font-semibold">Details</h2>
        <DocumentForm
          action={updateDocument.bind(null, document.id)}
          types={types}
          initial={document}
          submitLabel="Save"
        />
      </section>

      <section className="grid max-w-xl gap-2 border-t pt-6">
        <h2 className="font-medium">Delete document</h2>
        <p className="text-sm text-muted-foreground">
          Deletes the document with all {document.versions.length} versions permanently. To hide it from users but
          keep it, archive it instead.
        </p>
        <DeleteButton
          action={deleteDocument.bind(null, document.id)}
          confirmText={`Delete ${document.title} and all its versions permanently? This cannot be undone.`}
        />
      </section>
    </>
  );
}
