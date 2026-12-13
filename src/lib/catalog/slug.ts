// "Slug" je deo adrese napravljen od naziva: "Akumulatorska bušilica" → "akumulatorska-busilica".
// Samo mala slova bez kvačica, brojevi i crtice, da adresa radi svuda i lako se prepiše.

const SERBIAN: Record<string, string> = { đ: "dj", Đ: "dj" };

export function slugify(text: string): string {
  return text
    .replace(/[đĐ]/g, (ch) => SERBIAN[ch] ?? ch)
    .normalize("NFD") // "š" postaje "s" + kvačica, pa kvačicu brišemo ispod
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
