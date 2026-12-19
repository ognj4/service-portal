import { db } from "@/lib/db";
import { SavedNotice } from "@/components/admin/form-layout";
import { getT } from "@/lib/i18n/server";

/** Message after "Save & add next": which category was just saved. */
export async function SavedName({ id }: { id?: string }) {
  if (!id) return null;
  const [t, saved] = await Promise.all([getT(), db.partCategory.findUnique({ where: { id }, select: { name: true } })]);
  if (!saved) return null;
  return (
    <SavedNotice>
      {t("Saved:")} <span className="font-medium">{saved.name}</span>. {t("Enter the next category.")}
    </SavedNotice>
  );
}
