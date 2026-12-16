// Jezik i prevodi na serveru.
// U stranicama i komponentama jezik dolazi iz adrese (/[lang]/..., proxy je dodaje sam),
// a u Server Action-ima i Route Handler-ima, gde toga nema, iz kolačića i jezika browsera.
import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { lang } from "next/root-params";
import { catalog } from "./catalog";
import { LOCALE_COOKIE, isLocale, resolveLocale, type Locale } from "./config";
import type { Metadata } from "next";
import { createTranslator, messagesFor, type MessageKey, type Translator } from "./translate";
import type { Messages } from "./types";

/** Jezik zahteva iz kolačića i Accept-Language (za Server Action-e i Route Handler-e). */
export async function requestLocale(): Promise<Locale> {
  const [cookieStore, headerList] = await Promise.all([cookies(), headers()]);
  return resolveLocale(cookieStore.get(LOCALE_COOKIE)?.value, headerList.get("accept-language"));
}

/** Trenutni jezik. Radi svuda na serveru: u stranici, Server Action-u i Route Handler-u. */
export async function getLocale(): Promise<Locale> {
  let fromPath: string | undefined;
  try {
    fromPath = await lang();
  } catch {
    // Server Action ili Route Handler: root params tu ne postoje.
    return requestLocale();
  }
  return isLocale(fromPath) ? fromPath : requestLocale();
}

const messagesCache = new Map<Locale, Messages>();

/** Prevodi za jedan jezik (pravi se jednom po procesu). */
export function getMessages(locale: Locale): Messages {
  let messages = messagesCache.get(locale);
  if (!messages) {
    messages = messagesFor(catalog, locale);
    messagesCache.set(locale, messages);
  }
  return messages;
}

/** Prevod na zadati jezik (npr. mejl na jeziku primaoca). */
export const translatorFor = cache((locale: Locale) => createTranslator(locale, getMessages(locale)));

/** Funkcija za prevod na trenutnom jeziku: const t = await getT(); t("Sign out"). */
export async function getT(): Promise<Translator> {
  return translatorFor(await getLocale());
}

/** Naslov taba: pageMetadata("Products", "Admin") → "Proizvodi · Admin · Servisni portal". */
export async function pageMetadata(...parts: MessageKey[]): Promise<Metadata> {
  const t = await getT();
  return { title: [...parts.map((part) => t(part)), t("Service Portal")].join(" · ") };
}
