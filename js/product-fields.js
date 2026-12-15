// Product fields defined by the business owner (Should 24, ADR-42).
// Definitions live in businesses.product_fields: [{ id, name, active }], in order.
// Values live in products.extra_fields: { <field id>: "text" }. Empty values are not stored.
import { COLUMNS, headerKey } from "./xlsx-lib.js";
import { normalizeName } from "./product-form.js";

export const MAX_FIELDS = 10;
export const MAX_FIELD_NAME = 40;
export const MAX_FIELD_VALUE = 200;

// Titles a field may not take: every fixed import/export column, plus the form's own labels
const EXPORT_ONLY_HEADERS = ["עודכן לאחרונה על ידי", "תאריך עדכון אחרון", "שווי מלאי ₪", "שווי מלאי"];
const RESERVED = new Set([
  ...COLUMNS.flatMap((c) => c.headers),
  ...EXPORT_ONLY_HEADERS,
  "שם המוצר", "יחידת מידה", "מחיר קנייה", "מחיר מכירה ליחידה", "קטגוריה", "כמות",
].map(compareKey));

// Comparable form of a field name / column title: no spaces, one kind of geresh, case-insensitive
function compareKey(text) {
  return headerKey(normalizeName(text));
}

// The business's field list, always an array of well-formed entries
export function allFields(business) {
  const list = Array.isArray(business?.product_fields) ? business.product_fields : [];
  return list.filter((f) => f && typeof f.id === "string" && typeof f.name === "string");
}

export function activeFields(business) {
  return allFields(business).filter((f) => f.active !== false);
}

export function newFieldId() {
  const random = crypto.getRandomValues(new Uint8Array(4));
  return `f_${[...random].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 6)}`;
}

// Returns a Hebrew error message, or null when the name can be used.
// editingId: the field being renamed (its own current name is not a duplicate).
export function validateFieldName(name, fields, editingId = null) {
  const trimmed = String(name ?? "").trim().replace(/\s+/g, " ");
  if (!trimmed) return "יש להזין שם לשדה";
  if (trimmed.length > MAX_FIELD_NAME) return `שם השדה ארוך מדי (עד ${MAX_FIELD_NAME} תווים)`;
  const key = compareKey(trimmed);
  if (RESERVED.has(key)) return "זה שם של שדה קבוע. בחרו שם אחר";
  if (fields.some((f) => f.id !== editingId && compareKey(f.name) === key)) {
    return "כבר יש שדה בשם הזה";
  }
  return null;
}

// Clean text for one value: trimmed, at most MAX_FIELD_VALUE characters, null when empty
export function cleanValue(value) {
  const text = String(value ?? "").trim();
  return text === "" ? null : text.slice(0, MAX_FIELD_VALUE);
}

// The values of the active fields of a product (for search), skipping empty ones
export function extraValues(product, fields) {
  const values = product?.extra_fields;
  if (!values || typeof values !== "object") return [];
  return fields.map((f) => values[f.id]).filter((v) => typeof v === "string" && v !== "");
}

// The import column -> field id map, for headers that match an active field's name
export function fieldForHeader(header, fields) {
  const key = compareKey(header);
  return fields.find((f) => compareKey(f.name) === key) ?? null;
}
