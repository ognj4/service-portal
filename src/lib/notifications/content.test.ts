import { describe, expect, it } from "vitest";
import { absoluteUrl, notificationEmail, unreadSince } from "./content";

describe("notificationEmail", () => {
  it("escapes HTML and builds the subject", () => {
    const email = notificationEmail({
      title: "SB-1: <Jet> & idle",
      message: "Line 1\nLine 2",
      url: "https://portal.test/service-info/1",
      settingsUrl: "https://portal.test/notifications",
    });
    expect(email.subject).toBe("Service Portal: SB-1: <Jet> & idle");
    expect(email.html).toContain("SB-1: &lt;Jet&gt; &amp; idle");
    expect(email.html).not.toContain("<Jet>");
    expect(email.text).toContain("Open in the portal: https://portal.test/service-info/1");
  });

  it("works without a message", () => {
    const email = notificationEmail({ title: "T", message: null, url: "u", settingsUrl: "s" });
    expect(email.text.startsWith("T\n\nOpen in the portal: u")).toBe(true);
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
