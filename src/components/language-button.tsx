"use client";
// Izbor jezika sajta u zaglavlju: RS / EN / SI.
// Izbor se pamti u kolačiću i na nalogu, pa se stranica ponovo učita na novom jeziku
// (adresa ostaje ista, proxy bira jezik po kolačiću).
import { useTransition } from "react";
import { Globe } from "lucide-react";
import { setLanguage } from "@/lib/i18n/actions";
import { useT } from "@/lib/i18n/client";
import { LOCALES, LOCALE_LABELS, LOCALE_NAMES, isLocale } from "@/lib/i18n/config";
import { cn } from "@/lib/utils";

export function LanguageButton({ className }: { className?: string }) {
  const t = useT();
  const [pending, startTransition] = useTransition();

  return (
    <label
      title={t("Language")}
      className={cn(
        "relative flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-stone-700 pr-1 pl-2.5 text-sm font-medium text-stone-200 transition focus-within:ring-2 focus-within:ring-white/40 hover:bg-white/10 hover:text-white",
        pending && "opacity-60",
        className,
      )}
    >
      <Globe className="size-4" aria-hidden />
      <span className="sr-only">{t("Language")}</span>
      <select
        value={t.locale}
        disabled={pending}
        onChange={(event) => {
          const locale = event.target.value;
          if (!isLocale(locale) || locale === t.locale) return;
          startTransition(async () => {
            await setLanguage(locale);
            window.location.reload();
          });
        }}
        className="cursor-pointer appearance-none bg-transparent pr-1 outline-none [&>option]:text-stone-900"
      >
        {LOCALES.map((locale) => (
          <option key={locale} value={locale} lang={locale} title={LOCALE_NAMES[locale]}>
            {LOCALE_LABELS[locale]}
          </option>
        ))}
      </select>
    </label>
  );
}
