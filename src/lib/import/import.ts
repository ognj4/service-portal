// Uvoz iz Excela/CSV-a: čitanje fajla, stanje baze, plan i izvršenje.
// Pregled i uvoz rade isto: fajl se čita i proverava iznova, pa se uvozi tačno ono što je
// pregledano, prema trenutnom stanju baze. Sve izmene idu u jednoj transakciji (sve ili ništa).
import "server-only";
import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { partSlugs, productSlugs } from "@/lib/catalog/link-lookup";
import { NEW_ID_PREFIX, buildPlan, canApply, collectKeys, parseProductPartsSheet, parseSheets, productWebshopCodes, type Change, type Issue, type Options, type Plan, type SheetSummary, type Snapshot } from "./plan";
import { ImportFileError, MAX_IMPORT_BYTES, MAX_IMPORT_ROWS, readImportFile } from "./read-file";

/** Ono što ide u browser: pregled bez internih operacija, sa ograničenim brojem redova. */
export type ImportPreview = {
  fileName: string;
  sha256: string;
  sheets: SheetSummary[];
  issues: Issue[];
  changes: Change[];
  totalIssues: number;
  totalChanges: number;
  canApply: boolean;
};

const PREVIEW_LIMIT = 500;

/** Uvoz sa stranice uređaja: samo lista delova tog uređaja. Bez ovoga: ceo fajl, svi listovi. */
export type ImportScope = { articleNumber: string };

async function loadSnapshot(articleNumbers: string[], partNumbers: string[]): Promise<Snapshot> {
  const [brands, products, parts, supersessions, webshops, webshopLinks] = await Promise.all([
    db.brand.findMany({
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        descriptionEn: true,
        descriptionSl: true,
        sortOrder: true,
        status: true,
        categories: {
          select: {
            id: true,
            name: true,
            nameEn: true,
            nameSl: true,
            slug: true,
            parentId: true,
            description: true,
            descriptionEn: true,
            descriptionSl: true,
            sortOrder: true,
            status: true,
          },
        },
      },
    }),
    db.productModel.findMany({
      where: { articleNumber: { in: articleNumbers } },
      select: {
        id: true,
        articleNumber: true,
        name: true,
        modelDesignation: true,
        brandId: true,
        nameEn: true,
        nameSl: true,
        description: true,
        descriptionEn: true,
        descriptionSl: true,
        oemDesignation: true,
        oemManufacturer: true,
        ean: true,
        lifecycleStatus: true,
        categoryLinks: { select: { categoryId: true, isPrimary: true } },
        revisions: { select: { id: true, label: true } },
        drawings: { select: { id: true, title: true, titleEn: true, titleSl: true }, orderBy: { sortOrder: "asc" } },
        parts: {
          select: { id: true, productRevisionId: true, drawingId: true, position: true, quantity: true, notes: true, sortOrder: true, part: { select: { partNumber: true } } },
          orderBy: { sortOrder: "asc" },
        },
      },
    }),
    db.sparePart.findMany({
      where: { partNumber: { in: partNumbers, mode: "insensitive" } },
      select: {
        id: true,
        partNumber: true,
        name: true,
        nameEn: true,
        nameSl: true,
        description: true,
        descriptionEn: true,
        descriptionSl: true,
        oemPartNumber: true,
        oemManufacturer: true,
        status: true,
        supersessionNote: true,
        replacedBy: { select: { partNumber: true } },
        compatibleProducts: { select: { productModel: { select: { articleNumber: true } } } },
      },
    }),
    db.sparePart.findMany({
      where: { replacedById: { not: null } },
      select: { partNumber: true, replacedBy: { select: { partNumber: true } } },
    }),
    db.webshop.findMany({ select: { id: true, name: true, countries: { select: { code: true } } }, orderBy: { sortOrder: "asc" } }),
    db.partWebshopLink.findMany({
      where: { part: { partNumber: { in: partNumbers, mode: "insensitive" } } },
      select: { webshopId: true, articleCode: true, url: true, externalId: true, part: { select: { partNumber: true } } },
    }),
  ]);

  // Šifre delova su u portalu velikim slovima, ali stariji unosi možda nisu: poredimo velikim.
  const up = (value: string) => value.toUpperCase();
  return {
    brands,
    products: products.map(({ parts: rows, ...p }) => ({
      ...p,
      parts: rows.map(({ part, productRevisionId, ...r }) => ({ ...r, revisionId: productRevisionId, partNumber: up(part.partNumber) })),
    })),
    parts: parts.map(({ replacedBy, compatibleProducts, ...p }) => ({
      ...p,
      partNumber: up(p.partNumber),
      replacedByNumber: replacedBy ? up(replacedBy.partNumber) : null,
      compatibleArticles: compatibleProducts.map((c) => c.productModel.articleNumber),
    })),
    supersessions: supersessions.map((p) => [up(p.partNumber), up(p.replacedBy!.partNumber)]),
    webshops: webshops.map(({ countries, ...w }) => ({ ...w, countryCodes: countries.map((c) => c.code) })),
    webshopLinks: webshopLinks.map(({ part, ...l }) => ({ ...l, partNumber: up(part.partNumber) })),
  };
}

async function planFile(file: File, options: Options, scope?: ImportScope): Promise<{ plan: Plan; sha256: string }> {
  if (file.size === 0) throw new ImportFileError("The file is empty.");
  if (file.size > MAX_IMPORT_BYTES) throw new ImportFileError("The file is larger than 10 MB. Split it into smaller files.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const sha256 = createHash("sha256").update(bytes).update(JSON.stringify({ options, scope })).digest("hex");
  const sheets = await readImportFile(file.name, bytes);
  const rowCount = sheets.reduce((sum, s) => sum + s.rows.length, 0);
  if (rowCount > MAX_IMPORT_ROWS) throw new ImportFileError(`The file has more than ${MAX_IMPORT_ROWS} rows. Split it into smaller files.`);

  const { parsed, issues } = scope ? parseProductPartsSheet(sheets, scope.articleNumber) : parseSheets(sheets);
  if (parsed.length === 0 && !issues.some((i) => i.level === "error")) {
    issues.push({ sheet: "", row: null, level: "error", message: "No sheet with known columns found. Download the template and use its column names." });
  }
  const keys = collectKeys(parsed);
  const snapshot = await loadSnapshot(keys.articleNumbers, keys.partNumbers);
  // Kolone "Code RS"... na listovima Parts i Product parts postaju redovi za webshopove.
  const withCodes = productWebshopCodes(parsed, snapshot.webshops);
  issues.push(...withCodes.issues);
  const plan = buildPlan(withCodes.parsed, snapshot, options);
  plan.issues.unshift(...issues);
  return { plan, sha256 };
}

function toPreview(fileName: string, sha256: string, plan: Plan): ImportPreview {
  // Greške prve, pa upozorenja.
  const issues = [...plan.issues].sort((a, b) => (a.level === b.level ? 0 : a.level === "error" ? -1 : 1));
  return {
    fileName,
    sha256,
    sheets: plan.sheets,
    issues: issues.slice(0, PREVIEW_LIMIT),
    changes: plan.changes.slice(0, PREVIEW_LIMIT),
    totalIssues: issues.length,
    totalChanges: plan.changes.length,
    canApply: canApply(plan),
  };
}

export async function previewImport(file: File, options: Options, scope?: ImportScope): Promise<ImportPreview> {
  const { plan, sha256 } = await planFile(file, options, scope);
  return toPreview(file.name, sha256, plan);
}

/**
 * Uvoz posle potvrde. expectedSha256 je otisak pregledanog fajla: ako je fajl u međuvremenu
 * zamenjen, ne uvozi se ništa. Vraća pregled (ako ne može) ili kratak izveštaj.
 */
export async function applyImport(
  file: File,
  options: Options,
  expectedSha256: string,
  actor: { id: string; ipAddress: string | null },
  scope?: ImportScope,
): Promise<{ preview: ImportPreview; applied: boolean; message: string }> {
  const { plan, sha256 } = await planFile(file, options, scope);
  const preview = toPreview(file.name, sha256, plan);
  if (sha256 !== expectedSha256) {
    return { preview, applied: false, message: "The file or options changed after the check. Check the preview again." };
  }
  if (!preview.canApply) {
    return { preview, applied: false, message: "The data in the portal changed since the check and the file now has errors. Nothing was imported." };
  }

  await execute(plan, actor.id);

  const totals = plan.sheets.map(({ sheet, kind, create, update, delete: del, unchanged }) => ({ sheet, kind, create, update, delete: del, unchanged }));
  await writeAudit({
    action: "IMPORT",
    entityType: "Import",
    actorId: actor.id,
    after: { fileName: file.name, sha256, articleNumber: scope?.articleNumber, replaceLists: options.replaceLists, changes: plan.changes.length, sheets: totals },
    ipAddress: actor.ipAddress,
  });
  return { preview, applied: true, message: `Imported ${plan.changes.length} changes from ${file.name}.` };
}

async function execute(plan: Plan, actorId: string) {
  const ops = plan.operations;
  await db.$transaction(
    async (tx) => {
      const partIds = new Map<string, string>();
      const productIds = new Map<string, string>();
      // Privremeni ID novog brenda ili kategorije → pravi ID posle upisa.
      const catalogIds = new Map<string, string>();
      const realId = (id: string) => {
        if (!id.startsWith(NEW_ID_PREFIX)) return id;
        const real = catalogIds.get(id);
        if (!real) throw new Error(`${id} not created during import.`);
        return real;
      };

      // Novi uređaj ide na kraj liste kategorije.
      const nextOrder = async (categoryId: string) =>
        ((await tx.productCategoryLink.aggregate({ where: { categoryId }, _max: { sortOrder: true } }))._max.sortOrder ?? -1) + 1;

      // 0. Brendovi i kategorije (roditelj pre podkategorije).
      for (const { tempId, ...data } of ops.createBrands) {
        const brand = await tx.brand.create({ data, select: { id: true } });
        catalogIds.set(tempId, brand.id);
      }
      for (const u of ops.updateBrands) await tx.brand.update({ where: { id: u.id }, data: u.data });
      for (const { tempId, brandId, parentId, ...data } of ops.createCategories) {
        const category = await tx.category.create({
          data: { ...data, brandId: realId(brandId), parentId: parentId ? realId(parentId) : null },
          select: { id: true },
        });
        catalogIds.set(tempId, category.id);
      }
      for (const u of ops.updateCategories) await tx.category.update({ where: { id: u.id }, data: u.data });

      // 1. Delovi (novi i izmene), pa zamene kad svi postoje.
      if (ops.createParts.length) {
        const slugs = await partSlugs(tx, ops.createParts.map((p) => p.partNumber));
        const created = await tx.sparePart.createManyAndReturn({
          data: ops.createParts.map((p, i) => ({ ...p, slug: slugs[i], createdById: actorId, updatedById: actorId })),
          select: { id: true, partNumber: true },
        });
        for (const p of created) partIds.set(p.partNumber, p.id);
      }
      for (const u of ops.updateParts) {
        await tx.sparePart.update({ where: { id: u.id }, data: { ...u.data, updatedById: actorId } });
      }
      const partNumbersNeeded = [
        ...ops.setReplacements.flatMap((r) => [r.partNumber, r.replacedByNumber ?? ""]),
        ...ops.createProductParts.map((r) => r.partNumber),
        ...ops.upsertWebshopLinks.map((l) => l.partNumber),
        ...ops.setCompatibility.map((c) => c.partNumber),
      ].filter((pn) => pn && !partIds.has(pn));
      if (partNumbersNeeded.length) {
        const existing = await tx.sparePart.findMany({
          where: { partNumber: { in: [...new Set(partNumbersNeeded)], mode: "insensitive" } },
          select: { id: true, partNumber: true },
        });
        for (const p of existing) partIds.set(p.partNumber.toUpperCase(), p.id);
      }
      const partId = (pn: string) => {
        const id = partIds.get(pn);
        if (!id) throw new Error(`Part ${pn} not found during import.`);
        return id;
      };
      for (const r of ops.setReplacements) {
        await tx.sparePart.update({
          where: { id: partId(r.partNumber) },
          data: { replacedById: r.replacedByNumber ? partId(r.replacedByNumber) : null, updatedById: actorId },
        });
      }

      // 2. Uređaji: novi su nacrti, sa glavnom kategorijom.
      const productSlugList = await productSlugs(tx, ops.createProducts.map((p) => p.articleNumber));
      for (const [i, { categoryId, brandId, ...data }] of ops.createProducts.entries()) {
        const product = await tx.productModel.create({
          data: {
            ...data,
            slug: productSlugList[i],
            brandId: realId(brandId),
            createdById: actorId,
            updatedById: actorId,
            categoryLinks: { create: { categoryId: realId(categoryId), isPrimary: true, sortOrder: await nextOrder(realId(categoryId)) } },
          },
          select: { id: true },
        });
        productIds.set(data.articleNumber, product.id);
      }
      for (const u of ops.updateProducts) {
        await tx.productModel.update({ where: { id: u.id }, data: { ...u.data, updatedById: actorId } });
        if (u.primaryCategoryId) {
          await tx.productCategoryLink.updateMany({ where: { productModelId: u.id }, data: { isPrimary: false } });
          await tx.productCategoryLink.upsert({
            where: { productModelId_categoryId: { productModelId: u.id, categoryId: realId(u.primaryCategoryId) } },
            create: { productModelId: u.id, categoryId: realId(u.primaryCategoryId), isPrimary: true, sortOrder: await nextOrder(realId(u.primaryCategoryId)) },
            update: { isPrimary: true },
          });
        }
      }
      const articleNumbersNeeded = [
        ...ops.createRevisions.map((r) => r.articleNumber),
        ...ops.createProductParts.map((r) => r.articleNumber),
        ...ops.setCompatibility.flatMap((c) => c.articleNumbers),
      ].filter(
        (an) => !productIds.has(an),
      );
      if (articleNumbersNeeded.length) {
        const existing = await tx.productModel.findMany({
          where: { articleNumber: { in: [...new Set(articleNumbersNeeded)] } },
          select: { id: true, articleNumber: true },
        });
        for (const p of existing) productIds.set(p.articleNumber, p.id);
      }
      const productId = (an: string) => {
        const id = productIds.get(an);
        if (!id) throw new Error(`Product ${an} not found during import.`);
        return id;
      };

      // 3. Revizije (nacrti) i liste delova.
      for (const r of ops.createRevisions) {
        await tx.productRevision.create({ data: { productModelId: productId(r.articleNumber), label: r.label } });
      }
      const productIdsWithRevisions = [...new Set(ops.createProductParts.filter((r) => r.revisionLabel).map((r) => productId(r.articleNumber)))];
      const revisions = productIdsWithRevisions.length
        ? await tx.productRevision.findMany({ where: { productModelId: { in: productIdsWithRevisions } }, select: { id: true, label: true, productModelId: true } })
        : [];
      const revisionId = (pid: string, label: string) => {
        const revision = revisions.find((r) => r.productModelId === pid && r.label.toLocaleLowerCase("en") === label.toLocaleLowerCase("en"));
        if (!revision) throw new Error(`Revision ${label} not found during import.`);
        return revision.id;
      };

      if (ops.deleteProductParts.length) await tx.productPart.deleteMany({ where: { id: { in: ops.deleteProductParts } } });
      for (const u of ops.updateProductParts) {
        await tx.productPart.update({ where: { id: u.id }, data: { quantity: u.quantity, notes: u.notes, drawingId: u.drawingId, sortOrder: u.sortOrder } });
      }
      if (ops.createProductParts.length) {
        await tx.productPart.createMany({
          data: ops.createProductParts.map((r) => {
            const pid = productId(r.articleNumber);
            return {
              productModelId: pid,
              productRevisionId: r.revisionLabel ? revisionId(pid, r.revisionLabel) : null,
              partId: partId(r.partNumber),
              position: r.position,
              quantity: r.quantity,
              notes: r.notes,
              drawingId: r.drawingId,
              sortOrder: r.sortOrder,
            };
          }),
        });
      }

      // Ručna kompatibilnost: lista iz fajla postaje cela lista dela.
      for (const c of ops.setCompatibility) {
        const pid = partId(c.partNumber);
        const productModelIds = c.articleNumbers.map(productId);
        await tx.partCompatibility.deleteMany({ where: { partId: pid, productModelId: { notIn: productModelIds } } });
        if (productModelIds.length) {
          await tx.partCompatibility.createMany({
            data: productModelIds.map((productModelId) => ({ partId: pid, productModelId })),
            skipDuplicates: true,
          });
        }
      }

      // 4. Šifre na webshopovima.
      const newLinks = ops.upsertWebshopLinks.filter((l) => !l.exists);
      if (newLinks.length) {
        await tx.partWebshopLink.createMany({
          data: newLinks.map((l) => ({ partId: partId(l.partNumber), webshopId: l.webshopId, articleCode: l.articleCode, url: l.url, externalId: l.externalId })),
        });
      }
      for (const l of ops.upsertWebshopLinks.filter((x) => x.exists)) {
        await tx.partWebshopLink.update({
          where: { partId_webshopId: { partId: partId(l.partNumber), webshopId: l.webshopId } },
          data: { articleCode: l.articleCode, url: l.url, externalId: l.externalId },
        });
      }
    },
    { timeout: 5 * 60_000, maxWait: 10_000 },
  );
}

export { ImportFileError };
