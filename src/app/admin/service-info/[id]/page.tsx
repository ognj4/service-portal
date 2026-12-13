// Jedna servisna informacija u admin panelu: objava, fajl, veze sa uređajima, izmena i brisanje.
import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { dateInputValue, formatIssueDate, languageNames } from "@/lib/documents/documents";
import { SERVICE_INFO_TYPE_LABELS } from "@/lib/service-info/service-info";
import { formatBytes } from "@/lib/storage/file-type";
import {
  addServiceInfoLink,
  deleteServiceInfo,
  removeServiceInfoFile,
  removeServiceInfoLink,
  setServiceInfoStatus,
  updateServiceInfo,
} from "../actions";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { DeleteButton } from "@/components/admin/delete-button";
import { DocumentLinkForm } from "@/components/admin/document-link-form";
import { PublishStatusBadge } from "@/components/admin/publish-status-badge";
import { ServiceInfoForm } from "@/components/admin/service-info-form";
import { NotificationPanel } from "@/components/admin/notification-panel";
import { notifyServiceInfo } from "@/app/admin/notifications/actions";
import type { PublishStatus } from "@/generated/prisma/enums";

export const metadata: Metadata = { title: "Service info · Admin · Service Portal" };

type Props = PageProps<"/admin/service-info/[id]">;

export default function ServiceInfoPage(props: Props) {
  return (
    <div className="grid gap-6">
      <Link href="/admin/service-info" className="text-sm text-muted-foreground hover:underline">
        ← All service info
      </Link>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <ServiceInfoDetails params={props.params} />
      </Suspense>
    </div>
  );
}

async function ServiceInfoDetails({ params }: { params: Props["params"] }) {
  await requireAdmin();
  const { id } = await params;
  const [info, brands, products] = await Promise.all([
    db.serviceInfo.findUnique({
      where: { id },
      include: {
        brand: { select: { name: true } },
        notification: { select: { id: true } },
        file: { select: { id: true, originalName: true, sizeBytes: true, mimeType: true } },
        links: {
          orderBy: { createdAt: "asc" },
          include: {
            productModel: { select: { id: true, name: true, articleNumber: true, brand: { select: { name: true } } } },
            productRevision: { select: { label: true } },
          },
        },
      },
    }),
    db.brand.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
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
  if (!info) notFound();

  const statusButtons: { status: PublishStatus; label: string; variant: "default" | "outline" }[] =
    info.publishStatus === "PUBLISHED"
      ? [
          { status: "DRAFT", label: "Unpublish", variant: "outline" },
          { status: "ARCHIVED", label: "Archive", variant: "outline" },
        ]
      : info.publishStatus === "DRAFT"
        ? [
            { status: "PUBLISHED", label: "Publish", variant: "default" },
            { status: "ARCHIVED", label: "Archive", variant: "outline" },
          ]
        : [{ status: "DRAFT", label: "Restore as draft", variant: "outline" }];

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <span className="rounded-md bg-muted px-2 py-1 font-mono text-sm">{info.number}</span>
        <h1 className="text-2xl font-semibold tracking-tight">{info.title}</h1>
        <PublishStatusBadge status={info.publishStatus} />
        <div className="ml-auto flex flex-wrap gap-2">
          {statusButtons.map((button) => (
            <form key={button.status} action={setServiceInfoStatus.bind(null, info.id, button.status)}>
              <Button type="submit" variant={button.variant} size="sm">
                {button.label}
              </Button>
            </form>
          ))}
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        {SERVICE_INFO_TYPE_LABELS[info.type]} · {info.brand?.name ?? "All brands"}
        {info.issueDate && ` · ${formatIssueDate(info.issueDate)}`}
        {info.languages.length > 0 && ` · ${languageNames(info.languages)}`}
        {info.publishStatus === "DRAFT" && " · Draft: users don't see it until you publish it."}
      </p>

      <section className="grid gap-3">
        <h2 className="text-lg font-semibold">File</h2>
        {info.file ? (
          <div className="flex flex-wrap items-center gap-3 rounded-xl border px-4 py-3 text-sm">
            <span className="break-all font-medium">{info.file.originalName}</span>
            <span className="text-muted-foreground">{formatBytes(info.file.sizeBytes)}</span>
            <div className="ml-auto flex items-center gap-3">
              {info.file.mimeType === "application/pdf" && (
                <a href={`/api/files/${info.file.id}`} target="_blank" rel="noreferrer" className="font-medium hover:underline">
                  View
                </a>
              )}
              <a href={`/api/files/${info.file.id}?download`} className="font-medium hover:underline">
                Download
              </a>
              <form action={removeServiceInfoFile.bind(null, info.id)}>
                <ConfirmButton variant="ghost" size="sm" confirmText="Remove the file?">
                  Remove
                </ConfirmButton>
              </form>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No file. Add one in the details below.</p>
        )}
      </section>

      <section className="grid gap-3 border-t pt-6">
        <h2 className="text-lg font-semibold">Notification</h2>
        <NotificationPanel
          notificationId={info.notification?.id ?? null}
          published={info.publishStatus === "PUBLISHED"}
          notifyAction={notifyServiceInfo.bind(null, info.id)}
          path={`/admin/service-info/${info.id}`}
          what="this service info"
        />
      </section>

      <section className="grid gap-3 border-t pt-6">
        <div>
          <h2 className="text-lg font-semibold">Devices</h2>
          <p className="text-sm text-muted-foreground">
            Shown on the pages of these devices. Link to a single revision if it applies only to that revision.
          </p>
        </div>
        {info.links.length === 0 ? (
          <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">
            Not linked to any device yet. Users still find it on the Service info page.
          </p>
        ) : (
          <ul className="divide-y rounded-xl border text-sm">
            {info.links.map((link) => (
              <li key={link.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <Link href={`/admin/products/${link.productModel.id}`} className="font-medium hover:underline">
                  {link.productModel.name}
                </Link>
                <span className="text-muted-foreground">
                  {link.productModel.brand.name} · {link.productModel.articleNumber} ·{" "}
                  {link.productRevision ? `revision ${link.productRevision.label} only` : "all revisions"}
                </span>
                <form action={removeServiceInfoLink.bind(null, link.id)} className="ml-auto">
                  <ConfirmButton variant="ghost" size="sm" confirmText={`Remove the link to ${link.productModel.name}?`}>
                    Remove
                  </ConfirmButton>
                </form>
              </li>
            ))}
          </ul>
        )}
        <DocumentLinkForm
          action={addServiceInfoLink.bind(null, info.id)}
          products={products.map((p) => ({
            productId: p.id,
            label: `${p.brand.name} · ${p.name} (${p.articleNumber})`,
            revisions: p.revisions,
          }))}
        />
      </section>

      <section className="grid gap-3 border-t pt-6">
        <h2 className="text-lg font-semibold">Details</h2>
        <ServiceInfoForm
          action={updateServiceInfo.bind(null, info.id)}
          brands={brands}
          hasFile={!!info.file}
          initial={{ ...info, issueDate: dateInputValue(info.issueDate) }}
          submitLabel="Save"
        />
      </section>

      <section className="grid max-w-xl gap-2 border-t pt-6">
        <h2 className="font-medium">Delete</h2>
        <p className="text-sm text-muted-foreground">
          Deletes it with its file permanently. To hide it from users but keep it, archive it instead.
        </p>
        <DeleteButton
          action={deleteServiceInfo.bind(null, info.id)}
          confirmText={`Delete ${info.number} permanently? This cannot be undone.`}
        />
      </section>
    </>
  );
}
