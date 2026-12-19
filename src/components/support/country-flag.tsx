// Small country flag (18×12) drawn in SVG, because Windows doesn't show emoji flags.
// Simplified drawings of the countries in the portal; any other country shows its code, the international number a globe.
import { Globe } from "lucide-react";
import { cn } from "@/lib/utils";

function stripes(colors: [string, string, string]) {
  return colors.map((color, i) => <rect key={i} y={i * 4} width="18" height="4" fill={color} />);
}

const FLAGS: Record<string, React.ReactNode> = {
  RS: stripes(["#c6363c", "#0c4076", "#ffffff"]),
  SI: stripes(["#ffffff", "#005ce5", "#ed1c24"]),
  HR: stripes(["#ff0000", "#ffffff", "#171796"]),
  BA: (
    <>
      <rect width="18" height="12" fill="#002395" />
      <path d="M5 0h8v12z" fill="#fecb00" />
    </>
  ),
  ME: (
    <>
      <rect width="18" height="12" fill="#c6a414" />
      <rect x="1" y="1" width="16" height="10" fill="#d3000f" />
      <circle cx="9" cy="6" r="2" fill="#c6a414" />
    </>
  ),
  MK: (
    <>
      <rect width="18" height="12" fill="#d20000" />
      <path d="M9 6 0 0h3zM9 6 18 0h-3zM9 6 0 12h3zM9 6 18 12h-3zM9 6 0 4.5v3zM9 6l9-1.5v3zM9 6 7.5 0h3zM9 6l-1.5 6h3z" fill="#ffe600" />
      <circle cx="9" cy="6" r="2" fill="#ffe600" stroke="#d20000" strokeWidth=".6" />
    </>
  ),
};

export function CountryFlag({ country, className }: { country: string | null; className?: string }) {
  if (!country) return <Globe className={cn("size-3.5 shrink-0", className)} aria-hidden />;
  const flag = FLAGS[country];
  if (!flag) {
    return (
      <span className={cn("inline-flex h-3 min-w-[1.125rem] shrink-0 items-center justify-center rounded-[2px] bg-white/15 text-[8px] font-bold", className)} aria-hidden>
        {country}
      </span>
    );
  }
  return (
    <svg viewBox="0 0 18 12" className={cn("h-3 w-[1.125rem] shrink-0 rounded-[2px] ring-1 ring-black/30", className)} aria-hidden>
      {flag}
    </svg>
  );
}
