"use client";
// Search box with suggestions while typing. After two letters it asks /api/suggest and opens
// a box with the first few results (thumbnail, name, code), grouped by kind:
// devices, documents, service info, parts. A click or arrows + Enter open that page; Enter with nothing chosen submits the form as before (full list).
// Without JavaScript it stays a plain field in the form.
import { useEffect, useId, useRef, useState, type ComponentProps, type KeyboardEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileText, ImageIcon, Info, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  SUGGEST_MIN_LENGTH,
  SUGGESTION_GROUPS,
  type SuggestResponse,
  type SuggestScope,
  type Suggestion,
  type SuggestionKind,
} from "@/lib/catalog/suggest";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/client";

const DEBOUNCE_MS = 200;

type Props = Omit<ComponentProps<"input">, "type" | "onChange" | "value"> & {
  scope: SuggestScope;
  /** Wrapper classes (width in the form). */
  wrapperClassName?: string;
};

export function SearchSuggest({ scope, wrapperClassName, className, defaultValue, onKeyDown, onFocus, ...inputProps }: Props) {
  const router = useRouter();
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const t = useT();
  const [value, setValue] = useState(typeof defaultValue === "string" ? defaultValue : "");
  const [result, setResult] = useState<SuggestResponse | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  const query = value.trim();
  const ready = query.length >= SUGGEST_MIN_LENGTH;
  // While the answer for a new query is on its way, the previous results stay visible (a bit faded).
  const loading = ready && result?.query !== query;

  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        // The language is in the URL only for the browser cache (the answer depends on the language).
        const params = new URLSearchParams({ q: query, scope, lang: t.locale });
        const response = await fetch(`/api/suggest?${params}`, { signal: controller.signal });
        const data: SuggestResponse = response.ok ? await response.json() : { query, items: [] };
        setResult({ query, items: data.items });
        setActive(-1);
      } catch (error) {
        if ((error as Error).name !== "AbortError") setResult({ query, items: [] });
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, ready, scope, t.locale]);

  const items = ready ? (result?.items ?? []) : [];
  // The last row "Show all results" is the same as Enter with nothing chosen.
  const optionCount = items.length + 1;
  const showList = open && ready;

  function close() {
    setOpen(false);
    setActive(-1);
  }

  function submitForm() {
    close();
    inputRef.current?.form?.requestSubmit();
  }

  function go(item: Suggestion) {
    close();
    router.push(item.href);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    onKeyDown?.(event);
    if (event.defaultPrevented) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (!ready) return;
      event.preventDefault();
      setOpen(true);
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((current) => {
        const next = current + step;
        if (next < -1) return optionCount - 1;
        if (next >= optionCount) return -1;
        return next;
      });
    } else if (event.key === "Enter" && showList && active >= 0) {
      event.preventDefault();
      if (active < items.length) go(items[active]);
      else submitForm();
    } else if (event.key === "Escape" && showList) {
      event.preventDefault();
      close();
    }
  }

  const optionId = (index: number) => `${listId}-option-${index}`;

  return (
    <div className={cn("relative w-full", wrapperClassName)}>
      <Input
        {...inputProps}
        ref={inputRef}
        type="search"
        value={value}
        autoComplete="off"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showList}
        aria-controls={listId}
        aria-activedescendant={showList && active >= 0 ? optionId(active) : undefined}
        className={className}
        onChange={(event) => {
          setValue(event.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={(event) => {
          onFocus?.(event);
          setOpen(true);
        }}
        onBlur={close}
        onKeyDown={handleKeyDown}
      />
      {showList && (
        <div
          id={listId}
          role="listbox"
          aria-label={t("Suggestions")}
          // A click in the box must not take focus off the field before the link opens.
          onMouseDown={(event) => event.preventDefault()}
          className="absolute inset-x-0 top-full z-50 mt-1 overflow-hidden rounded-lg border bg-popover text-popover-foreground shadow-lg"
        >
          {items.length === 0 ? (
            <p className="px-4 py-3 text-sm text-muted-foreground">{loading ? t("Searching…") : t("Nothing found for “{query}”.", { query })}</p>
          ) : (
            <ul className={cn("max-h-[60vh] overflow-y-auto py-1 transition-opacity", loading && "opacity-60")}>
              {items.map((item, index) => {
                const firstOfKind = index === 0 || items[index - 1].kind !== item.kind;
                return (
                  <li key={item.href} role="presentation">
                    {scope === "all" && firstOfKind && (
                      <div className="px-4 pt-2 pb-1 text-xs font-medium text-muted-foreground uppercase">
                        {t(SUGGESTION_GROUPS[item.kind])}
                      </div>
                    )}
                    <Link
                      id={optionId(index)}
                      href={item.href}
                      prefetch={false}
                      role="option"
                      aria-selected={active === index}
                      tabIndex={-1}
                      onClick={close}
                      onMouseEnter={() => setActive(index)}
                      className={cn("flex items-center gap-3 px-4 py-2", active === index && "bg-accent")}
                    >
                      <Thumbnail fileId={item.imageFileId} kind={item.kind} />
                      <span className="grid min-w-0 flex-1">
                        <span className="truncate text-sm font-medium">{item.title}</span>
                        <span className="truncate font-mono text-xs text-muted-foreground">{item.code}</span>
                        {item.detail && <span className="truncate text-xs text-muted-foreground">{item.detail}</span>}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
          <button
            id={optionId(items.length)}
            type="button"
            role="option"
            aria-selected={active === items.length}
            tabIndex={-1}
            onClick={submitForm}
            onMouseEnter={() => setActive(items.length)}
            className={cn(
              "flex w-full items-center gap-2 border-t px-4 py-2.5 text-left text-sm text-primary",
              active === items.length && "bg-accent",
            )}
          >
            <Search className="size-4" aria-hidden />
            {t("Show all results for “{query}”", { query })}
          </button>
        </div>
      )}
    </div>
  );
}

const KIND_ICONS: Partial<Record<SuggestionKind, { icon: typeof FileText; className: string }>> = {
  document: { icon: FileText, className: "bg-accent text-primary" },
  "service-info": { icon: Info, className: "bg-accent text-primary" },
};

function Thumbnail({ fileId, kind }: { fileId: string | null; kind: SuggestionKind }) {
  if (!fileId) {
    const { icon: Icon, className } = KIND_ICONS[kind] ?? { icon: ImageIcon, className: "bg-muted/40 text-muted-foreground" };
    return (
      <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-md border", className)}>
        <Icon className="size-4" aria-hidden />
      </span>
    );
  }
  return (
    <span className="relative size-10 shrink-0 overflow-hidden rounded-md border bg-white">
      <Image src={`/api/files/${fileId}`} alt="" fill sizes="40px" unoptimized className="object-contain p-0.5" />
    </span>
  );
}
