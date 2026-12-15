// Dokumenti na stranici uređaja, grupisani po vrsti: naziv, jezici, verzija, veličina,
// dugmad za pregled (PDF u novom tabu) i preuzimanje, i starije verzije označene kao zastarele.
import { Download, Eye, FileText } from "lucide-react";
import { SectionTitle } from "./section-title";
import { formatIssueDate, languageNames } from "@/lib/documents/documents";
import { formatBytes } from "@/lib/storage/file-type";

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
  /** Trenutna verzija. */
  version: Version;
  /** Starije verzije, od novije ka starijoj. */
  previous: Version[];
};

const buttonClass =
  "inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-medium hover:border-primary";

function FileButtons({ file, small }: { file: Version["file"]; small?: boolean }) {
  const isPdf = file.mimeType === "application/pdf";
  const cls = small ? buttonClass.replace("px-3 py-1.5", "px-2 py-1") : buttonClass;
  return (
    <div className="flex gap-2">
      {isPdf && (
        <a href={`/api/files/${file.id}`} target="_blank" rel="noreferrer" className={cls}>
          <Eye className="size-4" aria-hidden /> View
        </a>
      )}
      <a href={`/api/files/${file.id}?download`} className={cls}>
        <Download className="size-4" aria-hidden /> Download
      </a>
    </div>
  );
}

function versionMeta(version: Version): string {
  const isPdf = version.file.mimeType === "application/pdf";
  return [
    `Version ${version.versionLabel}`,
    version.issueDate && formatIssueDate(version.issueDate),
    `${isPdf ? "PDF" : "DOCX"}, ${formatBytes(version.file.sizeBytes)}`,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function ProductDocuments({ documents }: { documents: ProductDocument[] }) {
  const groups = new Map<string, ProductDocument[]>();
  for (const document of [...documents].sort(
    (a, b) => a.type.sortOrder - b.type.sortOrder || a.type.name.localeCompare(b.type.name) || a.title.localeCompare(b.title),
  )) {
    groups.set(document.type.name, [...(groups.get(document.type.name) ?? []), document]);
  }

  return (
    <section id="documents" className="grid scroll-mt-4 gap-3">
      <SectionTitle icon={FileText} color="green">Documents</SectionTitle>
      {documents.length === 0 ? (
        <p className="text-sm text-muted-foreground">No documents for this device yet.</p>
      ) : (
        <div className="grid gap-4">
          {[...groups].map(([typeName, items]) => (
            <div key={typeName} className="grid gap-2">
              <h3 className="text-sm font-medium text-muted-foreground">{typeName}</h3>
              <ul className="divide-y rounded-xl border">
                {items.map((document) => {
                  const languages = languageNames(document.languages);
                  return (
                    <li key={document.id} className="grid gap-3 px-4 py-3">
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                        <FileText className="size-5 shrink-0 text-primary" aria-hidden />
                        <div className="grid min-w-0 flex-1 gap-0.5">
                          <span className="font-medium">{document.title}</span>
                          <span className="text-sm text-muted-foreground">
                            {languages && `${languages} · `}
                            {versionMeta(document.version)}
                          </span>
                          {document.description && <span className="text-sm">{document.description}</span>}
                        </div>
                        <FileButtons file={document.version.file} />
                      </div>
                      {document.previous.length > 0 && (
                        <details className="ml-9 text-sm">
                          <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
                            Previous versions ({document.previous.length})
                          </summary>
                          <ul className="mt-2 grid gap-2">
                            {document.previous.map((version) => (
                              <li
                                key={version.id}
                                className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md bg-muted/40 px-3 py-2"
                              >
                                <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-700">
                                  Outdated
                                </span>
                                <span className="flex-1 text-muted-foreground">{versionMeta(version)}</span>
                                <FileButtons file={version.file} small />
                              </li>
                            ))}
                          </ul>
                        </details>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
