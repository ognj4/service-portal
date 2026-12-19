// All site text translations, by area. The key is the English text from the code.
// New text: use t("...") in the code, then add the key here with [Serbian, Slovenian].
// TypeScript reports an error if t("...") uses a key that isn't in the catalog.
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
