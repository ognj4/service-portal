// Admin page of one document: publishing, file versions, device links,
// editing details and deleting.
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireContributor } from "@/lib/auth/dal";
import { audienceForVisibility, canAccessAdmin, canEditContent } from "@/lib/auth/roles";
import { PUBLIC_PRODUCT } from "@/lib/catalog/queries";
import { VisibilityBadge } from "@/components/admin/visibility-badge";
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
import { EditLayout, Panel } from "@/components/admin/form-layout";
import { DocumentForm, VersionUploadForm } from "@/components/admin/document-form";
import { DocumentLinkForm } from "@/components/admin/document-link-form";
import { PublishStatusBadge } from "@/components/admin/publish-status-badge";
import { NotificationPanel } from "@/components/admin/notification-panel";
import { notifyDocumentVersion } from "@/app/[lang]/admin/notifications/actions";
import type { PublishStatus } from "@/generated/prisma/enums";
import { getT, pageMetadata } from "@/lib/i18n/server";
import type { MessageKey } from "@/lib/i18n/translate";
import { Trash2 } from "lucide-react";

export const generateMetadata = () => pageMetadata("Document", "Admin");

const DATE_TIME = { dateStyle: "medium", timeStyle: "short" } as const;

type Props = PageProps<"/[lang]/admin/documents/[id]">;

export default async function DocumentPage(props: Props) {
  const t = await getT();
  return (
    <div className="grid gap-6">
      <Link href="/admin/documents" className="text-sm text-muted-foreground hover:underline">
        {t("← All documents")}
      </Link>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
        <DocumentDetails params={props.params} />
      </Suspense>
    </div>
  );
}

async function DocumentDetails({ params }: { params: Props["params"] }) {
  const t = await getT();
  const user = await requireContributor();
  const isAdmin = canAccessAdmin(user.role);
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
      // Technicians link only to devices everyone can see (not drafts).
      where: isAdmin ? {} : PUBLIC_PRODUCT,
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
  // Technicians open only their own documents; for them, others don't exist here.
  if (!document || !canEditContent(user, document.createdById)) notFound();
  const current = currentVersion(document.versions);

  const statusButtons: { status: PublishStatus; label: MessageKey; variant: "default" | "outline" }[] =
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
        <VisibilityBadge visibility={document.visibility} />
        <div className="ml-auto flex flex-wrap gap-2">
          {isAdmin && statusButtons.map((button) => (
            <form key={button.status} action={setDocumentStatus.bind(null, document.id, button.status)}>
              <Button type="submit" variant={button.variant} size="sm">
                {t(button.label)}
              </Button>
            </form>
          ))}
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        {document.type.name}
        {document.languages.length > 0 && ` · ${languageNames(document.languages, t)}`}
        {document.market && ` · ${document.market}`}
        {document.publishStatus === "DRAFT" && ` · ${t("Draft: users don't see this document until you publish it.")}`}
      </p>

      <EditLayout
        aside={
          <Panel
            title={t("Delete document")}
            description={t("Deletes the document with all its versions ({count}) permanently. To hide it from users but keep it, archive it instead.", { count: document.versions.length })}
          >
            <DeleteButton
              action={deleteDocument.bind(null, document.id)}
              confirmText={t("Delete {name} and all its versions permanently? This cannot be undone.", { name: document.title })}
            />
          </Panel>
        }
      >
        <DocumentForm
          action={updateDocument.bind(null, document.id)}
          types={types}
          initial={document}
          showVisibility={isAdmin}
          submitLabel={t("Save")}
        />

        <Panel
          title={t("Devices")}
          description={t("The document is shown on the pages of these devices. Link to a single revision if it applies only to that revision.")}
        >
          {document.links.length === 0 ? (
            <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">
              {t("Not linked to any device yet. Users find documents on device pages.")}
            </p>
          ) : (
            <ul className="divide-y rounded-xl border text-sm">
              {document.links.map((link) => (
                <li key={link.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  {isAdmin ? (
                    <Link href={`/admin/products/${link.productModel.id}`} className="font-medium hover:underline">
                      {link.productModel.name}
                    </Link>
                  ) : (
                    <span className="font-medium">{link.productModel.name}</span>
                  )}
                  <span className="text-muted-foreground">
                    {link.productModel.brand.name} · {link.productModel.articleNumber} ·{" "}
                    {link.productRevision ? t("revision {label} only", { label: link.productRevision.label }) : t("all revisions")}
                  </span>
                  <form action={removeDocumentLink.bind(null, link.id)} className="ml-auto">
                    <ConfirmButton
                      variant="ghost"
                      size="sm"
                      confirmText={t("Remove the link to {name}?", { name: link.productModel.name })}
                    >
                      <Trash2 aria-hidden />
                      {t("Remove")}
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
        </Panel>

        <Panel
          title={t("Versions")}
          description={t("Users see the current version first. Older versions are listed below it as outdated.")}
        >
          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">{t("Version")}</th>
                  <th className="px-4 py-3 font-medium">{t("Issue date")}</th>
                  <th className="px-4 py-3 font-medium">{t("File")}</th>
                  <th className="px-4 py-3 font-medium">{t("Uploaded")}</th>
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
                          {t("Current")}
                        </span>
                      )}
                      {version.notes && <div className="text-muted-foreground">{version.notes}</div>}
                    </td>
                    <td className="px-4 py-3">{formatIssueDate(version.issueDate, t.locale)}</td>
                    <td className="px-4 py-3">
                      <div className="break-all">{version.file.originalName}</div>
                      <div className="text-muted-foreground">{formatBytes(version.file.sizeBytes)}</div>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {t.date(version.createdAt, DATE_TIME)}
                      {version.uploadedBy && `, ${version.uploadedBy.username}`}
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
                            {t("View")}
                          </a>
                        )}
                        <a href={`/api/files/${version.file.id}?download`} className="font-medium hover:underline">
                          {t("Download")}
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
              <h3 className="text-sm font-medium">{t("Notify users about version {version}", { version: current.versionLabel })}</h3>
              <NotificationPanel
                notificationId={current.notification?.id ?? null}
                published={document.publishStatus === "PUBLISHED"}
                audience={audienceForVisibility(document.visibility)}
                notifyAction={notifyDocumentVersion.bind(null, document.id)}
                path={`/admin/documents/${document.id}`}
                what={document.versions.length === 1 ? t("this document") : t("version {version}", { version: current.versionLabel })}
              />
            </div>
          )}
          <details className="rounded-xl border p-4">
            <summary className="cursor-pointer text-sm font-medium">{t("Upload a new version")}</summary>
            <div className="pt-4">
              <VersionUploadForm action={addDocumentVersion.bind(null, document.id)} />
            </div>
          </details>
        </Panel>
      </EditLayout>
    </>
  );
}
