"use client";
// Pick several devices with search (name, model designation, article number or brand).
// The chosen devices go into the form as hidden `name` fields (IDs).
import { useEffect, useRef, useState, useTransition } from "react";
import { X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useT } from "@/lib/i18n/client";

export type PickedProduct = { id: string; name: string; articleNumber: string; modelDesignation: string; brand: string };

export function ProductPicker({
  name,
  value,
  onChange,
  search,
  label,
}: {
  name: string;
  value: PickedProduct[];
  onChange: (next: PickedProduct[]) => void;
  search: (query: string) => Promise<PickedProduct[]>;
  label: string;
}) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PickedProduct[]>([]);
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const lastQuery = useRef("");

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    const timer = setTimeout(() => {
      lastQuery.current = q;
      startTransition(async () => {
        const found = await search(q);
        if (lastQuery.current === q) setResults(found);
      });
    }, 250);
    return () => clearTimeout(timer);
  }, [query, search]);

  const selectedIds = new Set(value.map((p) => p.id));
  const visible = query.trim().length < 2 ? [] : results.filter((p) => !selectedIds.has(p.id));

  const add = (product: PickedProduct) => {
    onChange([...value, product]);
    setQuery("");
    setResults([]);
  };

  return (
    <div className="grid gap-2">
      {value.map((p) => (
        <input key={p.id} type="hidden" name={name} value={p.id} />
      ))}
      <div className="relative">
        <Input
          aria-label={label}
          placeholder={t("Search by name, model, article number or brand…")}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              if (visible[0]) add(visible[0]);
            }
            if (e.key === "Escape") setOpen(false);
          }}
        />
        {open && query.trim().length >= 2 && (
          <ul className="absolute z-20 mt-1 max-h-72 w-full overflow-y-auto rounded-md border bg-card text-sm shadow-lg">
            {visible.length === 0 ? (
              <li className="px-3 py-2 text-muted-foreground">{pending ? t("Searching…") : t("No matching devices.")}</li>
            ) : (
              visible.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    className="grid w-full px-3 py-2 text-left hover:bg-muted"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => add(p)}
                  >
                    <span className="font-medium">{p.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {p.brand} · {p.modelDesignation} · <span className="font-mono">{p.articleNumber}</span>
                    </span>
                  </button>
                </li>
              ))
            )}
          </ul>
        )}
      </div>
      {value.length > 0 ? (
        <ul className="flex flex-wrap gap-2">
          {value.map((p) => (
            <li key={p.id} className="flex items-center gap-1 rounded-full border bg-muted/40 py-1 pr-1 pl-3 text-sm">
              <span>
                {p.name} <span className="font-mono text-xs text-muted-foreground">{p.articleNumber}</span>
              </span>
              <button
                type="button"
                aria-label={t("Remove {name}", { name: p.name })}
                className="rounded-full p-1 hover:bg-muted"
                onClick={() => onChange(value.filter((x) => x.id !== p.id))}
              >
                <X className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-muted-foreground">{t("No devices selected.")}</p>
      )}
    </div>
  );
}
