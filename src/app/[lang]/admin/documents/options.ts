// Podaci za forme dokumenata. Nije Server Action (nema "use server").
import "server-only";
import { db } from "@/lib/db";

export function documentTypes() {
  return db.documentType.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true } });
}
