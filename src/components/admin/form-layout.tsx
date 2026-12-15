// Zajednički raspored admin stranica za unos: glavna kolona i uska kolona desno (na širokom ekranu),
// beli paneli i sklopive sekcije za sporedne stvari, da glavni podaci budu odmah na vrhu.
import { cn } from "@/lib/utils";

/** Glavni sadržaj levo, sporedno (slika, gde se koristi, brisanje) desno. Na užem ekranu jedno ispod drugog. */
export function EditLayout({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="grid min-w-0 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="grid min-w-0 grid-cols-1 gap-6">{children}</div>
      {aside && <aside className="grid min-w-0 grid-cols-1 gap-6">{aside}</aside>}
    </div>
  );
}

/** Beli okvir sa naslovom. */
export function Panel({
  title,
  description,
  actions,
  children,
  className,
}: {
  title?: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("grid gap-4 rounded-xl border p-4 sm:p-5", className)}>
      {(title || description || actions) && (
        <div className="flex flex-wrap items-start gap-x-4 gap-y-1">
          <div className="grid min-w-0 flex-1 gap-1">
            {title && <h2 className="font-semibold">{title}</h2>}
            {description && <p className="text-sm text-muted-foreground">{description}</p>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

/** Sekcija koja se otvara klikom na naslov. Desno od naslova kratak opis stanja, npr. "3 of 3 linked". */
export function Collapsible({
  title,
  summary,
  defaultOpen = false,
  children,
}: {
  title: React.ReactNode;
  summary?: React.ReactNode;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  return (
    <details open={defaultOpen} className="group rounded-xl border">
      <summary className="flex cursor-pointer list-none items-center gap-3 rounded-xl px-4 py-3 hover:bg-muted/40 sm:px-5 [&::-webkit-details-marker]:hidden">
        <span aria-hidden className="text-muted-foreground transition-transform group-open:rotate-90">
          ›
        </span>
        <h2 className="font-semibold">{title}</h2>
        {summary !== undefined && <span className="ml-auto text-sm text-muted-foreground">{summary}</span>}
      </summary>
      <div className="grid gap-3 border-t px-4 py-4 sm:px-5">{children}</div>
    </details>
  );
}

/** Zelena poruka posle "Save & add next": šta je upravo sačuvano, sa linkom. */
export function SavedNotice({ children }: { children: React.ReactNode }) {
  return (
    <p role="status" className="rounded-md border border-green-600/30 bg-green-600/10 p-3 text-sm">
      {children}
    </p>
  );
}
