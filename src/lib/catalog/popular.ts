// "Popular" ispod pretrage na početnoj: najgledaniji uređaji i kategorije.
// Ovde je samo rangiranje (bez baze), da se lako testira; upiti su u popular-queries.ts.

export type PopularLink = { label: string; href: string };

type ViewedProduct = {
  id: string;
  label: string;
  href: string;
  /** Kategorije u kojima je uređaj (već proverene: vide se korisniku), sa gotovim linkom. */
  categories: PopularLink[];
};

/**
 * Prvo do `devices` najgledanijih uređaja, pa do `categories` kategorija čiji su uređaji
 * zajedno najviše gledani. `views`: broj pregleda po uređaju.
 */
export function rankPopular(
  views: Map<string, number>,
  products: ViewedProduct[],
  limits = { devices: 2, categories: 3 },
): PopularLink[] {
  const byViews = [...products]
    .filter((p) => views.has(p.id))
    .sort((a, b) => (views.get(b.id) ?? 0) - (views.get(a.id) ?? 0) || a.label.localeCompare(b.label));

  const categoryScores = new Map<string, { link: PopularLink; score: number }>();
  for (const product of byViews) {
    for (const category of product.categories) {
      const entry = categoryScores.get(category.href) ?? { link: category, score: 0 };
      entry.score += views.get(product.id) ?? 0;
      categoryScores.set(category.href, entry);
    }
  }
  const categories = [...categoryScores.values()]
    .sort((a, b) => b.score - a.score || a.link.label.localeCompare(b.link.label))
    .slice(0, limits.categories)
    .map((c) => c.link);

  const devices = byViews.slice(0, limits.devices).map(({ label, href }) => ({ label, href }));
  return [...devices, ...categories];
}
