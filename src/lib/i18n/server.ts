// Language and translations on the server.
// In pages and components the language comes from the URL (/[lang]/..., added by the proxy),
// and in Server Actions and Route Handlers, where that isn't available, from the cookie and browser language.
import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { lang } from "next/root-params";
import { catalog } from "./catalog";
import { LOCALE_COOKIE, isLocale, resolveLocale, type Locale } from "./config";
import type { Metadata } from "next";
import { createTranslator, messagesFor, type MessageKey, type Translator } from "./translate";
import type { Messages } from "./types";

/** Request language from the cookie and Accept-Language (for Server Actions and Route Handlers). */
export async function requestLocale(): Promise<Locale> {
  const [cookieStore, headerList] = await Promise.all([cookies(), headers()]);
  return resolveLocale(cookieStore.get(LOCALE_COOKIE)?.value, headerList.get("accept-language"));
}

/** Current language. Works anywhere on the server: in a page, a Server Action and a Route Handler. */
export async function getLocale(): Promise<Locale> {
  let fromPath: string | undefined;
  try {
    fromPath = await lang();
  } catch {
    // Server Action or Route Handler: there are no root params here.
    return requestLocale();
  }
  return isLocale(fromPath) ? fromPath : requestLocale();
}

const messagesCache = new Map<Locale, Messages>();

/** Translations for one language (built once per process). */
export function getMessages(locale: Locale): Messages {
  let messages = messagesCache.get(locale);
  if (!messages) {
    messages = messagesFor(catalog, locale);
    messagesCache.set(locale, messages);
  }
  return messages;
}

/** Translation into a given language (e.g. an email in the recipient's language). */
export const translatorFor = cache((locale: Locale) => createTranslator(locale, getMessages(locale)));

/** Translate function for the current language: const t = await getT(); t("Sign out"). */
export async function getT(): Promise<Translator> {
  return translatorFor(await getLocale());
}

/** Tab title: pageMetadata("Products", "Admin") → "Proizvodi · Admin · Servisni portal". */
export async function pageMetadata(...parts: MessageKey[]): Promise<Metadata> {
  const t = await getT();
  return { title: [...parts.map((part) => t(part)), t("Service Portal")].join(" · ") };
}
