// Boja pločice bez slike: uvek ista za isti naziv, da se brendovi i kategorije lako razlikuju.
const GRADIENTS = [
  "from-orange-500 to-amber-600",
  "from-sky-500 to-blue-700",
  "from-emerald-500 to-teal-600",
  "from-violet-500 to-purple-700",
  "from-rose-500 to-red-600",
  "from-amber-400 to-lime-600",
  "from-cyan-500 to-sky-700",
  "from-fuchsia-500 to-pink-600",
] as const;

export function tileGradient(title: string): string {
  let hash = 0;
  for (const char of title.toLowerCase()) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return GRADIENTS[hash % GRADIENTS.length];
}
