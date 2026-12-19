// One service info in the admin panel: publishing, file, device links, editing and deleting.
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireContributor } from "@/lib/auth/dal";
import { audienceForVisibility, canAccessAdmin, canEditContent } from "@/lib/auth/roles";
import { VisibilityBadge } from "@/components/admin/visibility-badge";
import { PUBLIC_PRODUCT } from "@/lib/catalog/queries";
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
import { EditLayout, Panel } from "@/components/admin/form-layout";
import { NotificationPanel } from "@/components/admin/notification-panel";
import { notifyServiceInfo } from "@/app/[lang]/admin/notifications/actions";
import type { PublishStatus } from "@/generated/prisma/enums";
import { getT, pageMetadata } from "@/lib/i18n/server";
import type { MessageKey } from "@/lib/i18n/translate";
import { Trash2 } from "lucide-react";

export const generateMetadata = () => pageMetadata("Service info", "Admin");

type Props = PageProps<"/[lang]/admin/service-info/[id]">;

export default async function ServiceInfoPage(props: Props) {
  const t = await getT();
  return (
    <div className="grid gap-6">
      <Link href="/admin/service-info" className="text-sm text-muted-foreground hover:underline">
        {t("← All service info")}
      </Link>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
        <ServiceInfoDetails params={props.params} />
      </Suspense>
    </div>
  );
}

async function ServiceInfoDetails({ params }: { params: Props["params"] }) {
  const t = await getT();
  const user = await requireContributor();
  const isAdmin = canAccessAdmin(user.role);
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
  // Technicians open only their own posts; for them, others don't exist here.
  if (!info || !canEditContent(user, info.createdById)) notFound();

  const statusButtons: { status: PublishStatus; label: MessageKey; variant: "default" | "outline" }[] =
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
        <VisibilityBadge visibility={info.visibility} />
        <div className="ml-auto flex flex-wrap gap-2">
          {isAdmin && statusButtons.map((button) => (
            <form key={button.status} action={setServiceInfoStatus.bind(null, info.id, button.status)}>
              <Button type="submit" variant={button.variant} size="sm">
                {t(button.label)}
              </Button>
            </form>
          ))}
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        {t(SERVICE_INFO_TYPE_LABELS[info.type])} · {info.brand?.name ?? t("All brands")}
        {info.issueDate && ` · ${formatIssueDate(info.issueDate, t.locale)}`}
        {info.languages.length > 0 && ` · ${languageNames(info.languages, t)}`}
        {info.publishStatus === "DRAFT" && ` · ${t("Draft: users don't see it until you publish it.")}`}
      </p>

      <EditLayout
        aside={
          <>
            <Panel title={t("File")}>
              {info.file ? (
                <div className="flex flex-wrap items-center gap-3 text-sm">
                  <span className="break-all font-medium">{info.file.originalName}</span>
                  <span className="text-muted-foreground">{formatBytes(info.file.sizeBytes)}</span>
                  <div className="ml-auto flex items-center gap-3">
                    {info.file.mimeType === "application/pdf" && (
                      <a href={`/api/files/${info.file.id}`} target="_blank" rel="noreferrer" className="font-medium hover:underline">
                        {t("View")}
                      </a>
                    )}
                    <a href={`/api/files/${info.file.id}?download`} className="font-medium hover:underline">
                      {t("Download")}
                    </a>
                    <form action={removeServiceInfoFile.bind(null, info.id)}>
                      <ConfirmButton variant="ghost" size="sm" confirmText={t("Remove the file?")}>
                        <Trash2 aria-hidden />
                        {t("Remove")}
                      </ConfirmButton>
                    </form>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">{t("No file. Add one in the details form.")}</p>
              )}
            </Panel>
            <Panel title={t("Notification")}>
              <NotificationPanel
                notificationId={info.notification?.id ?? null}
                published={info.publishStatus === "PUBLISHED"}
                audience={audienceForVisibility(info.visibility)}
                notifyAction={notifyServiceInfo.bind(null, info.id)}
                path={`/admin/service-info/${info.id}`}
                what={t("this service info")}
              />
            </Panel>
            <Panel
              title={t("Delete")}
              description={t("Deletes it with its file permanently. To hide it from users but keep it, archive it instead.")}
            >
              <DeleteButton
                action={deleteServiceInfo.bind(null, info.id)}
                confirmText={t("Delete {name} permanently? This cannot be undone.", { name: info.number })}
              />
            </Panel>
          </>
        }
      >
        <ServiceInfoForm
          action={updateServiceInfo.bind(null, info.id)}
          brands={brands}
          hasFile={!!info.file}
          initial={{ ...info, issueDate: dateInputValue(info.issueDate) }}
          showVisibility={isAdmin}
          submitLabel={t("Save")}
        />

        <Panel
          title={t("Devices")}
          description={t("Shown on the pages of these devices. Link to a single revision if it applies only to that revision.")}
        >
          {info.links.length === 0 ? (
            <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">
              {t("Not linked to any device yet. Users still find it on the Service info page.")}
            </p>
          ) : (
            <ul className="divide-y rounded-xl border text-sm">
              {info.links.map((link) => (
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
                  <form action={removeServiceInfoLink.bind(null, link.id)} className="ml-auto">
                    <ConfirmButton variant="ghost" size="sm" confirmText={t("Remove the link to {name}?", { name: link.productModel.name })}>
                      <Trash2 aria-hidden />
                      {t("Remove")}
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
        </Panel>
      </EditLayout>
    </>
  );
}
