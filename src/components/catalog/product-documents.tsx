"use client";
// Documents on the device page as cards in two columns: type, title, languages, version, size,
// buttons to view (PDF in a new tab) and download, and older versions marked as outdated.
// If there are several document types, a type filter is shown above.
import { useState } from "react";
import { Download, Eye, FileText } from "lucide-react";
import { SectionTitle } from "./section-title";
import { formatIssueDate, LANGUAGES, isLanguageCode } from "@/lib/documents/documents";
import { fileMeta, sortDocuments } from "@/lib/documents/main-document";
import { useT } from "@/lib/i18n/client";
import type { Locale } from "@/lib/i18n/config";
import { cn } from "@/lib/utils";

type Version = {
  id: string;
  versionLabel: string;
  issueDate: Date | null;
  file: { id: string; mimeType: string; sizeBytes: number };
};

export type ProductDocument = {
  id: string;
  title: string;
  description: string | null;
  languages: string[];
  type: { name: string; sortOrder: number };
  /** Current version. */
  version: Version;
  /** Older versions, newest first. */
  previous: Version[];
};

const isPdf = (file: Version["file"]) => file.mimeType === "application/pdf";

const buttonClass =
  "inline-flex h-8 items-center gap-1.5 rounded-md border bg-card px-2.5 text-sm font-medium shadow-xs hover:border-primary";

function FileButtons({ file, small }: { file: Version["file"]; small?: boolean }) {
  const t = useT();
  return (
    <div className="flex shrink-0 gap-1.5">
      {isPdf(file) && (
        <a href={`/api/files/${file.id}`} target="_blank" rel="noreferrer" className={cn(buttonClass, small && "h-7 px-2")}>
          <Eye className="size-4" aria-hidden /> {t("View")}
        </a>
      )}
      <a
        href={`/api/files/${file.id}?download`}
        className={cn(
          buttonClass,
          small ? "h-7 px-2" : "border-primary bg-primary text-primary-foreground hover:bg-primary/90",
        )}
      >
        <Download className="size-4" aria-hidden /> {t("Download")}
      </a>
    </div>
  );
}

function versionMeta(version: Version, locale: Locale): string {
  return [`v${version.versionLabel}`, version.issueDate && formatIssueDate(version.issueDate, locale), fileMeta(version.file)]
    .filter(Boolean)
    .join(" · ");
}

/** Language labels (SR, EN...) in the order of the language list; the language name is in the tooltip. */
function LanguageTags({ codes }: { codes: string[] }) {
  const t = useT();
  const known = (Object.keys(LANGUAGES) as (keyof typeof LANGUAGES)[]).filter((c) => codes.includes(c));
  const unknown = codes.filter((c) => !isLanguageCode(c));
  return [...known, ...unknown].map((code) => (
    <span
      key={code}
      title={isLanguageCode(code) ? t(LANGUAGES[code]) : code}
      className="rounded border px-1 text-[11px] font-medium text-muted-foreground uppercase"
    >
      {code}
    </span>
  ));
}

function DocumentCard({ document }: { document: ProductDocument }) {
  const t = useT();
  return (
    <li className="grid content-start gap-2 rounded-xl border p-4">
      <div className="flex flex-wrap items-start gap-3">
        <span
          className="flex h-11 w-9 shrink-0 items-end justify-center rounded-md bg-accent pb-1.5 text-[10px] font-semibold text-primary"
          aria-hidden
        >
          {isPdf(document.version.file) ? "PDF" : "DOCX"}
        </span>
        <div className="grid min-w-0 flex-1 basis-56 gap-1">
          <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{document.type.name}</span>
          <span className="leading-snug font-semibold">{document.title}</span>
          <div className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
            <LanguageTags codes={document.languages} />
            <span className="ml-0.5">{versionMeta(document.version, t.locale)}</span>
          </div>
          {document.description && <p className="text-sm text-muted-foreground">{document.description}</p>}
        </div>
        <div className="ml-12 sm:ml-0">
          <FileButtons file={document.version.file} />
        </div>
      </div>
      {document.previous.length > 0 && (
        <details className="ml-12 text-sm">
          <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
            {t("Previous versions ({count})", { count: document.previous.length })}
          </summary>
          <ul className="mt-2 grid gap-1.5">
            {document.previous.map((version) => (
              <li key={version.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md bg-muted/50 px-3 py-1.5">
                <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">{t("Outdated")}</span>
                <span className="flex-1 text-muted-foreground">{versionMeta(version, t.locale)}</span>
                <FileButtons file={version.file} small />
              </li>
            ))}
          </ul>
        </details>
      )}
    </li>
  );
}

export function ProductDocuments({ id, documents, language }: { id?: string; documents: ProductDocument[]; language?: string }) {
  const t = useT();
  const [type, setType] = useState<string | null>(null);
  const sorted = sortDocuments(documents, language);
  const types = [...new Set(sorted.map((d) => d.type.name))];
  const shown = type ? sorted.filter((d) => d.type.name === type) : sorted;

  return (
    <section id={id} className="grid scroll-mt-20 gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SectionTitle icon={FileText} count={documents.length}>
          {t("Documents")}
        </SectionTitle>
        {types.length > 1 && (
          <div role="group" aria-label={t("Filter by type")} className="flex flex-wrap gap-1.5">
            {[null, ...types].map((name) => (
              <button
                key={name ?? "all"}
                type="button"
                aria-pressed={type === name}
                onClick={() => setType(name)}
                className={cn(
                  "rounded-full border px-3 py-1 text-sm transition",
                  type === name ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary",
                )}
              >
                {name ?? t("All")}
              </button>
            ))}
          </div>
        )}
      </div>
      {documents.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("No documents for this device yet.")}</p>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {shown.map((document) => (
            <DocumentCard key={document.id} document={document} />
          ))}
        </ul>
      )}
    </section>
  );
}
