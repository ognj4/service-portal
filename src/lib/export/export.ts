// Excel export of devices and spare parts, in the same format as the import (src/lib/import).
// Data is read in batches and written row by row, so a large catalog doesn't fill the server's memory.
import "server-only";
import { PassThrough } from "node:stream";
import { buffer } from "node:stream/consumers";
import ExcelJS from "exceljs";
import type { Prisma } from "@/generated/prisma/client";
import { flattenTree } from "@/lib/catalog/category-tree";
import { LIFECYCLE_LABELS } from "@/lib/catalog/product";
import { db } from "@/lib/db";
import { KIND_BY_NAME, type ImportKind } from "@/lib/import/columns";
import { isTextColumn } from "@/lib/import/template";
import { PART_STATUS_LABELS } from "@/lib/parts/parts";
import { PATH_SEPARATOR } from "@/lib/parts/part-categories";
import { exportColumns, sortByPosition, webshopCells, webshopColumns, type WebshopColumn } from "./columns";

const ROWS_BATCH = 1000;
const PRODUCTS_BATCH = 50;

type Cells = Record<string, string | number | null>;

/** Devices that match the filter: their data, their spare parts and their parts lists. */
export function exportProducts(where: Prisma.ProductModelWhereInput): Promise<Uint8Array> {
  return writeWorkbook(async (workbook, webshops) => {
    await writeProducts(workbook, where);
    await writeParts(workbook, webshops, { productParts: { some: { productModel: where } } });
    await writeProductParts(workbook, webshops, where);
  });
}

/** Spare parts that match the filter. */
export function exportParts(where: Prisma.SparePartWhereInput): Promise<Uint8Array> {
  return writeWorkbook((workbook, webshops) => writeParts(workbook, webshops, where));
}

type Writer = ExcelJS.stream.xlsx.WorkbookWriter;

async function writeWorkbook(write: (workbook: Writer, webshops: WebshopColumn[]) => Promise<void>): Promise<Uint8Array> {
  const webshops = await db.webshop.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true, status: true, countries: { select: { code: true } } },
  });
  const columns = webshopColumns(webshops.map(({ countries, ...shop }) => ({ ...shop, countryCodes: countries.map((c) => c.code) })));

  // Only the finished (compressed) file is kept in memory, so an error while reading is still a normal error response.
  const stream = new PassThrough();
  const bytes = buffer(stream);
  const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({ stream, useStyles: true });
  workbook.creator = "Service Portal";
  try {
    await write(workbook, columns);
    await workbook.commit();
  } catch (error) {
    bytes.catch(() => {});
    stream.destroy();
    throw error;
  }
  return new Uint8Array(await bytes);
}

function addSheet(workbook: Writer, kind: ImportKind, webshops: WebshopColumn[]) {
  const columns = exportColumns(kind, webshops);
  const sheet = workbook.addWorksheet(KIND_BY_NAME[kind].sheetName, { views: [{ state: "frozen", ySplit: 1 }] });
  sheet.columns = columns.map(({ key, label }) => ({
    header: label,
    key,
    width: Math.max(14, label.length + 4),
    style: isTextColumn(key) ? { numFmt: "@" } : {},
  }));
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
  const header = sheet.getRow(1);
  header.font = { bold: true };
  header.commit();
  return {
    add: (cells: Cells) => sheet.addRow(cells).commit(),
    end: () => sheet.commit(),
  };
}

async function writeProducts(workbook: Writer, where: Prisma.ProductModelWhereInput) {
  const categories = await db.category.findMany({ select: { id: true, parentId: true, name: true, sortOrder: true } });
  const paths = new Map(flattenTree(categories).map((row) => [row.id, row.path.join(PATH_SEPARATOR)]));
  const sheet = addSheet(workbook, "products", []);
  for (let cursor: string | undefined; ; ) {
    const products = await db.productModel.findMany({
      where,
      orderBy: { articleNumber: "asc" },
      take: ROWS_BATCH,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: {
        id: true,
        articleNumber: true,
        name: true,
        modelDesignation: true,
        nameEn: true,
        nameSl: true,
        description: true,
        descriptionEn: true,
        descriptionSl: true,
        oemDesignation: true,
        oemManufacturer: true,
        ean: true,
        lifecycleStatus: true,
        brand: { select: { name: true } },
        categoryLinks: { where: { isPrimary: true }, select: { categoryId: true } },
      },
    });
    for (const { brand, categoryLinks, lifecycleStatus, ...fields } of products) {
      sheet.add({
        ...fields,
        brand: brand.name,
        category: paths.get(categoryLinks[0]?.categoryId ?? "") ?? null,
        lifecycleStatus: LIFECYCLE_LABELS[lifecycleStatus],
      });
    }
    if (products.length < ROWS_BATCH) break;
    cursor = products.at(-1)!.id;
  }
  sheet.end();
}

async function writeParts(workbook: Writer, webshops: WebshopColumn[], where: Prisma.SparePartWhereInput) {
  const categories = await db.partCategory.findMany({ select: { id: true, parentId: true, name: true, sortOrder: true } });
  const paths = new Map(flattenTree(categories).map((row) => [row.id, row.path.join(PATH_SEPARATOR)]));
  const sheet = addSheet(workbook, "parts", webshops);
  for (let cursor: string | undefined; ; ) {
    const parts = await db.sparePart.findMany({
      where,
      orderBy: { partNumber: "asc" },
      take: ROWS_BATCH,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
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
        compatibleWith: true,
        partCategoryId: true,
        replacedBy: { select: { partNumber: true } },
        webshopLinks: { select: { webshopId: true, articleCode: true } },
      },
    });
    for (const { status, partCategoryId, replacedBy, webshopLinks, ...fields } of parts) {
      sheet.add({
        ...fields,
        status: PART_STATUS_LABELS[status],
        replacedBy: replacedBy?.partNumber ?? null,
        partCategory: paths.get(partCategoryId ?? "") ?? null,
        ...webshopCells(webshopLinks),
      });
    }
    if (parts.length < ROWS_BATCH) break;
    cursor = parts.at(-1)!.id;
  }
  sheet.end();
}

async function writeProductParts(workbook: Writer, webshops: WebshopColumn[], where: Prisma.ProductModelWhereInput) {
  const sheet = addSheet(workbook, "productParts", webshops);
  for (let cursor: string | undefined; ; ) {
    const products = await db.productModel.findMany({
      where,
      orderBy: { articleNumber: "asc" },
      take: PRODUCTS_BATCH,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: {
        id: true,
        articleNumber: true,
        name: true,
        parts: {
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
          select: {
            position: true,
            quantity: true,
            notes: true,
            productRevision: { select: { label: true } },
            drawing: { select: { title: true } },
            part: {
              select: {
                partNumber: true,
                name: true,
                nameEn: true,
                nameSl: true,
                oemPartNumber: true,
                oemManufacturer: true,
                compatibleWith: true,
                webshopLinks: { select: { webshopId: true, articleCode: true } },
              },
            },
          },
        },
      },
    });
    for (const product of products) {
      for (const row of sortByPosition(product.parts)) {
        sheet.add({
          articleNumber: product.articleNumber,
          productName: product.name,
          revision: row.productRevision?.label ?? null,
          drawing: row.drawing?.title ?? null,
          position: row.position,
          partNumber: row.part.partNumber,
          partName: row.part.name,
          partNameEn: row.part.nameEn,
          partNameSl: row.part.nameSl,
          quantity: row.quantity,
          notes: row.notes,
          oemPartNumber: row.part.oemPartNumber,
          oemManufacturer: row.part.oemManufacturer,
          compatibleWith: row.part.compatibleWith,
          ...webshopCells(row.part.webshopLinks),
        });
      }
    }
    if (products.length < PRODUCTS_BATCH) break;
    cursor = products.at(-1)!.id;
  }
  sheet.end();
}
