// Dugme za jezik sajta u zaglavlju. Za sada je sajt samo na engleskom, pa dugme samo
// najavljuje da drugi jezici stižu (prevodi se rade kasnije).
import { Globe } from "lucide-react";
import { Button } from "@/components/ui/button";

export function LanguageButton() {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      aria-disabled
      title="Language: English. More languages coming soon."
      aria-label="Language: English. More languages coming soon."
      className="cursor-default border border-stone-700 text-stone-200 hover:bg-white/10 hover:text-white"
    >
      <Globe className="size-4" aria-hidden />
      EN
    </Button>
  );
}
