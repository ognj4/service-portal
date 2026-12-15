// Boja pločice bez slike: uvek ista za isti naziv. Sve nijanse su u narandžastom tonu portala,
// a malo se razlikuju da susedne pločice ne izgledaju potpuno isto.
const GRADIENTS = [
  "from-orange-400 to-orange-600",
  "from-orange-500 to-orange-700",
  "from-amber-500 to-orange-600",
  "from-orange-600 to-stone-800",
  "from-orange-500 to-stone-700",
] as const;

export function tileGradient(title: string): string {
  let hash = 0;
  for (const char of title.toLowerCase()) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return GRADIENTS[hash % GRADIENTS.length];
}
