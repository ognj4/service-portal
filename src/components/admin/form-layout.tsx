// Shared layout for admin edit pages: a main column and a narrow column on the right (on wide screens),
// white panels and collapsible sections for secondary things, so the main details are right at the top.
import { cn } from "@/lib/utils";

/** Main content on the left, secondary (image, where used, delete) on the right. On narrow screens one below the other. */
export function EditLayout({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="grid min-w-0 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="grid min-w-0 grid-cols-1 gap-6">{children}</div>
      {aside && <aside className="grid min-w-0 grid-cols-1 gap-6">{aside}</aside>}
    </div>
  );
}

/** White frame with a title. */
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

/** Section that opens on a click on its title. To the right of the title a short status, e.g. "3 of 3 linked". */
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

/** Green message after "Save & add next": what was just saved, with a link. */
export function SavedNotice({ children }: { children: React.ReactNode }) {
  return (
    <p role="status" className="rounded-md border border-green-600/30 bg-green-600/10 p-3 text-sm">
      {children}
    </p>
  );
}
