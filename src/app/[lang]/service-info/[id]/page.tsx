// One service info item: description, serial numbers, devices it applies to and the file. Staff only.
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Download, Eye } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { requireServiceInfoAccess } from "@/lib/auth/dal";
import { PUBLIC_PRODUCT } from "@/lib/catalog/queries";
import { productPath } from "@/lib/catalog/links";
import { contentDb as db } from "@/lib/db";
import { formatIssueDate, languageNames } from "@/lib/documents/documents";
import { serviceInfoVisibleTo, SERVICE_INFO_TYPE_LABELS } from "@/lib/service-info/service-info";
import { formatBytes } from "@/lib/storage/file-type";
import { getT, pageMetadata } from "@/lib/i18n/server";

export const generateMetadata = () => pageMetadata("Service info");

type Props = PageProps<"/[lang]/service-info/[id]">;

const buttonClass =
  "inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-medium hover:border-primary";

export default async function ServiceInfoDetailPage(props: Props) {
  const t = await getT();
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-4xl content-start gap-6 px-4 py-8">
        <Link href="/service-info" className="text-sm text-muted-foreground hover:underline">
          ← {t("All service info")}
        </Link>
        <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
          <Details params={props.params} />
        </Suspense>
      </main>
    </div>
  );
}

async function Details({ params }: { params: Props["params"] }) {
  const [user, t] = await Promise.all([requireServiceInfoAccess(), getT()]);
  const { id } = await params;
  const info = await db.serviceInfo.findFirst({
    where: { id, ...serviceInfoVisibleTo(user.role) },
    include: {
      brand: { select: { name: true } },
      file: { select: { id: true, mimeType: true, sizeBytes: true } },
      links: {
        where: {
          productModel: PUBLIC_PRODUCT,
          OR: [{ productRevisionId: null }, { productRevision: { publishStatus: "PUBLISHED" } }],
        },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          productModel: {
            select: { id: true, slug: true, name: true, articleNumber: true, brand: { select: { name: true, slug: true } } },
          },
          productRevision: { select: { id: true, label: true } },
        },
      },
    },
  });
  if (!info) notFound();

  const details: [string, string][] = [
    [t("Type"), t(SERVICE_INFO_TYPE_LABELS[info.type])],
    [t("Brand"), info.brand?.name ?? t("All brands")],
  ];
  if (info.issueDate) details.push([t("Issue date"), formatIssueDate(info.issueDate, t.locale)]);
  if (info.languages.length > 0) details.push([t("Languages"), languageNames(info.languages, t)]);
  if (info.serialApplicability) details.push([t("Serial numbers"), info.serialApplicability]);

  return (
    <>
      <div className="grid gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-sm text-muted-foreground">{info.number}</span>
          {/* Employees and technicians know that customers don't see this. */}
          {info.visibility === "INTERNAL" && (
            <span className="rounded-full bg-sky-600/15 px-2 py-0.5 text-xs font-medium text-sky-800">{t("Internal")}</span>
          )}
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">{info.title}</h1>
      </div>

      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
        {details.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>

      {info.file && (
        <div className="flex flex-wrap items-center gap-2">
          {info.file.mimeType === "application/pdf" && (
            <a href={`/api/files/${info.file.id}`} target="_blank" rel="noreferrer" className={buttonClass}>
              <Eye className="size-4" aria-hidden /> {t("View")}
            </a>
          )}
          <a href={`/api/files/${info.file.id}?download`} className={buttonClass}>
            <Download className="size-4" aria-hidden /> {t("Download")}
          </a>
          <span className="text-sm text-muted-foreground">
            {info.file.mimeType === "application/pdf" ? "PDF" : "DOCX"}, {formatBytes(info.file.sizeBytes)}
          </span>
        </div>
      )}

      {info.summary && (
        <section className="grid gap-2">
          <h2 className="text-lg font-semibold">{t("Summary")}</h2>
          <p className="whitespace-pre-line">{info.summary}</p>
        </section>
      )}

      {info.links.length > 0 && (
        <section className="grid gap-2">
          <h2 className="text-lg font-semibold">{t("Applies to")}</h2>
          <ul className="divide-y rounded-xl border text-sm">
            {info.links.map((link) => (
              <li key={link.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
                <Link
                  href={`${productPath(link.productModel)}${link.productRevision ? `?rev=${link.productRevision.id}` : ""}`}
                  className="font-medium hover:underline"
                >
                  {link.productModel.name}
                </Link>
                <span className="text-muted-foreground">
                  {link.productModel.brand.name} · {link.productModel.articleNumber} ·{" "}
                  {link.productRevision ? t("revision {label}", { label: link.productRevision.label }) : t("all revisions")}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
