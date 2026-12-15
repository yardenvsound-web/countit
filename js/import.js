// Import products from an Excel / CSV file (Should 23, spec/ARCHITECTURE.md, ADR-33, ADR-36),
// and the empty import template to download. Owner only, everything in the browser:
// the file is never uploaded or saved.
import { supabase } from "./supabase.js";
import { loadUnits } from "./product-form.js";
import { loadCategories, groupCategories } from "./categories.js";
import { toast } from "./logo.js";
import {
  loadSheetJs, loadExcelJs, COLUMNS, headerKey, safeFileName, downloadWorkbook, fetchAll,
} from "./xlsx-lib.js";
import { activeFields, fieldForHeader, cleanValue } from "./product-fields.js";

// One file holds a whole supermarket catalog (about 21,000 items, ADR-37)
const MAX_ROWS = 25000;
// Rows with a category drop-down in the empty template
const TEMPLATE_ROWS = 1000;
const BATCH = 500;
const MAX_PRICE = 1000000;
const MAX_SKIPPED_SHOWN = 50;
const DEFAULT_UNIT = "יחידות";
// Same limits as the product form (js/product-form.js) and the category dialog
const TEXT_LIMITS = { name: 120, category: 120, subcategory: 120, size_description: 120, notes: 500, barcode: 50 };
const MAX_CATEGORY_NAME = 60;
const PRODUCT_SHEET = "מוצרים";

const $ = (id) => document.getElementById(id);

// Same text in the file and in the database: trimmed, single spaces
function cleanText(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}
// Comparison key for names: also ignores upper / lower case (English names)
const nameKey = (text) => cleanText(text).toLocaleLowerCase("he");

// Cell -> number. Empty -> null; not a number -> NaN. Removes ₪ and thousands commas ("1,250").
export function parseNumber(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : NaN;
  let text = String(value ?? "").replace(/[₪\s‎‏]/g, "");
  if (text === "") return null;
  text = /^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(text) ? text.replace(/,/g, "") : text.replace(",", ".");
  const number = Number(text);
  return Number.isFinite(number) ? number : NaN;
}

function parsePrice(value) {
  const number = parseNumber(value);
  if (number === null || Number.isNaN(number) || number < 0 || number > MAX_PRICE) return null;
  return Math.round(number * 100) / 100;
}

// ---------- Reading the file ----------

// CSV from Excel on Windows may be saved in Hebrew Windows encoding instead of UTF-8
async function readCsvText(file) {
  const buffer = await file.arrayBuffer();
  const utf8 = new TextDecoder("utf-8").decode(buffer);
  return utf8.includes("�") ? new TextDecoder("windows-1255").decode(buffer) : utf8;
}

// Which sheet holds the products: "מוצרים", else the first one with a "שם מוצר" header, else the first
function pickSheet(XLSX, workbook) {
  if (workbook.Sheets[PRODUCT_SHEET]) return workbook.Sheets[PRODUCT_SHEET];
  const nameHeader = headerKey("שם מוצר");
  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const [header = []] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "", blankrows: false });
    if (header.some((cell) => headerKey(cell) === nameHeader)) return sheet;
  }
  return workbook.Sheets[workbook.SheetNames[0]];
}

// Returns { rows: [{ rowNumber, values: { key: cell } }] } or { error }
// fields: the business's active product fields. A column titled with a field's name is read
// into that field (Should 24, ADR-42); fixed columns always win.
async function readFile(file, fields = []) {
  const XLSX = await loadSheetJs();
  const isCsv = /\.csv$/i.test(file.name) || file.type === "text/csv";
  const workbook = isCsv
    ? XLSX.read(await readCsvText(file), { type: "string", raw: true })
    : XLSX.read(await file.arrayBuffer(), { type: "array" });
  if (!workbook.SheetNames.length) return { error: "הקובץ ריק." };

  const sheet = pickSheet(XLSX, workbook);
  if (!sheet || !sheet["!ref"]) return { error: "הקובץ ריק." };
  const firstRow = XLSX.utils.decode_range(sheet["!ref"]).s.r; // 0-based row of the headers
  const table = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "", blankrows: true, raw: true });
  const [headerRow = [], ...dataRows] = table;

  // Column index for each field we read; every other column is ignored
  const columns = {};
  headerRow.forEach((cell, index) => {
    const key = headerKey(cell);
    const column = COLUMNS.find((c) => c.headers.some((h) => headerKey(h) === key));
    if (column) {
      if (!(column.key in columns)) columns[column.key] = index;
      return;
    }
    const field = fieldForHeader(cell, fields);
    if (field && !(`x:${field.id}` in columns)) columns[`x:${field.id}`] = index;
  });
  const matchedFields = fields.filter((f) => `x:${f.id}` in columns).map((f) => f.name);
  if (!("name" in columns)) {
    return { error: "לא מצאנו עמודה בשם 'שם מוצר'. כדאי להוריד את התבנית ולהעתיק אליה את המוצרים." };
  }

  const rows = [];
  dataRows.forEach((cells, index) => {
    if (!cells.some((cell) => cleanText(cell) !== "")) return; // empty row: not counted at all
    const values = {};
    for (const [key, columnIndex] of Object.entries(columns)) values[key] = cells[columnIndex];
    rows.push({ rowNumber: firstRow + index + 2, values }); // as Excel numbers the row
  });
  if (rows.length > MAX_ROWS) {
    return { error: `הקובץ ארוך מדי: עד ${MAX_ROWS.toLocaleString("he-IL")} שורות בייבוא אחד.` };
  }
  if (rows.length === 0) return { error: "לא מצאנו מוצרים בקובץ." };
  return { rows, matchedFields };
}

// ---------- Checking the rows (preview) ----------

async function loadExisting() {
  const [products, categories, units] = await Promise.all([
    fetchAll(() => supabase.from("products").select("id, name, is_blocked")),
    loadCategories(),
    loadUnits(),
  ]);
  return { products, categories, units };
}

// Builds the import plan from the file rows and what the business already has
function buildPlan(rows, existing) {
  const productsByName = new Map();
  for (const product of existing.products) {
    const key = nameKey(product.name);
    if (!productsByName.has(key)) productsByName.set(key, product);
  }
  const categoryNames = new Map(existing.categories.map((c) => [nameKey(c.name), c.name]));
  const units = new Set(existing.units);

  const plan = { newProducts: [], existing: [], skipped: [], newCategories: [] };
  const seenInFile = new Map(); // name key -> row number
  const newCategoryKeys = new Set();

  for (const { rowNumber, values } of rows) {
    const name = cleanText(values.name).slice(0, TEXT_LIMITS.name);
    if (!name) {
      plan.skipped.push({ rowNumber, reason: "חסר שם מוצר" });
      continue;
    }
    const quantity = parseNumber(values.quantity);
    if (Number.isNaN(quantity)) {
      plan.skipped.push({ rowNumber, reason: "הכמות אינה מספר" });
      continue;
    }
    const key = nameKey(name);
    if (seenInFile.has(key)) {
      plan.skipped.push({ rowNumber, reason: `המוצר מופיע כבר בשורה ${seenInFile.get(key)}` });
      continue;
    }
    seenInFile.set(key, rowNumber);

    // Existing product: not created or changed; only its quantity enters the import count
    const current = productsByName.get(key);
    if (current) {
      if (current.is_blocked) {
        plan.skipped.push({ rowNumber, reason: "המוצר קיים וחסום לעדכון, הכמות לא תיכנס" });
        continue;
      }
      plan.existing.push({ rowNumber, productId: current.id, quantity });
      continue;
    }

    const unitText = cleanText(values.unit);
    // A category already in the list is saved with the list's exact spelling, so filters match
    const categoryText = cleanText(values.category).slice(0, TEXT_LIMITS.category);
    const category = categoryNames.get(nameKey(categoryText)) ?? categoryText;
    const product = {
      rowNumber,
      quantity,
      fields: {
        name,
        unit: units.has(unitText) ? unitText : DEFAULT_UNIT,
        category: category || null,
        subcategory: cleanText(values.subcategory).slice(0, TEXT_LIMITS.subcategory) || null,
        size_description: cleanText(values.size_description).slice(0, TEXT_LIMITS.size_description) || null,
        barcode: cleanText(values.barcode).slice(0, TEXT_LIMITS.barcode) || null,
        notes: cleanText(values.notes).slice(0, TEXT_LIMITS.notes) || null,
        extra_fields: extraFrom(values),
      },
      prices: { purchase_price: parsePrice(values.purchase_price), sale_price: parsePrice(values.sale_price) },
    };
    plan.newProducts.push(product);
  }

  // Categories of new products that are not in the business list (hidden ones count as existing).
  // Existing products do not change, so their category in the file is not used.
  for (const { fields: { category } } of plan.newProducts) {
    if (!category || category.length > MAX_CATEGORY_NAME) continue;
    const key = nameKey(category);
    if (categoryNames.has(key) || newCategoryKeys.has(key)) continue;
    newCategoryKeys.add(key);
    plan.newCategories.push(category);
  }
  plan.maxSortOrder = Math.max(0, ...existing.categories.map((c) => c.sort_order ?? 0));
  return plan;
}

// Owner-defined field values of one file row: { <field id>: text }, empty cells left out
function extraFrom(values) {
  const extra = {};
  for (const [key, raw] of Object.entries(values)) {
    if (!key.startsWith("x:")) continue;
    const text = cleanValue(cleanText(raw));
    if (text) extra[key.slice(2)] = text;
  }
  return extra;
}

// ---------- Writing (after "ייבא") ----------

async function insertInBatches(table, rows, { select, onProgress } = {}) {
  const result = [];
  for (let start = 0; start < rows.length; start += BATCH) {
    let query = supabase.from(table).insert(rows.slice(start, start + BATCH));
    if (select) query = query.select(select);
    const { data, error } = await query;
    if (error) throw Object.assign(error, { done: result.length });
    if (select) result.push(...data);
    onProgress?.(Math.min(start + BATCH, rows.length));
  }
  return result;
}

async function runImport({ business, profile }, plan, onProgress) {
  const done = { products: 0, quantities: 0, categories: 0 };

  // 1. New categories, without a group, after the existing ones. Duplicates are skipped.
  if (plan.newCategories.length) {
    const rows = plan.newCategories.map((name, index) => ({
      business_id: business.id, name, group_name: null,
      sort_order: plan.maxSortOrder + (index + 1) * 10,
    }));
    const { error } = await supabase.from("categories")
      .upsert(rows, { onConflict: "business_id,name", ignoreDuplicates: true });
    if (error) throw Object.assign(error, { stage: "categories", done });
    done.categories = rows.length;
  }

  // 2. A new count of type "import" becomes the current count (same two steps as a new count)
  const { data: count, error: countError } = await supabase.from("counts")
    .insert({ business_id: business.id, started_by: profile.id, source: "import" })
    .select("id")
    .single();
  if (countError) throw Object.assign(countError, { stage: "count", done });
  const { data: updated, error: switchError } = await supabase.from("businesses")
    .update({ current_count_id: count.id })
    .eq("id", business.id)
    .select("current_count_id");
  if (switchError || !updated?.length) throw Object.assign(switchError ?? new Error("switch"), { stage: "count", done });
  business.current_count_id = count.id;
  document.dispatchEvent(new Event("countit:new-count"));

  // 3. New products
  const total = plan.newProducts.length;
  let created = [];
  try {
    created = await insertInBatches("products", plan.newProducts.map((p) => ({
      ...p.fields, business_id: business.id, created_by: profile.id, is_blocked: false,
    })), { select: "id", onProgress: (n) => onProgress(`מייבא מוצרים... ${n} מתוך ${total}`) });
  } catch (error) {
    done.products = error.done ?? 0;
    throw Object.assign(error, { stage: "products", done });
  }
  done.products = created.length;
  // Insert keeps the order of the rows, so created[i] belongs to plan.newProducts[i]
  const newWithIds = plan.newProducts.map((p, i) => ({ ...p, productId: created[i].id }));

  // 4. Prices of the new products
  const priceRows = newWithIds
    .filter((p) => p.prices.purchase_price !== null || p.prices.sale_price !== null)
    .map((p) => ({ product_id: p.productId, business_id: business.id, ...p.prices }));
  try {
    await insertInBatches("product_prices", priceRows, { onProgress: () => onProgress("שומר מחירים...") });
  } catch (error) {
    throw Object.assign(error, { stage: "prices", done });
  }

  // 5. Quantities: the import count + history, in the owner's name
  const withQuantity = [...newWithIds, ...plan.existing].filter((p) => p.quantity !== null);
  const itemRows = withQuantity.map((p) => ({
    count_id: count.id, product_id: p.productId, business_id: business.id,
    quantity: p.quantity, version: 1, last_counted_by: profile.id,
  }));
  const entryRows = withQuantity.map((p) => ({
    business_id: business.id, count_id: count.id, product_id: p.productId, user_id: profile.id,
    quantity_added: p.quantity, quantity_before: 0, quantity_after: p.quantity,
  }));
  try {
    await insertInBatches("count_items", itemRows, {
      onProgress: (n) => onProgress(`שומר כמויות... ${n} מתוך ${itemRows.length}`),
    });
    done.quantities = itemRows.length;
    await insertInBatches("count_entries", entryRows);
  } catch (error) {
    throw Object.assign(error, { stage: "quantities", done });
  }
  return done;
}

// ---------- Screen ----------

export function initImport(session) {
  const input = $("import-input");
  const label = $("import-button");
  const dialog = $("import-dialog");
  const confirmButton = $("import-confirm");
  const cancelButton = $("import-cancel");
  const errorBox = $("import-error");
  const doneNote = $("import-done");
  let plan = null;
  let busy = false;
  let finished = false;

  function setBusy(on, text = "ייבא") {
    busy = on;
    confirmButton.disabled = on || !plan || plan.newProducts.length + plan.existing.length === 0;
    cancelButton.disabled = on;
    confirmButton.textContent = text;
  }

  function list(element, items) {
    element.replaceChildren(...items.map((text) => {
      const li = document.createElement("li");
      li.textContent = text;
      return li;
    }));
  }

  function showPreview(fileName) {
    // <bdi> keeps a file name like "list-2.xlsx" in its own order inside the Hebrew title
    const name = document.createElement("bdi");
    name.textContent = fileName;
    $("import-title").replaceChildren("תצוגה מקדימה: ", name);
    $("import-new").textContent = String(plan.newProducts.length);
    $("import-existing").textContent = String(plan.existing.length);
    $("import-skipped").textContent = String(plan.skipped.length);
    $("import-categories").textContent = String(plan.newCategories.length);
    $("import-categories-tile").hidden = plan.newCategories.length === 0;

    const skippedShown = plan.skipped.slice(0, MAX_SKIPPED_SHOWN)
      .map((s) => `שורה ${s.rowNumber}: ${s.reason}`);
    if (plan.skipped.length > MAX_SKIPPED_SHOWN) {
      skippedShown.push(`ועוד ${plan.skipped.length - MAX_SKIPPED_SHOWN}`);
    }
    list($("import-skipped-list"), skippedShown);
    $("import-skipped-box").hidden = plan.skipped.length === 0;
    list($("import-categories-list"), plan.newCategories);
    $("import-categories-box").hidden = plan.newCategories.length === 0;
    const fieldsNote = $("import-fields-note");
    fieldsNote.hidden = !plan.matchedFields?.length;
    fieldsNote.textContent = `עמודות שייקראו לשדות שלך: ${(plan.matchedFields ?? []).join(", ")}`;

    $("import-preview").hidden = false;
    doneNote.hidden = true;
    errorBox.textContent = "";
    finished = false;
    cancelButton.textContent = "ביטול";
    confirmButton.hidden = false;
    setBusy(false);
    if (plan.newProducts.length + plan.existing.length === 0) {
      errorBox.textContent = "אין בקובץ מוצרים לייבא.";
    }
    dialog.showModal();
    cancelButton.focus();
  }

  input.addEventListener("change", async () => {
    const file = input.files[0];
    input.value = "";
    if (!file) return;
    $("excel-error").textContent = "";
    if (!/\.(xlsx|csv)$/i.test(file.name)) {
      $("excel-error").textContent = "אפשר לייבא רק קובץ xlsx או csv.";
      return;
    }
    label.classList.add("is-loading");
    label.textContent = "קורא את הקובץ...";
    try {
      const read = await readFile(file, activeFields(session.business));
      if (read.error) {
        $("excel-error").textContent = read.error;
        return;
      }
      plan = buildPlan(read.rows, await loadExisting());
      plan.matchedFields = read.matchedFields;
      showPreview(file.name);
    } catch {
      $("excel-error").textContent = navigator.onLine
        ? "לא הצלחנו לקרוא את הקובץ. בדקו שזה קובץ Excel או csv תקין ונסו שוב."
        : "אין חיבור לאינטרנט. נסו שוב כשהחיבור יחזור.";
    } finally {
      label.classList.remove("is-loading");
      label.textContent = "ייבוא מוצרים מקובץ Excel";
    }
  });

  cancelButton.addEventListener("click", () => dialog.close());
  dialog.addEventListener("cancel", (event) => {
    if (busy) event.preventDefault();
  });
  dialog.addEventListener("close", () => label.focus());

  confirmButton.addEventListener("click", async () => {
    if (busy || !plan || finished) return;
    errorBox.textContent = "";
    setBusy(true, "מייבא...");
    try {
      const done = await runImport(session, plan, (text) => (confirmButton.textContent = text));
      finished = true;
      doneNote.textContent =
        `הייבוא הסתיים: נכנסו ${done.products} מוצרים חדשים, ${done.quantities} כמויות ו-${done.categories} קטגוריות חדשות.`;
      doneNote.hidden = false;
      $("import-preview").hidden = true;
      confirmButton.hidden = true;
      cancelButton.textContent = "סגירה";
      setBusy(false);
      cancelButton.disabled = false;
      cancelButton.focus();
      toast("הייבוא הסתיים");
    } catch (error) {
      const done = error.done ?? { products: 0 };
      errorBox.textContent = done.products > 0 || error.stage === "prices" || error.stage === "quantities"
        ? `הייבוא נעצר אחרי ${done.products} מוצרים. אפשר לנסות שוב עם אותו קובץ: מוצרים שכבר נכנסו ידלגו.`
        : "הייבוא לא התחיל. בדקו את החיבור ונסו שוב.";
      finished = error.stage !== "categories" && error.stage !== "count";
      setBusy(false);
      if (finished) {
        confirmButton.hidden = true;
        cancelButton.textContent = "סגירה";
      }
    } finally {
      // The import may have added categories and changed the current count
      document.dispatchEvent(new Event("countit:categories-changed"));
    }
  });

  $("template-button").addEventListener("click", () => downloadTemplate(session));
}

// ---------- Template to download ----------

async function downloadTemplate({ business }) {
  const button = $("template-button");
  const errorBox = $("excel-error");
  errorBox.textContent = "";
  button.disabled = true;
  button.textContent = "מכין את התבנית...";
  try {
    const [ExcelJS, categories, units] = await Promise.all([loadExcelJs(), loadCategories(), loadUnits()]);
    const fields = activeFields(business);
    const active = groupCategories(categories.filter((c) => c.is_active))
      .flatMap((group) => group.categories.map((c) => c.name));

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "Countit";
    const rtl = { views: [{ rightToLeft: true }] };

    const help = workbook.addWorksheet("הסבר", rtl);
    help.getColumn(1).width = 100;
    [
      `תבנית רשימת מוצרים: ${business.name}`,
      "",
      '1. בגיליון "מוצרים" כל שורה היא מוצר אחד. חובה רק שם מוצר.',
      active.length
        ? "2. קטגוריה: בוחרים מהרשימה הנפתחת. קטגוריה שלא ברשימה תיווצר בייבוא."
        : "2. קטגוריה: רשות. כל קטגוריה שתכתבו תיווצר בייבוא.",
      '3. יחידת מידה: בוחרים מהרשימה. אם ריק או לא ברשימה, ייכנס "יחידות".',
      "4. אזור / תת-קטגוריה, גודל / תיאור, מחירים, כמות והערות: רשות.",
      "5. מוצר בשם שכבר קיים בעסק לא ייווצר שוב. הכמות שלו תיכנס לספירת הייבוא.",
      ...(fields.length ? [`5א. ${fields.map((f) => f.name).join(", ")}: השדות של העסק. רשות, וייכנסו למוצרים חדשים.`] : []),
      "6. לא משנים את שמות העמודות בשורה הראשונה.",
    ].forEach((text, index) => {
      const cell = help.getCell(index + 1, 1);
      cell.value = text;
      if (index === 0) cell.font = { bold: true, size: 14 };
    });

    const sheet = workbook.addWorksheet(PRODUCT_SHEET, { ...rtl, views: [{ rightToLeft: true, state: "frozen", ySplit: 1 }] });
    sheet.columns = [
      ...COLUMNS.map((c) => ({
        header: c.headers[0], key: c.key, width: c.width, ...(c.text ? { style: { numFmt: "@" } } : {}),
      })),
      // The business's own product fields (Should 24): read back on import by their name
      ...fields.map((f) => ({ header: f.name, key: `x:${f.id}`, width: 20, style: { numFmt: "@" } })),
    ];
    sheet.getRow(1).font = { bold: true };

    const letter = (key) => sheet.getColumn(key).letter;
    if (active.length) {
      const list = workbook.addWorksheet("קטגוריות", rtl);
      list.getColumn(1).width = 30;
      list.addRows([["קטגוריה"], ...active.map((name) => [name])]);
      list.getRow(1).font = { bold: true };
      for (let row = 2; row <= TEMPLATE_ROWS + 1; row++) {
        sheet.getCell(`${letter("category")}${row}`).dataValidation = {
          type: "list", allowBlank: true, showErrorMessage: false,
          formulae: [`'קטגוריות'!$A$2:$A$${active.length + 1}`],
        };
      }
    }
    const unitList = workbook.addWorksheet("יחידות", rtl);
    unitList.addRows(units.map((unit) => [unit]));
    for (let row = 2; row <= TEMPLATE_ROWS + 1; row++) {
      sheet.getCell(`${letter("unit")}${row}`).dataValidation = {
        type: "list", allowBlank: true, showErrorMessage: false,
        formulae: [`'יחידות'!$A$1:$A$${units.length}`],
      };
    }
    workbook.views = [{ activeTab: 1 }];

    await downloadWorkbook(workbook, `${safeFileName(`תבנית-ייבוא-${business.name}`)}.xlsx`);
    toast("התבנית ירדה");
  } catch {
    errorBox.textContent = "לא הצלחנו להכין את התבנית. בדקו את החיבור ונסו שוב.";
  } finally {
    button.disabled = false;
    button.textContent = "הורדת תבנית ייבוא";
  }
}
