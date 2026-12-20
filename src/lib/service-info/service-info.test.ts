import { describe, expect, it } from "vitest";
import { dateInputValue } from "@/lib/documents/documents";
import { ServiceInfoSchema, serviceInfoVisibleTo } from "./service-info";

const base = { number: " sb-2026-001 ", title: "Oil leak", type: "SERVICE_BULLETIN", summary: "", serialApplicability: "", issueDate: "", brandId: "", languages: "en,sr" };

describe("ServiceInfoSchema", () => {
  it("normalizes the number and empty fields", () => {
    expect(ServiceInfoSchema.parse(base)).toMatchObject({
      number: "SB-2026-001",
      summary: null,
      issueDate: null,
      brandId: null,
      languages: ["en", "sr"],
    });
  });
  it("rejects an unknown type and a bad date", () => {
    expect(ServiceInfoSchema.safeParse({ ...base, type: "OTHER" }).success).toBe(false);
    expect(ServiceInfoSchema.safeParse({ ...base, issueDate: "2026-13-45" }).success).toBe(false);
  });
  it("round-trips a date", () => {
    const parsed = ServiceInfoSchema.parse({ ...base, issueDate: "2026-12-13" });
    expect(dateInputValue(parsed.issueDate)).toBe("2026-12-13");
  });
});

describe("serviceInfoVisibleTo", () => {
  it("matches nothing for visitors", () => {
    expect(serviceInfoVisibleTo("VISITOR")).toEqual({ id: { in: [] } });
  });

  it("matches nothing for regular users (service info is staff only)", () => {
    expect(serviceInfoVisibleTo("USER")).toEqual({ id: { in: [] } });
  });

  it("shows published public and internal items to all staff", () => {
    for (const role of ["EMPLOYEE", "TECHNICIAN", "ADMIN", "SUPER_ADMIN"] as const) {
      expect(serviceInfoVisibleTo(role)).toMatchObject({ publishStatus: "PUBLISHED", visibility: { in: ["PUBLIC", "INTERNAL"] } });
    }
  });
});
