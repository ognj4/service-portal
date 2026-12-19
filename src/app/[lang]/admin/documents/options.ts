// Data for the document forms. Not a Server Action (no "use server").
import "server-only";
import { db } from "@/lib/db";

export function documentTypes() {
  return db.documentType.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true } });
}
