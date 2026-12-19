// Phone button in the header, next to the language. Picks the visitor's support number on the server
// (see the order in src/lib/support-phones.ts) and hands the whole list to the menu in the browser.
// Nothing is shown until at least one number is entered in Admin → Support phones.
import { cookies, headers } from "next/headers";
import { getCurrentUser } from "@/lib/auth/dal";
import { countryName, marketCountry } from "@/lib/i18n/config";
import { getLocale, getT } from "@/lib/i18n/server";
import { SUPPORT_COUNTRY_COOKIE, pickSupportPhone, supportPhoneKey } from "@/lib/support-phones";
import { supportPhones } from "@/lib/support-phones-queries";
import { SupportPhoneMenu, type SupportPhoneOption } from "./support-phone-menu";

export async function SupportPhoneButton({ className }: { className?: string }) {
  const [phones, user, locale, t, cookieStore, headerList] = await Promise.all([
    supportPhones(),
    getCurrentUser(),
    getLocale(),
    getT(),
    cookies(),
    headers(),
  ]);
  if (phones.length === 0) return null;
  const current = pickSupportPhone(phones, {
    chosen: cookieStore.get(SUPPORT_COUNTRY_COOKIE)?.value,
    userCountry: user?.countryCode,
    ipCountry: headerList.get("cf-ipcountry"),
    localeCountry: marketCountry(null, locale),
  });
  const options: SupportPhoneOption[] = phones.map((entry) => ({
    ...entry,
    key: supportPhoneKey(entry),
    label: entry.country ? countryName(entry.country, entry.country, locale) : t("International"),
  }));
  return <SupportPhoneMenu options={options} initialKey={current ? supportPhoneKey(current) : options[0].key} className={className} />;
}
