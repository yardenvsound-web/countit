// Spreadsheet libraries, loaded only when needed (ADR-34):
// SheetJS reads xlsx and csv files; ExcelJS writes xlsx with drop-down lists, RTL and formatting.
// Also: column headers shared by import, template and export, and a file download helper.

const SHEETJS_URL = "https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs";
const EXCELJS_URL = "https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js";

let sheetJsPromise;
export function loadSheetJs() {
  sheetJsPromise ??= import(SHEETJS_URL).catch((error) => {
    sheetJsPromise = null; // allow a retry after a network error
    throw error;
  });
  return sheetJsPromise;
}

let excelJsPromise;
export function loadExcelJs() {
  excelJsPromise ??= new Promise((resolve, reject) => {
    if (window.ExcelJS) return resolve(window.ExcelJS);
    const script = document.createElement("script");
    script.src = EXCELJS_URL;
    script.onload = () => (window.ExcelJS ? resolve(window.ExcelJS) : reject(new Error("exceljs")));
    script.onerror = () => {
      script.remove();
      excelJsPromise = null;
      reject(new Error("exceljs"));
    };
    document.head.append(script);
  });
  return excelJsPromise;
}

// Import / template / export columns, in file order. `headers`: every title accepted on import
// (the client's original file and our own export), first one = the title we write (ADR-33).
export { fetchAll } from "./supabase.js";

export const COLUMNS = [
  { key: "name", headers: ["שם מוצר"], width: 30 },
  { key: "category", headers: ["קטגוריה", "קטגוריה מקורית"], width: 24 },
  { key: "unit", headers: ["יחידת מידה"], width: 12 },
  { key: "subcategory", headers: ["אזור / תת-קטגוריה"], width: 20 },
  { key: "size_description", headers: ["גודל / תיאור"], width: 20 },
  { key: "barcode", headers: ["ברקוד", "קוד פריט", "פריט"], width: 16, text: true },
  { key: "purchase_price", headers: ["מחיר קנייה ₪", "מחיר קנייה"], width: 13, money: true },
  { key: "sale_price", headers: ["מחיר מכירה / יח׳ ₪", "מחיר מכירה / יח׳", "מחיר מכירה"], width: 16, money: true },
  { key: "quantity", headers: ["כמות", "כמות קודמת"], width: 10 },
  { key: "notes", headers: ["הערות", "הערות מקור"], width: 30 },
];

// Header text -> comparable key: no spaces, one kind of geresh / apostrophe
export function headerKey(text) {
  return String(text ?? "")
    .replace(/\s+/g, "")
    .replace(/['’`״"]/g, "׳")
    .trim();
}

// Characters a file name cannot have on Windows / macOS / phones
export function safeFileName(name) {
  return String(name).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "-").replace(/\s+/g, " ").trim();
}

// dd-mm-yyyy (for file names) and dd.mm.yyyy (for cells), in Israel time
function dateParts(value) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jerusalem", day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit", hour12: false,
  }).formatToParts(new Date(value));
  const get = (type) => parts.find((p) => p.type === type)?.value ?? "";
  return { d: get("day"), m: get("month"), y: get("year"), h: get("hour"), min: get("minute") };
}
export function fileDate(value) {
  const { d, m, y } = dateParts(value);
  return `${d}-${m}-${y}`;
}
export function cellDate(value, { withTime = false } = {}) {
  const { d, m, y, h, min } = dateParts(value);
  return withTime ? `${d}.${m}.${y} ${h}:${min}` : `${d}.${m}.${y}`;
}

// Saves a workbook built with ExcelJS as a download
export async function downloadWorkbook(workbook, fileName) {
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
