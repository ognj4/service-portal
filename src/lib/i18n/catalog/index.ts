// Svi prevodi tekstova sajta, po oblastima. Ključ je engleski tekst iz koda.
// Novi tekst: u kodu t("..."), pa ovde ključ sa [srpski, slovenački].
// TypeScript javlja grešku ako t("...") koristi ključ koga nema u katalogu.
import type { CatalogEntry } from "../types";
import auth from "./auth";
import common from "./common";
import publicSite from "./public";
import admin from "./admin";

export const catalog = {
  ...common,
  ...auth,
  ...publicSite,
  ...admin,
} satisfies Record<string, CatalogEntry>;

export type Catalog = typeof catalog;
