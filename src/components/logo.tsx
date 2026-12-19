// Portal logo: a documentation sheet with a gear (service). The same drawing is the tab icon
// (src/app/icon.svg, favicon.ico, apple-icon.png); if you change it, change those files too.
import { getT } from "@/lib/i18n/server";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn("size-7 shrink-0", className)} aria-hidden>
      <rect width="64" height="64" rx="14" fill="var(--primary)" />
      <path d="M17 12h21l9 9v31a2 2 0 0 1-2 2H17a2 2 0 0 1-2-2V14a2 2 0 0 1 2-2Z" fill="#fff" />
      <path d="M38 12v7a2 2 0 0 0 2 2h7" fill="#fbd3b0" />
      <path fill="var(--primary)" fillRule="evenodd" d={GEAR} />
    </svg>
  );
}

export async function Logo({ className, textClassName }: { className?: string; textClassName?: string }) {
  const t = await getT();
  return (
    <span className={cn("flex items-center gap-2", className)}>
      <LogoMark />
      <span className={cn("font-semibold whitespace-nowrap", textClassName)}>{t("Service Portal")}</span>
    </span>
  );
}

const GEAR =
  "M32.80,28.84 L35.19,26.47 L37.19,27.30 L37.20,30.66 L38.34,31.80 L41.70,31.81 L42.53,33.81 L40.16,36.20 L40.16,37.80 L42.53,40.19 L41.70,42.19 L38.34,42.20 L37.20,43.34 L37.19,46.70 L35.19,47.53 L32.80,45.16 L31.20,45.16 L28.81,47.53 L26.81,46.70 L26.80,43.34 L25.66,42.20 L22.30,42.19 L21.47,40.19 L23.84,37.80 L23.84,36.20 L21.47,33.81 L22.30,31.81 L25.66,31.80 L26.80,30.66 L26.81,27.30 L28.81,26.47 L31.20,28.84 Z M32 33.2a3.8 3.8 0 1 0 0 7.6a3.8 3.8 0 1 0 0-7.6Z";
