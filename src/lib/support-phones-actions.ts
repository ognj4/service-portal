"use server";
// Remembers the country picked in the phone menu in the header (cookie for this browser).
import { cookies } from "next/headers";
import { INTERNATIONAL, SUPPORT_COUNTRY_COOKIE, SUPPORT_COUNTRY_COOKIE_MAX_AGE } from "./support-phones";

export async function setSupportCountry(key: string): Promise<void> {
  if (key !== INTERNATIONAL && !/^[A-Z]{2}$/.test(key)) return;
  (await cookies()).set(SUPPORT_COUNTRY_COOKIE, key, { path: "/", maxAge: SUPPORT_COUNTRY_COOKIE_MAX_AGE, sameSite: "lax" });
}
