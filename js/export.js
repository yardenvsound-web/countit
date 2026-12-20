// Export a count to an Excel file (Should 28, ADR-34). Owner only, built in the browser.
// Sheet "ספירה": every product of the business, in the import columns (so it can be imported back)
// plus last counted by, last update and stock value. Sheet "סיכום": per group and in total.
import { supabase, fetchPrices } from "./supabase.js";
import { loadCategories, groupCategories } from "./categories.js";
import { toast } from "./logo.js";
import { activeFields } from "./product-fields.js";
import {
  loadExcelJs, COLUMNS, safeFileName, fileDate, cellDate, downloadWorkbook, fetchAll,
} from "./xlsx-lib.js";

const $ = (id) => document.getElementById(id);
const NO_GROUP = "בלי קבוצה";
const MONEY_FORMAT = "#,##0.00";

async function loadCounts() {
  const { data, error } = await supabase.from("counts")
    .select("id, started_at, source")
    .order("started_at", { ascending: false });
  if (error) throw error;
  return data;
}

function countLabel(count, currentId) {
  // With the time: two counts can start on the same day (for example an import and then a count)
  const date = cellDate(count.started_at, { withTime: true });
  if (count.id === currentId) return `הספירה הנוכחית · ${date}`;
  return `${count.source === "import" ? "ייבוא" : "ספירה"} · ${date}`;
}

// Everything the file needs, read page by page so a large business is not cut at 1000 rows
async function loadExportData(countId) {
  const [products, prices, items, profiles, categories] = await Promise.all([
    fetchAll(() => supabase.from("products")
      .select("id, name, unit, category, subcategory, size_description, barcode, notes, extra_fields")),
    // Export is the owner's: both prices through owner_product_prices() (ADR-46)
    fetchPrices(true),
    fetchAll(() => supabase.from("count_items")
      .select("product_id, quantity, last_counted_by, updated_at").eq("count_id", countId), "product_id"),
    fetchAll(() => supabase.from("profiles").select("id, display_name")),
    loadCategories(),
  ]);
  return { products, prices, items, profiles, categories };
}

// Empty cells stay empty (null), not empty text.
// Rows in category-list order (groups, then categories in each group), then categories not in
// the list (by name), then products without a category; by name inside each category.
function buildRows(data) {
  const priceOf = new Map(data.prices.map((p) => [p.product_id, p]));
  const itemOf = new Map(data.items.map((i) => [i.product_id, i]));
  const nameOf = new Map(data.profiles.map((p) => [p.id, p.display_name]));

  const order = new Map(); // category name -> { rank, group }
  groupCategories(data.categories).forEach((group, groupIndex) => {
    group.categories.forEach((category, index) => {
      order.set(category.name, { rank: groupIndex * 100000 + index, group: group.name || NO_GROUP });
    });
  });
  const rankOf = (category) => {
    if (!category) return [2, ""];
    const known = order.get(category);
    return known ? [0, known.rank] : [1, category];
  };
  const compare = (a, b) => {
    const [ka, ra] = rankOf(a.category);
    const [kb, rb] = rankOf(b.category);
    if (ka !== kb) return ka - kb;
    if (ra !== rb) return typeof ra === "number" ? ra - rb : String(ra).localeCompare(String(rb), "he", { numeric: true });
    return a.name.localeCompare(b.name, "he", { numeric: true });
  };

  return [...data.products].sort(compare).map((product) => {
    const price = priceOf.get(product.id);
    const item = itemOf.get(product.id);
    const quantity = item ? Number(item.quantity) : null;
    const purchase = price?.purchase_price ?? null;
    return {
      group: order.get(product.category)?.group ?? NO_GROUP,
      counted: Boolean(item),
      values: {
        name: product.name,
        category: product.category ?? null,
        unit: product.unit,
        subcategory: product.subcategory ?? null,
        size_description: product.size_description ?? null,
        barcode: product.barcode ?? null,
        purchase_price: purchase === null ? null : Number(purchase),
        sale_price: price?.sale_price == null ? null : Number(price.sale_price),
        quantity,
        notes: product.notes ?? null,
        ...Object.fromEntries((data.fields ?? []).map((f) => [`x:${f.id}`, product.extra_fields?.[f.id] ?? null])),
        counted_by: item ? nameOf.get(item.last_counted_by) ?? null : null,
        updated_at: item?.updated_at ? cellDate(item.updated_at, { withTime: true }) : null,
        value: quantity !== null && purchase !== null ? Math.round(quantity * Number(purchase) * 100) / 100 : null,
      },
    };
  });
}

// Per group in list order, then "בלי קבוצה" (only if it has products)
function buildSummary(rows, categories) {
  const groups = groupCategories(categories).map((g) => g.name).filter(Boolean);
  const totals = new Map([...groups, NO_GROUP].map((name) => [name, { products: 0, counted: 0, value: 0 }]));
  for (const row of rows) {
    const total = totals.get(row.group);
    total.products += 1;
    if (row.counted) total.counted += 1;
    total.value += row.values.value ?? 0;
  }
  const lines = [...totals.entries()]
    .filter(([name, t]) => name !== NO_GROUP || t.products > 0)
    .map(([name, t]) => ({ name, ...t }));
  const all = lines.reduce((sum, t) => ({
    products: sum.products + t.products, counted: sum.counted + t.counted, value: sum.value + t.value,
  }), { products: 0, counted: 0, value: 0 });
  return { lines: groups.length ? lines : [], all };
}

const EXTRA_COLUMNS = [
  { key: "counted_by", header: "עודכן לאחרונה על ידי", width: 20 },
  { key: "updated_at", header: "תאריך עדכון אחרון", width: 18 },
  { key: "value", header: "שווי מלאי ₪", width: 14, money: true },
];

async function buildWorkbook(business, count, data) {
  const ExcelJS = await loadExcelJs();
  const rows = buildRows(data);
  const summary = buildSummary(rows, data.categories);

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Countit";

  const sheet = workbook.addWorksheet("ספירה", {
    views: [{ rightToLeft: true, state: "frozen", ySplit: 1 }],
  });
  const columns = [
    ...COLUMNS.map((c) => ({ header: c.headers[0], key: c.key, width: c.width, money: c.money })),
    // The business's own product fields (Should 24), after "הערות"
    ...(data.fields ?? []).map((f) => ({ header: f.name, key: `x:${f.id}`, width: 20 })),
    ...EXTRA_COLUMNS,
  ];
  sheet.columns = columns.map(({ header, key, width }) => ({ header, key, width }));
  sheet.getRow(1).font = { bold: true };
  for (const row of rows) sheet.addRow(row.values);
  for (const column of columns) {
    if (column.money) sheet.getColumn(column.key).numFmt = MONEY_FORMAT;
  }
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };

  const summarySheet = workbook.addWorksheet("סיכום", { views: [{ rightToLeft: true }] });
  summarySheet.columns = [{ width: 32 }, { width: 12 }, { width: 12 }, { width: 16 }];
  summarySheet.addRow([business.name]).font = { bold: true, size: 14 };
  summarySheet.addRow([`ספירה מתאריך ${cellDate(count.started_at)}${count.source === "import" ? " (ייבוא)" : ""}`]);
  summarySheet.addRow([`הופק ב-${cellDate(new Date(), { withTime: true })}`]);
  summarySheet.addRow([]);
  summarySheet.addRow(["קבוצה", "מוצרים", "נספרו", "שווי מלאי ₪"]).font = { bold: true };
  for (const line of summary.lines) {
    summarySheet.addRow([line.name, line.products, line.counted, line.value]);
  }
  summarySheet.addRow(["סך הכל", summary.all.products, summary.all.counted, summary.all.value]).font = { bold: true };
  summarySheet.getColumn(4).numFmt = MONEY_FORMAT;

  const fileName = `${safeFileName(`${business.name}-ספירה-${fileDate(count.started_at)}`)}.xlsx`;
  return { workbook, fileName, rowCount: rows.length };
}

export function initExport({ business }) {
  const dialog = $("export-dialog");
  const form = $("export-form");
  const select = $("export-count");
  const confirmButton = $("export-confirm");
  const cancelButton = $("export-cancel");
  const errorBox = $("export-error");
  const openButton = $("export-button");
  let counts = [];
  let busy = false;

  openButton.addEventListener("click", async () => {
    $("excel-error").textContent = "";
    openButton.disabled = true;
    try {
      counts = await loadCounts();
    } catch {
      $("excel-error").textContent = "לא הצלחנו לטעון את הספירות. בדקו את החיבור ונסו שוב.";
      return;
    } finally {
      openButton.disabled = false;
    }
    select.replaceChildren(...counts.map((count) => {
      const option = document.createElement("option");
      option.value = count.id;
      option.textContent = countLabel(count, business.current_count_id);
      return option;
    }));
    select.value = business.current_count_id;
    errorBox.textContent = "";
    dialog.showModal();
    select.focus();
  });

  cancelButton.addEventListener("click", () => dialog.close());
  dialog.addEventListener("cancel", (event) => {
    if (busy) event.preventDefault();
  });
  dialog.addEventListener("close", () => openButton.focus());

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (busy) return;
    const count = counts.find((c) => c.id === select.value);
    if (!count) return;
    busy = true;
    confirmButton.disabled = true;
    cancelButton.disabled = true;
    confirmButton.textContent = "מכין את הקובץ...";
    errorBox.textContent = "";
    try {
      const data = await loadExportData(count.id);
      data.fields = activeFields(business);
      const { workbook, fileName } = await buildWorkbook(business, count, data);
      await downloadWorkbook(workbook, fileName);
      busy = false;
      dialog.close();
      toast("הקובץ ירד");
    } catch {
      errorBox.textContent = navigator.onLine
        ? "לא הצלחנו להכין את הקובץ. נסו שוב."
        : "אין חיבור לאינטרנט. נסו שוב כשהחיבור יחזור.";
    } finally {
      busy = false;
      confirmButton.disabled = false;
      cancelButton.disabled = false;
      confirmButton.textContent = "הורדה";
    }
  });
}

// For tests in the browser console: build the rows without downloading
export const _test = { loadExportData, buildRows, buildSummary, buildWorkbook };
