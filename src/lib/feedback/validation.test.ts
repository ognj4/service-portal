import { describe, expect, it } from "vitest";
import { feedbackEmail, feedbackSchema, safePagePath } from "./validation";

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

describe("feedbackSchema", () => {
  it("accepts a normal message", () => {
    const parsed = feedbackSchema.safeParse({ kind: "BUG", message: "  Drawing does not open  " });
    expect(parsed.success && parsed.data.message).toBe("Drawing does not open");
  });
  it("rejects unknown kind and too short message", () => {
    expect(feedbackSchema.safeParse({ kind: "SPAM", message: "Hello there" }).success).toBe(false);
    expect(feedbackSchema.safeParse({ kind: "IDEA", message: "hi" }).success).toBe(false);
  });
});

describe("feedbackEmail", () => {
  it("includes author, page and admin link", () => {
    const email = feedbackEmail({
      kind: "DATA_ERROR",
      message: "Part 123 has wrong code",
      author: "Ana Petrović",
      company: "Servis d.o.o.",
      pageUrl: "https://portal.example.com/parts/1",
      adminUrl: "https://portal.example.com/admin/feedback",
    });
    expect(email.subject).toBe("Feedback: Wrong or missing data");
    expect(email.text).toContain("Ana Petrović (Servis d.o.o.)");
    expect(email.text).toContain("Page: https://portal.example.com/parts/1");
    expect(email.text).toContain("Part 123 has wrong code");
  });
});
