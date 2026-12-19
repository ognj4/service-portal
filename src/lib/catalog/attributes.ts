// Specifications: which fields apply to a device and how form input becomes a value.
// Plain functions (no database), so they are easy to test.
import * as z from "zod";
import type { AttributeDataType } from "@/generated/prisma/enums";
import { slugify } from "./slug";
import type { MessageKey } from "@/lib/i18n/translate";
import { translationKeys, translationShape } from "@/lib/i18n/translation-fields";

export const DATA_TYPE_LABELS = {
  TEXT: "Text",
  NUMBER: "Number",
  BOOLEAN: "Yes / No",
  SELECT: "Choice from a list",
} as const satisfies Record<AttributeDataType, MessageKey>;

export type Definition = {
  id: string;
  categoryId: string;
  key: string;
  label: string;
  dataType: AttributeDataType;
  unit: string | null;
  options: string[];
  required: boolean;
  sortOrder: number;
};

type CategoryNode = { id: string; parentId: string | null };

/** A category and everything above it, from the top down: [Garden tools, Cultivators]. */
export function ancestorChain(categories: CategoryNode[], categoryId: string): string[] {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const chain: string[] = [];
  let current = byId.get(categoryId);
  while (current && !chain.includes(current.id)) {
    chain.unshift(current.id);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return chain;
}

/**
 * Spec fields that apply to a device: the fields of all its categories and all categories
 * above them (a subcategory inherits its parent's fields). Order: main category first,
 * within it from the top of the tree down, and within a category by sortOrder.
 */
export function applicableDefinitions<D extends Definition>(
  productCategoryIds: string[],
  categories: CategoryNode[],
  definitions: D[],
): D[] {
  const order: string[] = [];
  for (const categoryId of productCategoryIds) {
    for (const id of ancestorChain(categories, categoryId)) {
      if (!order.includes(id)) order.push(id);
    }
  }
  return order.flatMap((categoryId) =>
    definitions
      .filter((d) => d.categoryId === categoryId)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label)),
  );
}

export type ParsedValue = { valueText: string | null; valueNumber: number | null; valueBoolean: boolean | null };

/**
 * Form input to a database value. Empty input is null (the field is not filled in).
 * Returns { error } if the input doesn't match the field type or a required field is empty.
 */
export function parseAttributeInput(definition: Definition, raw: string): ParsedValue | null | { error: string } {
  const input = raw.trim();
  const empty = { valueText: null, valueNumber: null, valueBoolean: null };
  if (!input) return definition.required ? { error: `${definition.label} is required.` } : null;

  switch (definition.dataType) {
    case "TEXT":
      if (input.length > 500) return { error: `${definition.label} is too long.` };
      return { ...empty, valueText: input };
    case "NUMBER": {
      // We also accept a decimal comma: "2,2" is the same as "2.2".
      const number = Number(input.replace(",", "."));
      if (!Number.isFinite(number)) return { error: `${definition.label} must be a number.` };
      return { ...empty, valueNumber: number };
    }
    case "BOOLEAN":
      if (input !== "yes" && input !== "no") return { error: `Choose yes or no for ${definition.label}.` };
      return { ...empty, valueBoolean: input === "yes" };
    case "SELECT":
      if (!definition.options.includes(input)) return { error: `Choose one of the options for ${definition.label}.` };
      return { ...empty, valueText: input };
  }
}

/** Database value back to text for the form. */
export function attributeInputValue(definition: Definition, value: ParsedValue | undefined): string {
  if (!value) return "";
  switch (definition.dataType) {
    case "NUMBER":
      return value.valueNumber === null ? "" : String(value.valueNumber);
    case "BOOLEAN":
      return value.valueBoolean === null ? "" : value.valueBoolean ? "yes" : "no";
    default:
      return value.valueText ?? "";
  }
}

/** Value for display: "2.2 kW", "Yes", "4-stroke". */
export function formatAttributeValue(
  definition: Definition,
  value: ParsedValue | undefined,
  labels: { yes: string; no: string } = { yes: "Yes", no: "No" },
): string {
  const input = attributeInputValue(definition, value);
  if (!input) return "—";
  if (definition.dataType === "BOOLEAN") return input === "yes" ? labels.yes : labels.no;
  if (definition.dataType === "NUMBER" && definition.unit) return `${input} ${definition.unit}`;
  return input;
}

const KEY_PATTERN = /^[a-z0-9]+(?:_[a-z0-9]+)*$/;

export const AttributeDefinitionSchema = z
  .object({
    label: z.string().trim().min(1, { error: "Name is required." }).max(100, { error: "Name is too long." }),
    ...translationShape({ label: 100 }),
    key: z.string().trim().toLowerCase(),
    dataType: z.enum(["TEXT", "NUMBER", "BOOLEAN", "SELECT"], { error: "Select a type." }),
    unit: z
      .string()
      .trim()
      .max(20, { error: "Unit is too long." })
      .transform((v) => v || null),
    // One value per line in the "Options" field.
    options: z.string().transform((v) =>
      [...new Set(v.split(/\r?\n/).map((o) => o.trim()).filter(Boolean))].slice(0, 100),
    ),
    required: z.string().transform((v) => v === "on"),
    filterable: z.string().transform((v) => v === "on"),
    sortOrder: z.coerce
      .number({ error: "Enter a whole number." })
      .int({ error: "Enter a whole number." })
      .min(0, { error: "Use 0 or more." })
      .max(100000, { error: "Number is too large." }),
  })
  // An empty key is made from the name: "Radna širina" → "radna_sirina".
  .transform((data) => ({ ...data, key: data.key || slugify(data.label).replaceAll("-", "_") }))
  .refine((data) => KEY_PATTERN.test(data.key), {
    error: "Use lowercase letters, numbers and underscores (e.g. working_width).",
    path: ["key"],
  })
  .refine((data) => data.dataType !== "SELECT" || data.options.length >= 2, {
    error: "Enter at least two options, one per line.",
    path: ["options"],
  })
  .transform((data) => ({
    ...data,
    options: data.dataType === "SELECT" ? data.options : [],
    unit: data.dataType === "NUMBER" ? data.unit : null,
  }));

export const ATTRIBUTE_TRANSLATED = ["label"] as const;
export const ATTRIBUTE_FIELDS = [
  "label",
  "key",
  "dataType",
  "unit",
  "options",
  "required",
  "filterable",
  "sortOrder",
  ...translationKeys(ATTRIBUTE_TRANSLATED),
] as const;

