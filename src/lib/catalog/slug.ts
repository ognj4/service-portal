// A "slug" is a URL part made from a name: "Akumulatorska bušilica" → "akumulatorska-busilica".
// Only lower case letters without accents, digits and dashes, so the URL works everywhere and is easy to type.

const SERBIAN: Record<string, string> = { đ: "dj", Đ: "dj" };

export function slugify(text: string): string {
  return text
    .replace(/[đĐ]/g, (ch) => SERBIAN[ch] ?? ch)
    .normalize("NFD") // "š" becomes "s" + an accent mark, which we remove below
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
