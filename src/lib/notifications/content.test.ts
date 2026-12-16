import { describe, expect, it } from "vitest";
import { createTranslator, messagesFor } from "@/lib/i18n/translate";
import { catalog } from "@/lib/i18n/catalog";
import { absoluteUrl, notificationEmail, notificationText, unreadSince, type NotificationSource } from "./content";

const en = createTranslator("en", messagesFor(catalog, "en"));
const sr = createTranslator("sr", messagesFor(catalog, "sr"));

describe("notificationEmail", () => {
  it("escapes HTML and builds the subject", () => {
    const email = notificationEmail({
      title: "SB-1: <Jet> & idle",
      message: "Line 1\nLine 2",
      url: "https://portal.test/service-info/1",
      settingsUrl: "https://portal.test/notifications",
      t: en,
    });
    expect(email.subject).toBe("Service Portal: SB-1: <Jet> & idle");
    expect(email.html).toContain("SB-1: &lt;Jet&gt; &amp; idle");
    expect(email.html).not.toContain("<Jet>");
    expect(email.text).toContain("Open in the portal: https://portal.test/service-info/1");
  });

  it("works without a message", () => {
    const email = notificationEmail({ title: "T", message: null, url: "u", settingsUrl: "s", t: en });
    expect(email.text.startsWith("T\n\nOpen in the portal: u")).toBe(true);
  });
});

describe("notificationEmail in Serbian", () => {
  it("translates the fixed text", () => {
    const email = notificationEmail({ title: "T", message: null, url: "u", settingsUrl: "s", t: sr });
    expect(email.subject).toBe("Servisni portal: T");
    expect(email.text).toContain("Otvori u portalu: u");
  });
});

describe("notificationText", () => {
  const base: NotificationSource = { kind: "DOCUMENT_VERSION", title: "Stored", message: null, serviceInfo: null, documentVersion: null };

  it("uses the translated title of the service info", () => {
    const n = { ...base, kind: "SERVICE_INFO" as const, serviceInfo: { number: "SB-1", title: "Kvar", titleEn: "Fault", summary: "Opis" } };
    expect(notificationText(n, en)).toEqual({ title: "SB-1: Fault", message: "Opis" });
    expect(notificationText(n, sr)).toEqual({ title: "SB-1: Kvar", message: "Opis" });
  });

  it("tells a new document from a new version", () => {
    const document = { title: "Uputstvo", titleEn: "Manual", description: null, versions: [{ id: "v1" }] };
    const first = { ...base, documentVersion: { id: "v1", versionLabel: "1.0", notes: null, document } };
    const second = { ...base, documentVersion: { id: "v2", versionLabel: "2.0", notes: "Fix", document } };
    expect(notificationText(first, en).title).toBe("New document: Manual");
    expect(notificationText(second, sr)).toEqual({ title: "Nova verzija dokumenta Uputstvo: 2.0", message: "Fix" });
  });

  it("falls back to the stored text", () => {
    expect(notificationText(base, en)).toEqual({ title: "Stored", message: null });
  });
});

describe("absoluteUrl", () => {
  it("joins base and path", () => {
    expect(absoluteUrl("https://a.test/", "/x")).toBe("https://a.test/x");
    expect(absoluteUrl("https://a.test", "x")).toBe("https://a.test/x");
  });
});

describe("unreadSince", () => {
  it("uses the later of seen and created", () => {
    const created = new Date("2026-01-01");
    const seen = new Date("2026-06-01");
    expect(unreadSince({ notificationsSeenAt: null, createdAt: created })).toBe(created);
    expect(unreadSince({ notificationsSeenAt: seen, createdAt: created })).toBe(seen);
  });
});
