import { describe, expect, it } from "vitest";
import { feedbackEmail, feedbackSchema, parseFeedbackKind, productLinkFromPath, safePagePath } from "./validation";

describe("safePagePath", () => {
  it("keeps portal paths", () => {
    expect(safePagePath("/products/abc?tab=parts")).toBe("/products/abc?tab=parts");
  });
  it("rejects other sites and junk", () => {
    expect(safePagePath("https://evil.example")).toBeNull();
    expect(safePagePath("//evil.example")).toBeNull();
    expect(safePagePath("/\\evil.example")).toBeNull();
    expect(safePagePath("")).toBeNull();
    expect(safePagePath(undefined)).toBeNull();
  });
});

describe("productLinkFromPath", () => {
  it("finds the device link on a device page", () => {
    expect(productLinkFromPath("/products/villager-123-kosilica?rev=abc")).toBe("villager-123-kosilica");
    expect(productLinkFromPath("/products/abc#parts")).toBe("abc");
  });
  it("ignores other pages", () => {
    expect(productLinkFromPath("/parts/abc")).toBeNull();
    expect(productLinkFromPath("/products")).toBeNull();
    expect(productLinkFromPath(null)).toBeNull();
  });
});

describe("parseFeedbackKind", () => {
  it("accepts only known kinds", () => {
    expect(parseFeedbackKind("SUGGESTION")).toBe("SUGGESTION");
    expect(parseFeedbackKind("BUG")).toBeNull();
    expect(parseFeedbackKind(undefined)).toBeNull();
  });
});

describe("feedbackSchema", () => {
  it("accepts a device problem with a device", () => {
    const parsed = feedbackSchema.safeParse({ kind: "DEVICE_ISSUE", productId: "p1", message: "  Motor stops after 5 min  " });
    expect(parsed.success && parsed.data).toEqual({
      kind: "DEVICE_ISSUE",
      productId: "p1",
      purchaseDate: null,
      serialNumber: null,
      message: "Motor stops after 5 min",
    });
  });
  it("keeps serial number and purchase date", () => {
    const parsed = feedbackSchema.safeParse({
      kind: "DEVICE_ISSUE",
      productId: "p1",
      serialNumber: " SN-2024-0042 ",
      purchaseDate: "mart 2025",
      message: "Motor stops",
    });
    expect(parsed.success && [parsed.data.kind === "DEVICE_ISSUE" && parsed.data.serialNumber, parsed.data.kind === "DEVICE_ISSUE" && parsed.data.purchaseDate]).toEqual(["SN-2024-0042", "mart 2025"]);
  });
  it("requires a device for a device problem", () => {
    const parsed = feedbackSchema.safeParse({ kind: "DEVICE_ISSUE", message: "Motor stops" });
    expect(!parsed.success && parsed.error.flatten().fieldErrors).toEqual({ productId: ["Choose the device."] });
  });
  it("accepts a suggestion without a device", () => {
    expect(feedbackSchema.safeParse({ kind: "SUGGESTION", message: "Add dark mode" }).success).toBe(true);
  });
  it("rejects unknown kind and too short message", () => {
    expect(feedbackSchema.safeParse({ kind: "SPAM", message: "Hello there" }).success).toBe(false);
    expect(feedbackSchema.safeParse({ kind: "SUGGESTION", message: "hi" }).success).toBe(false);
  });
});

describe("feedbackEmail", () => {
  it("includes author, device, photos and admin link", () => {
    const email = feedbackEmail({
      kind: "DEVICE_ISSUE",
      message: "Motor stops after 5 min",
      author: "Ana Petrović",
      company: "Servis d.o.o.",
      email: "ana@example.com",
      product: "Villager VLM 46 (12345)",
      serialNumber: "SN-42",
      purchaseDate: "mart 2025",
      imageCount: 2,
      pageUrl: "https://portal.example.com/products/1",
      adminUrl: "https://portal.example.com/admin/feedback",
    });
    expect(email.subject).toBe("Report a device problem: Villager VLM 46 (12345)");
    expect(email.text).toContain("Ana Petrović (Servis d.o.o.), ana@example.com");
    expect(email.text).toContain("Device: Villager VLM 46 (12345)");
    expect(email.text).toContain("Serial number: SN-42");
    expect(email.text).toContain("Purchased: mart 2025");
    expect(email.text).toContain("Photos: 2");
    expect(email.text).toContain("Page: https://portal.example.com/products/1");
    expect(email.text).toContain("All feedback: https://portal.example.com/admin/feedback");
  });
  it("leaves out empty lines for a suggestion", () => {
    const email = feedbackEmail({
      kind: "SUGGESTION",
      message: "Add dark mode",
      author: "Ana Petrović",
      company: "Servis d.o.o.",
      email: "ana@example.com",
      product: null,
      imageCount: 0,
      pageUrl: null,
      adminUrl: "https://portal.example.com/admin/feedback",
    });
    expect(email.subject).toBe("Feedback: Suggestion for improvement");
    expect(email.text).not.toContain("Device:");
    expect(email.text).not.toContain("Photos:");
    expect(email.text).not.toContain("Page:");
  });
});
