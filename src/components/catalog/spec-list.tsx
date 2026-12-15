// Specifikacije u kartici (naziv levo, vrednost desno). Prvih nekoliko je uvek vidljivo,
// ostale se otvaraju klikom na "Show all".
import { ListChecks } from "lucide-react";

export type SpecItem = { id: string; label: string; value: string };

const VISIBLE = 8;

function Rows({ items }: { items: SpecItem[] }) {
  return items.map((item) => (
    <div key={item.id} className="flex items-baseline justify-between gap-4 border-b py-2 last:border-b-0">
      <dt className="text-muted-foreground">{item.label}</dt>
      <dd className="text-right font-medium">{item.value}</dd>
    </div>
  ));
}

export function SpecList({ items }: { items: SpecItem[] }) {
  if (items.length === 0) return null;
  const visible = items.slice(0, VISIBLE);
  const rest = items.slice(VISIBLE);
  return (
    <section aria-label="Specifications" className="rounded-xl border px-4 py-2 text-sm">
      <h2 className="flex items-center gap-2 py-1.5 text-xs font-medium tracking-wide text-muted-foreground uppercase">
        <ListChecks className="size-4 text-primary" aria-hidden /> Specifications
      </h2>
      <dl>
        <Rows items={visible} />
      </dl>
      {rest.length > 0 && (
        <details className="group">
          <summary className="cursor-pointer list-none py-2 text-sm font-medium text-primary hover:underline group-open:hidden">
            Show all specifications ({items.length})
          </summary>
          <dl className="border-t">
            <Rows items={rest} />
          </dl>
        </details>
      )}
    </section>
  );
}
