// Product list: load, search, quantity entry + save (with history and the
// "already counted" alert), the edit dialog, and live updates (Supabase Realtime, ADR-39).
import { supabase, fetchAll, fetchPrices, savePrices } from "./supabase.js";
import {
  ICON_WARNING, renderProductFields, loadUnits, fillUnits, fillCategories, readProductFields,
  fillProductFields, validateProduct, setFieldError, clearErrorsOnInput, parseQuantity, normalizeName, formatQuantity,
  readPrices, fillPrices, formatPrice, readExtraFields, priceMode, hasPriceValue,
  showUnit, unitText,
} from "./product-form.js";
import { activeFields, extraValues } from "./product-fields.js";
import { canScan, setupScanner, barcodeKey } from "./scanner.js";
import { loadCategories, groupCategories } from "./categories.js";
import { toast } from "./logo.js";

const ICON_LOCK =
  '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';

const MSG_OFFLINE = "העדכון לא נשמר. בדקו את החיבור ונסו שוב.";
const MSG_BLOCKED = "המוצר חסום לעדכון.";

const state = {
  session: null,
  products: new Map(), // id -> product
  items: new Map(), // product id -> count_items row of the current count
  names: new Map(), // profile id -> display name
  prices: new Map(), // product id -> product_prices row (only rows RLS lets this user read)
  cards: new Map(), // product id -> <li>, built only when first shown (large businesses, ADR-37)
  sorted: [], // products sorted by name
  limit: 0, // how many matching cards the list shows now
  categories: [], // categories table rows of the business (active and hidden)
  filter: { group: null, category: null }, // chosen chip(s); both null = "all"
  openEditor: null, // product id whose quantity editor is open
  fields: [], // the business's active product fields (Should 24), searched like the fixed ones
  scan: null, // { code, key } after a barcode scan: the list shows only exact barcode matches
};

// Live updates (ADR-39): changes are collected and handled every 300 ms
const live = {
  queue: [], // Realtime changes not handled yet
  timer: null,
  down: false, // the channel lost its connection
  hiddenAt: null, // when the page went to the background
  loading: false, // a full reload is running
  reloadAgain: false, // another reload was asked for while one was running
  needsReload: false, // reload waits until the open editor / edit dialog closes
  needsLayout: false, // list order / filter changed while an editor was open
  dirty: new Set(), // product ids whose card waits for the open editor to close
};
const LIVE_DELAY = 300;
const LIVE_MAX_BATCH = 200; // more changes at once (an import): one full reload instead
const BACKGROUND_RELOAD = 30_000;
const PRODUCT_COLUMNS = ["id", "name", "unit", "category", "subcategory", "size_description", "notes", "barcode", "is_blocked", "extra_fields"];
const PRODUCT_SELECT = PRODUCT_COLUMNS.join(", ");

const $ = (id) => document.getElementById(id);

export async function initProductsPage(session) {
  state.session = session;
  state.fields = activeFields(session.business);
  $("search").addEventListener("input", () => {
    state.scan = null; // typing (or clearing) leaves the scan result for a normal search
    applySearch();
  });
  setupScan();

  const query = new URLSearchParams(location.search).get("q");
  if (query) $("search").value = query;

  setupEditDialog();
  setupLinkDialog();
  if (new URLSearchParams(location.search).get("prices") === "failed") {
    showPageError("המוצר נשמר, אבל המחירים לא. אפשר להוסיף אותם בעריכת המוצר.");
  }
  await loadData();
  startLive();
}

// ---------- Loading ----------

// keepView: a reload in the background (reconnect, many changes) keeps the search,
// the filter and how many cards are shown, and a failure keeps the list on screen.
async function loadData({ keepView = false } = {}) {
  const { business } = state.session;
  if (!business.current_count_id) {
    showPageError("אין ספירה פעילה בעסק. פנו לבעל העסק.");
    return;
  }

  // Page by page: Supabase returns at most 1000 rows per request
  let products, items, profiles, prices, categories;
  try {
    [products, items, profiles, prices, categories] = await Promise.all([
      fetchAll(() => supabase.from("products")
        .select(PRODUCT_SELECT)),
      fetchAll(() => supabase.from("count_items")
        .select("product_id, quantity, version, last_counted_by, updated_at")
        .eq("count_id", business.current_count_id), "product_id"),
      fetchAll(() => supabase.from("profiles").select("id, display_name")),
      // Owner: both prices. Employee: sale price only, and only when the owner allows it (ADR-46)
      fetchPrices(state.session.profile.role === "owner"),
      // Without the category list the page still works, just without the filter row
      loadCategories().catch(() => []),
    ]);
  } catch {
    if (keepView) {
      setConnection(false);
      return;
    }
    showPageError("אין חיבור לאינטרנט. נסו לרענן את הדף.");
    $("list-status").textContent = "";
    return;
  }

  state.products = new Map(products.map((p) => [p.id, p]));
  state.items = new Map(items.map((i) => [i.product_id, i]));
  state.names = new Map(profiles.map((p) => [p.id, p.display_name]));
  state.prices = new Map(prices.map((p) => [p.product_id, p]));
  // A background reload that finished after the user opened an editor: try again when it closes
  if (keepView && (state.openEditor || $("edit-dialog").open)) {
    live.needsReload = true;
    return;
  }
  state.categories = categories;
  restoreFilter();
  renderFilter();
  live.dirty.clear();
  if (keepView) {
    state.cards.clear();
    state.openEditor = null;
    state.sorted = sortedProducts();
    applySearch({ keepLimit: true });
  } else {
    renderList();
  }
}

// Reloads everything in the background, but never under the user's fingers:
// with a quantity editor or the edit dialog open, it waits until they close.
async function reload() {
  if (state.openEditor || $("edit-dialog").open) {
    live.needsReload = true;
    return;
  }
  if (live.loading) {
    live.reloadAgain = true;
    return;
  }
  live.loading = true;
  try {
    // An import or "start a new count" changes the current count: reload with the new one
    if (await countIsNew()) return;
    await loadData({ keepView: true });
  } finally {
    live.loading = false;
  }
  if (live.reloadAgain) {
    live.reloadAgain = false;
    reload();
  }
}

function showPageError(text) {
  $("page-error").textContent = text;
}

// ---------- Rendering ----------

function sortedProducts() {
  return [...state.products.values()].sort((a, b) => a.name.localeCompare(b.name, "he"));
}

// How many cards are shown at first and added by "show more". A supermarket has ~21,000
// products, and a card for each one makes the phone slow (ADR-37).
const PAGE_SIZE = 150;

function renderList() {
  state.cards.clear();
  state.openEditor = null;
  state.sorted = sortedProducts();
  state.limit = PAGE_SIZE;
  applySearch();
}

function cardFor(product) {
  let card = state.cards.get(product.id);
  if (!card) {
    card = buildCard(product);
    state.cards.set(product.id, card);
  }
  return card;
}

function moreButton(remaining) {
  const item = document.createElement("li");
  item.className = "list-more";
  const button = text("button", "btn btn-secondary", `הצג עוד מוצרים (עוד ${remaining.toLocaleString("he-IL")})`);
  button.type = "button";
  button.addEventListener("click", () => {
    state.limit += PAGE_SIZE;
    applySearch({ keepLimit: true });
  });
  item.append(button);
  return item;
}

function rerenderCard(productId) {
  const old = state.cards.get(productId);
  const product = state.products.get(productId);
  if (!old || !product) return;
  const card = buildCard(product);
  card.hidden = old.hidden;
  old.replaceWith(card);
  state.cards.set(productId, card);
}

function timeAgo(dateString) {
  const seconds = Math.round((Date.now() - new Date(dateString).getTime()) / 1000);
  if (seconds < 60) return "לפני רגע";
  const rtf = new Intl.RelativeTimeFormat("he", { numeric: "auto" });
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return rtf.format(-minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (hours < 24) return rtf.format(-hours, "hour");
  return rtf.format(-Math.round(hours / 24), "day");
}

function text(tag, className, content) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  el.textContent = content;
  return el;
}

function buildCard(product) {
  const item = state.items.get(product.id);
  const quantity = item ? Number(item.quantity) : 0;

  const card = document.createElement("li");
  card.className = "card product-card";
  card.dataset.id = product.id;
  if (product.is_blocked) card.classList.add("product-card--blocked");

  const main = document.createElement("div");
  main.className = "product-card__main";

  // Details side
  const info = document.createElement("div");
  info.className = "product-card__info";
  if (product.is_blocked) {
    info.append(text("h3", "product-card__name", product.name));
  } else {
    const nameButton = text("button", "product-card__name product-card__name--link", product.name);
    nameButton.type = "button";
    nameButton.setAttribute("aria-label", `עריכת פרטי ${product.name}`);
    nameButton.addEventListener("click", () => openEditDialog(product.id, nameButton));
    info.append(nameButton);
  }
  if (showUnit(state.session.business)) info.append(text("p", "text-small", `יחידה: ${product.unit}`));

  const extra = [product.subcategory, product.size_description].filter(Boolean).join(" · ");
  if (extra) info.append(text("p", "text-small product-card__extra", extra));

  const priceRow = state.prices.get(product.id);
  const priceParts = [];
  if (priceRow?.purchase_price != null) priceParts.push(`קנייה: ${formatPrice(priceRow.purchase_price)} ₪`);
  if (priceRow?.sale_price != null) priceParts.push(`מכירה: ${formatPrice(priceRow.sale_price)} ₪`);
  if (priceParts.length) info.append(text("p", "product-card__prices", priceParts.join(" · ")));

  const qtyLine = text("p", "text-small", product.is_blocked ? "כמות: " : "כמות נוכחית: ");
  const qtyNumber = text("span", "number product-card__qty", formatQuantity(quantity));
  qtyNumber.dir = "ltr";
  qtyLine.append(qtyNumber);
  if (quantity < 0) qtyLine.append(" ", text("span", "badge badge--shortage", "חוסר"));
  info.append(qtyLine);

  if (item) {
    const who = state.names.get(item.last_counted_by) || "משתמש";
    info.append(text("p", "caption product-card__updated", `עודכן: ${who} ${timeAgo(item.updated_at)}`));
  }
  main.append(info);

  if (product.is_blocked) {
    const locked = document.createElement("p");
    locked.className = "locked-label";
    locked.innerHTML = ICON_LOCK;
    locked.append(" חסום לעדכון");
    main.append(locked);
    card.append(main);
    return card;
  }

  // Quantity side: "+", quantity, "-" (RTL order)
  const controls = document.createElement("div");
  controls.className = "qty-controls";
  const plus = qtyButton("+", `הוספה של 1 ל${product.name}`);
  const value = text("button", "qty-value", "עדכון כמות");
  value.type = "button";
  value.setAttribute("aria-label", `עדכון כמות ל${product.name}`);
  const minus = qtyButton("−", `הפחתה של 1 מ${product.name}`);
  controls.append(plus, value, minus);
  main.append(controls);
  card.append(main);

  const editor = buildEditor(product, card);
  card.append(editor.form);

  plus.addEventListener("click", () => editor.step(1));
  minus.addEventListener("click", () => editor.step(-1));
  value.addEventListener("click", () => editor.open(""));
  return card;
}

function qtyButton(label, ariaLabel) {
  const button = text("button", "qty-button", label);
  button.type = "button";
  button.setAttribute("aria-label", ariaLabel);
  return button;
}

// ---------- Quantity editor inside the card ----------
// Save flow (spec/ARCHITECTURE.md "how a quantity update works"):
// not counted yet -> insert; already counted -> "already counted" alert first,
// and only "confirm" adds, with a conditional update on `version`.

function buildEditor(product, card) {
  const inputId = `qty-${product.id}`;
  const form = document.createElement("form");
  form.className = "qty-editor";
  form.noValidate = true;
  form.hidden = true;
  form.innerHTML = `
    <div class="field">
      <label for="${inputId}">כמה ספרת?</label>
      <input id="${inputId}" type="number" step="any" dir="ltr" aria-describedby="${inputId}-error">
      <p class="field-error" id="${inputId}-error" role="alert"></p>
    </div>
    <div class="button-row" data-actions>
      <button type="submit" class="btn btn-primary">שמור</button>
      <button type="button" class="btn btn-secondary" data-cancel>ביטול</button>
    </div>
    <div class="warning-card counted-alert" data-alert role="alert" hidden>
      <p class="warning-card__text" data-alert-text></p>
      <p class="text-small" data-alert-changed hidden>הכמות השתנתה בזמן שההתראה הייתה פתוחה.</p>
      <div class="button-row">
        <button type="button" class="btn btn-primary" data-confirm>אישור הוספה</button>
        <button type="button" class="btn btn-secondary" data-alert-cancel>ביטול</button>
      </div>
    </div>`;

  const input = form.querySelector("input");
  const error = form.querySelector(".field-error");
  const actions = form.querySelector("[data-actions]");
  const saveButton = form.querySelector('button[type="submit"]');
  const alertBox = form.querySelector("[data-alert]");
  const alertText = form.querySelector("[data-alert-text]");
  const alertChanged = form.querySelector("[data-alert-changed]");
  const confirmButton = form.querySelector("[data-confirm]");

  // While the alert is open: the quantity to add and the row version it was shown for
  let pending = null;
  let busy = false;

  function setError(message) {
    error.textContent = message;
    input.classList.toggle("is-invalid", Boolean(message));
    input.setAttribute("aria-invalid", message ? "true" : "false");
  }

  function open(startValue) {
    if (pending) return;
    if (state.openEditor && state.openEditor !== product.id) {
      closeEditorOf(state.openEditor);
    }
    state.openEditor = product.id;
    if (form.hidden) {
      form.hidden = false;
      input.value = startValue;
      setError("");
    }
    input.focus();
  }

  function close() {
    hideAlert();
    form.hidden = true;
    setError("");
    if (state.openEditor === product.id) {
      state.openEditor = null;
      afterEditorClosed();
    }
  }
  card.closeEditor = close;

  // "+" / "-": open with 1 / -1, or change the number in the open field by one
  function step(delta) {
    if (pending) return;
    if (form.hidden) {
      open(String(delta));
      return;
    }
    const current = parseQuantity(input.value) ?? 0;
    input.value = String(round(current + delta));
    setError("");
    input.focus();
  }

  function showAlert(row, added, changed) {
    pending = { added, version: row.version, quantityBefore: Number(row.quantity) };
    state.items.set(product.id, row);

    const who = state.names.get(row.last_counted_by) || "משתמש";
    const quantity = Number(row.quantity);
    const number = document.createElement("bdi");
    number.dir = "ltr";
    number.className = "number";
    number.textContent = formatQuantity(quantity);
    alertText.innerHTML = ICON_WARNING;
    const body = document.createElement("span");
    const unit = unitText(product.unit, state.session.business);
    body.append(`המוצר כבר נספר על ידי ${who}, `, number, unit ? ` ${unit}` : "");
    if (quantity < 0) body.append(" (חוסר)");
    body.append(". להוסיף את הספירה שלך?");
    alertText.append(body);

    // Keep the card's own number in step with the alert
    const cardQty = card.querySelector(".product-card__qty");
    if (cardQty) cardQty.textContent = formatQuantity(quantity);
    const cardUpdated = card.querySelector(".product-card__updated");
    if (cardUpdated) cardUpdated.textContent = `עודכן: ${who} ${timeAgo(row.updated_at)}`;

    alertChanged.hidden = !changed;
    input.readOnly = true;
    actions.hidden = true;
    alertBox.hidden = false;
    confirmButton.disabled = false;
    confirmButton.textContent = "אישור הוספה";
    confirmButton.focus();
  }

  function hideAlert() {
    pending = null;
    input.readOnly = false;
    actions.hidden = false;
    alertBox.hidden = true;
  }

  // Saved: show the new quantity and move focus back to the card's quantity button
  function finish(row) {
    setItem(row);
    state.openEditor = null;
    live.dirty.delete(product.id);
    rerenderCard(product.id);
    state.cards.get(product.id)?.querySelector(".qty-value")?.focus();
    afterEditorClosed();
  }

  // Cancel in the alert: nothing is saved; the card shows the latest quantity
  function cancelAlert() {
    if (busy) return;
    finish(state.items.get(product.id));
  }

  async function handleFailure(err) {
    const reason = err?.rejected || err?.noRow ? await rejectionReason(product.id) : null;
    if (reason === "count-changed") return countChanged();
    if (reason === "blocked") {
      hideAlert();
      setError(MSG_BLOCKED);
      setTimeout(loadData, 1500);
      return;
    }
    if (pending) {
      confirmButton.disabled = false;
      confirmButton.textContent = "אישור הוספה";
      alertChanged.hidden = true;
      setError(MSG_OFFLINE);
    } else {
      setError(MSG_OFFLINE);
    }
  }

  // The owner blocked the product while the editor was open (live update)
  card.blockEditor = () => {
    hideAlert();
    form.hidden = true;
    if (state.openEditor === product.id) state.openEditor = null;
  };

  form.querySelector("[data-cancel]").addEventListener("click", close);
  form.querySelector("[data-alert-cancel]").addEventListener("click", cancelAlert);
  form.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (pending) cancelAlert();
    else close();
  });
  input.addEventListener("input", () => setError(""));

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (pending || busy) return;
    const added = parseQuantity(input.value);
    if (added === null) {
      setError("יש להזין כמות (אפשר 0 או מספר שלילי)");
      input.focus();
      return;
    }
    setError("");
    busy = true;
    saveButton.disabled = true;
    saveButton.textContent = "שומר...";
    try {
      const result = await saveIfNotCounted(product.id, added);
      if (result.saved) finish(result.saved);
      else showAlert(result.counted, added, false);
    } catch (err) {
      await handleFailure(err);
    } finally {
      busy = false;
      saveButton.disabled = false;
      saveButton.textContent = "שמור";
    }
  });

  confirmButton.addEventListener("click", async () => {
    if (!pending || busy) return;
    busy = true;
    setError("");
    confirmButton.disabled = true;
    confirmButton.textContent = "שומר...";
    try {
      const result = await addToCounted(product.id, pending);
      if (result.saved) finish(result.saved);
      else showAlert(result.counted, pending.added, true); // someone added meanwhile
    } catch (err) {
      await handleFailure(err);
    } finally {
      busy = false;
    }
  });

  return { form, open, step };
}

function closeEditorOf(productId) {
  state.cards.get(productId)?.closeEditor?.();
}

// ---------- Saving a count ----------

const ITEM_COLUMNS = "product_id, quantity, version, last_counted_by, updated_at";

function round(value) {
  return Math.round(value * 1000) / 1000;
}

function isRejectedError(error) {
  return error?.code === "42501"; // row level security rejected the write
}

// The latest row of the product in the current count (null = not counted yet)
async function readItem(productId) {
  const { data, error } = await supabase.from("count_items")
    .select(ITEM_COLUMNS)
    .eq("count_id", state.session.business.current_count_id)
    .eq("product_id", productId)
    .maybeSingle();
  if (error) throw error;
  if (data) await ensureName(data.last_counted_by);
  return data;
}

// Counted by a user added after the page loaded: read their name once
async function ensureName(userId) {
  if (!userId || state.names.has(userId)) return;
  const { data: who } = await supabase.from("profiles")
    .select("id, display_name").eq("id", userId).maybeSingle();
  if (who) state.names.set(who.id, who.display_name);
}

// Keeps the newest row: a live update may arrive before or after our own save's answer
function setItem(row) {
  if (!row) return;
  const current = state.items.get(row.product_id);
  if (current && current.version > row.version) return;
  state.items.set(row.product_id, row);
}

async function addHistory(productId, added, before, after) {
  const { business, profile } = state.session;
  const { error } = await supabase.from("count_entries").insert({
    business_id: business.id, count_id: business.current_count_id, product_id: productId,
    user_id: profile.id, quantity_added: round(added),
    quantity_before: before, quantity_after: after,
  });
  if (error) console.error("History entry was not saved", error);
}

// Not counted yet: insert the row. Already counted: return it, so the alert can be shown.
async function saveIfNotCounted(productId, added) {
  const { business, profile } = state.session;
  const current = await readItem(productId);
  if (current) return { counted: current };

  const { data, error } = await supabase.from("count_items")
    .insert({
      count_id: business.current_count_id, product_id: productId, business_id: business.id,
      quantity: round(added), version: 1, last_counted_by: profile.id,
    })
    .select(ITEM_COLUMNS)
    .single();
  if (error?.code === "23505") {
    // Someone counted it a moment ago
    const counted = await readItem(productId);
    if (counted) return { counted };
    throw new Error("conflict");
  }
  if (isRejectedError(error)) throw { rejected: true };
  if (error) throw error;

  await addHistory(productId, added, 0, Number(data.quantity));
  return { saved: data };
}

// "Confirm add": one conditional update on the version shown in the alert.
// No row updated = someone added meanwhile: return the fresh row for an updated alert.
async function addToCounted(productId, { added, version, quantityBefore }) {
  const { business, profile } = state.session;
  const { data, error } = await supabase.from("count_items")
    .update({
      quantity: round(quantityBefore + added),
      version: version + 1,
      last_counted_by: profile.id,
    })
    .eq("count_id", business.current_count_id).eq("product_id", productId).eq("version", version)
    .select(ITEM_COLUMNS);
  if (isRejectedError(error)) throw { rejected: true };
  if (error) throw error;

  if (data.length === 1) {
    await addHistory(productId, added, quantityBefore, Number(data[0].quantity));
    return { saved: data[0] };
  }

  // Not updated: a newer version, a blocked product, or a new count
  const counted = await readItem(productId);
  if (!counted || counted.version === version) throw { noRow: true };
  return { counted };
}

// Why a write was rejected: the owner started a new count, or the product is blocked
async function rejectionReason(productId) {
  const { business } = state.session;
  const [businessRow, productRow] = await Promise.all([
    supabase.from("businesses").select("current_count_id").eq("id", business.id).maybeSingle(),
    supabase.from("products").select("is_blocked").eq("id", productId).maybeSingle(),
  ]);
  const countId = businessRow.data?.current_count_id;
  if (countId && countId !== business.current_count_id) {
    business.current_count_id = countId;
    return "count-changed";
  }
  if (productRow.data?.is_blocked) return "blocked";
  return null;
}

// The owner started a new count while this page was open: reload with the new count
function countChanged() {
  const notice = $("page-notice");
  notice.innerHTML = ICON_WARNING;
  notice.append(" בעל העסק התחיל ספירה חדשה. הרשימה נטענה מחדש, אפשר להמשיך לספור.");
  notice.hidden = false;
  loadData();
}

// ---------- Search and category filter ----------

function matches(product, query) {
  // A typed number with leading zeros still finds a barcode saved without them (and the reverse)
  const digits = /^\d+$/.test(query) ? barcodeKey(query) : "";
  if (digits && barcodeKey(product.barcode).includes(digits)) return true;
  return [product.name, product.category, product.subcategory, product.size_description, product.notes, product.barcode,
    ...extraValues(product, state.fields)]
    .some((field) => normalizeName(field).includes(query));
}

function activeGroups() {
  return groupCategories(state.categories.filter((c) => c.is_active));
}

// Category names that pass the current filter; null = no filter ("all")
function filterNames() {
  const { group, category } = state.filter;
  if (category) return new Set([category]);
  if (group) {
    const found = activeGroups().find((g) => g.name === group);
    return new Set((found?.categories ?? []).map((c) => c.name));
  }
  return null;
}

function filterLabel() {
  return state.filter.category || state.filter.group || "";
}

function filterKey() {
  return `countit-filter-${state.session.business.id}`;
}

// Keeps the chosen filter when coming back from "add product"; drops it if it no longer exists
function restoreFilter() {
  let saved = state.filter;
  try {
    saved = JSON.parse(sessionStorage.getItem(filterKey())) ?? saved;
  } catch {
    // ignore a broken saved value
  }
  const groups = activeGroups();
  const group = groups.find((g) => g.name && g.name === saved.group);
  const names = new Set(state.categories.filter((c) => c.is_active).map((c) => c.name));
  if (saved.group && !group) saved = { group: null, category: null };
  if (saved.category && !names.has(saved.category)) saved = { group: saved.group && group ? saved.group : null, category: null };
  state.filter = { group: saved.group ?? null, category: saved.category ?? null };
}

function setFilter(group, category) {
  state.filter = { group, category };
  try {
    sessionStorage.setItem(filterKey(), JSON.stringify(state.filter));
  } catch {
    // private mode: the filter just is not kept
  }
  renderFilter();
  applySearch();
}

function chip(label, pressed, onClick) {
  const button = text("button", "chip", label);
  button.type = "button";
  button.setAttribute("aria-pressed", String(pressed));
  button.addEventListener("click", onClick);
  return button;
}

// Row 1: "all", the groups, then categories without a group. Row 2: the categories of the chosen group.
function renderFilter() {
  const row = $("category-filter");
  const sub = $("category-subfilter");
  const groups = activeGroups();
  if (groups.length === 0) {
    row.hidden = true;
    sub.hidden = true;
    return;
  }
  const { group, category } = state.filter;
  const chips = [chip("הכל", !group && !category, () => setFilter(null, null))];
  for (const g of groups.filter((g) => g.name)) {
    chips.push(chip(g.name, group === g.name, () => setFilter(g.name, null)));
  }
  for (const c of groups.find((g) => !g.name)?.categories ?? []) {
    chips.push(chip(c.name, !group && category === c.name, () => setFilter(null, c.name)));
  }
  row.replaceChildren(...chips);
  row.hidden = false;

  const chosen = group && groups.find((g) => g.name === group);
  if (!chosen) {
    sub.hidden = true;
    sub.replaceChildren();
    return;
  }
  sub.setAttribute("aria-label", `סינון בתוך ${group}`);
  sub.replaceChildren(
    chip(`כל ${group}`, !category, () => setFilter(group, null)),
    ...chosen.categories.map((c) => chip(c.name, category === c.name, () => setFilter(group, c.name))),
  );
  sub.hidden = false;
  row.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
}

// Shows the first matching cards (state.limit) and a "show more" button for the rest.
// A new search or filter starts again from the first page.
function applySearch({ keepLimit = false } = {}) {
  if (!keepLimit) state.limit = PAGE_SIZE;
  $("scan-empty").hidden = true;
  if (state.scan) {
    applyScan();
    return;
  }
  const raw = $("search").value;
  const query = normalizeName(raw);
  const names = filterNames();
  // Latest data of each product (an edit replaces the object in state.products)
  const matching = state.sorted.map((p) => state.products.get(p.id)).filter((product) =>
    product && (!names || names.has(product.category)) && (!query || matches(product, query)));
  const visible = matching.length;
  const shown = matching.slice(0, state.limit).map(cardFor);
  if (visible > shown.length) shown.push(moreButton(visible - shown.length));
  $("product-list").replaceChildren(...shown);

  const total = state.products.size;
  const label = filterLabel();
  const status = $("list-status");
  if (total === 0) status.textContent = "אין עדיין מוצרים בעסק.";
  else if (query) status.textContent = visible ? `נמצאו ${visible} מוצרים${label ? ` ב${label}` : ""}` : "";
  else if (names) status.textContent = visible ? `${visible} מוצרים ב${label}` : "";
  else status.textContent = `${total} מוצרים`;

  const nothing = (query || names) && visible === 0;
  const empty = $("empty-state");
  empty.hidden = !nothing;
  $("empty-title").textContent = names && !query ? `אין מוצרים ב${label}` : "לא נמצא מוצר";
  // When nothing matches a search, every "add product" link carries what was typed as the new name
  const addHref = query && visible === 0
    ? `new-product.html?name=${encodeURIComponent(raw.trim())}`
    : "new-product.html";
  for (const id of ["empty-add", "add-product", "nav-add"]) $(id).href = addHref;
}

// ---------- Barcode scan (Should 12, ADR-43) ----------

function setupScan() {
  if (!canScan()) return;
  const button = $("scan-button");
  button.hidden = false;
  button.closest(".search").classList.add("search--scan");
  const scanner = setupScanner({
    dialog: $("scan-dialog"),
    video: $("scan-video"),
    statusEl: $("scan-status"),
    messageEl: $("scan-message"),
    closeButton: $("scan-close"),
    onResult: showScanResult,
  });
  button.addEventListener("click", () => scanner.open());
  $("scan-again").addEventListener("click", () => scanner.open());
}

function showScanResult(code) {
  $("search").value = code;
  state.scan = { code, key: barcodeKey(code) };
  applySearch();
}

// Shortest saved code that may match the end of a scanned barcode (ADR-45).
// Shorter codes (2-4 digits) end too many barcodes by chance.
const MIN_TAIL_KEY = 5;

// Products whose barcode is the scanned one (leading zeros ignored), whatever the filter.
// No exact match: products whose saved code is the end of the scanned barcode
// (printed 7290000123456, saved as the register's item code 123456).
function applyScan() {
  const { code, key } = state.scan;
  const products = key ? state.sorted.map((p) => state.products.get(p.id)).filter(Boolean) : [];
  let matching = products.filter((product) => barcodeKey(product.barcode) === key);
  let byTail = false;
  if (!matching.length && key) {
    matching = products.filter((product) => {
      const saved = barcodeKey(product.barcode);
      return saved.length >= MIN_TAIL_KEY && saved.length < key.length && key.endsWith(saved);
    });
    byTail = matching.length > 0;
  }
  $("product-list").replaceChildren(...matching.map(cardFor));
  $("empty-state").hidden = true;
  $("list-status").textContent = !matching.length ? ""
    : byTail && matching.length > 1 ? `נמצאו ${matching.length} מוצרים שהקוד שלהם תואם לסוף הברקוד ${code}. בחרו את המוצר הנכון.`
    : byTail ? `נמצא לפי סוף הברקוד ${code}`
    : `נמצא לפי ברקוד ${code}`;

  const addHref = matching.length ? "new-product.html" : `new-product.html?barcode=${encodeURIComponent(code)}`;
  for (const id of ["add-product", "nav-add"]) $(id).href = addHref;
  if (!matching.length) {
    $("scan-empty-code").textContent = code;
    $("scan-empty-add").href = addHref;
    $("scan-empty").hidden = false;
    $("scan-empty").scrollIntoView({ block: "nearest" });
  } else {
    matching[0] && state.cards.get(matching[0].id)?.scrollIntoView({ block: "nearest" });
  }
}

// ---------- Link a scanned barcode to an existing product (ADR-45) ----------

const LINK_RESULTS = 30;

function setupLinkDialog() {
  const dialog = $("link-dialog");
  const search = $("link-search");
  const list = $("link-list");
  const saveButton = $("link-save");
  const errorBox = $("link-error");
  let code = "";
  let chosen = null;

  function showPick() {
    chosen = null;
    $("link-pick").hidden = false;
    $("link-confirm").hidden = true;
    saveButton.hidden = true;
    $("link-cancel").textContent = "ביטול";
    errorBox.textContent = "";
  }

  function renderResults() {
    const query = normalizeName(search.value);
    const status = $("link-status");
    if (!query) {
      list.replaceChildren();
      status.textContent = "הקלידו את שם המוצר או את קוד הפריט שלו.";
      return;
    }
    const found = [];
    for (const p of state.sorted) {
      const product = state.products.get(p.id);
      if (product && matches(product, query)) found.push(product);
      if (found.length > LINK_RESULTS) break;
    }
    status.textContent = !found.length ? "לא נמצא מוצר"
      : found.length > LINK_RESULTS ? `מוצגים ${LINK_RESULTS} הראשונים. הוסיפו עוד מילה כדי לצמצם.` : "";
    list.replaceChildren(...found.slice(0, LINK_RESULTS).map((product) => {
      const li = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.className = "block-row link-row";
      const info = document.createElement("span");
      info.className = "block-row__info";
      info.append(text("span", "block-row__name", product.name));
      const caption = text("span", "caption",
        [unitText(product.unit, state.session.business), product.barcode].filter(Boolean).join(" · "));
      caption.dir = "auto";
      info.append(caption);
      button.append(info, text("span", "link-row__action", "בחירה"));
      button.addEventListener("click", () => choose(product));
      li.append(button);
      return li;
    }));
  }

  function choose(product) {
    chosen = product;
    $("link-pick").hidden = true;
    $("link-confirm").hidden = false;
    saveButton.hidden = false;
    $("link-cancel").textContent = "חזרה";
    const box = $("link-confirm-text");
    box.replaceChildren();
    const bdi = (value) => { const b = text("bdi", "number", value); b.dir = "ltr"; return b; };
    box.append("הברקוד ", bdi(code), " יישמר במוצר ", text("strong", "", product.name), ".");
    if (product.barcode && barcodeKey(product.barcode) !== barcodeKey(code)) {
      box.append(" הקוד הקודם שלו, ", bdi(product.barcode), ", יוחלף.");
    }
    saveButton.focus();
  }

  $("scan-empty-link").addEventListener("click", () => {
    code = state.scan?.code ?? "";
    if (!code) return;
    $("link-code").textContent = code;
    search.value = "";
    showPick();
    renderResults();
    dialog.showModal();
    search.focus();
  });
  search.addEventListener("input", renderResults);
  $("link-cancel").addEventListener("click", () => {
    if (chosen) { showPick(); search.focus(); } else dialog.close();
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close(); // click on the backdrop
  });

  saveButton.addEventListener("click", async () => {
    if (!chosen) return;
    errorBox.textContent = "";
    saveButton.disabled = true;
    saveButton.textContent = "שומר...";
    const { data, error } = await supabase.from("products")
      .update({ barcode: code.slice(0, 50) })
      .eq("id", chosen.id)
      .select(PRODUCT_SELECT);
    saveButton.disabled = false;
    saveButton.textContent = "שיוך";
    if (error && !isRejectedError(error)) {
      errorBox.textContent = "הברקוד לא נשמר. בדקו את החיבור ונסו שוב.";
      return;
    }
    if (error || !data?.length) {
      errorBox.textContent = "המוצר חסום לעריכה.";
      return;
    }
    state.products.set(chosen.id, data[0]);
    rerenderCard(chosen.id);
    dialog.close();
    toast("הברקוד שויך למוצר");
    applySearch(); // the scan now finds the product
  });
}

// ---------- Edit dialog ----------

const EDIT_PREFIX = "edit";
let editingId = null;
let returnFocusTo = null;

function setupEditDialog() {
  const dialog = $("edit-dialog");
  const form = $("edit-form");
  renderProductFields($("edit-fields"), EDIT_PREFIX, {
    withUnit: showUnit(state.session.business),
    prices: priceMode(state.session), extraFields: activeFields(state.session.business),
  });
  clearErrorsOnInput(form, EDIT_PREFIX);

  $("edit-cancel").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close(); // click on the backdrop
  });
  dialog.addEventListener("close", () => {
    editingId = null;
    returnFocusTo?.isConnected && returnFocusTo.focus();
    afterEditorClosed();
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const fields = {
      ...readProductFields(form, EDIT_PREFIX),
      // Merged with the stored values, so values of hidden fields are kept (ADR-42)
      extra_fields: readExtraFields(form, state.products.get(editingId)?.extra_fields),
    };
    if (!validateProduct(form, EDIT_PREFIX, fields)) return;
    // No unit field (hidden units, ADR-47): the stored unit stays as it is
    if (fields.unit === undefined) delete fields.unit;

    const saveButton = $("edit-save");
    const errorBox = $("edit-error");
    errorBox.textContent = "";
    saveButton.disabled = true;
    saveButton.textContent = "שומר...";

    // Only product details change; quantities and history are untouched
    const { data, error } = await supabase.from("products")
      .update(fields)
      .eq("id", editingId)
      .select(PRODUCT_SELECT);

    saveButton.disabled = false;
    saveButton.textContent = "שמור";
    if (error && !isRejectedError(error)) {
      errorBox.textContent = MSG_OFFLINE.replace("העדכון", "השינוי");
      return;
    }
    if (error || data.length === 0) {
      errorBox.textContent = "המוצר חסום לעריכה.";
      return;
    }

    const id = editingId;
    state.products.set(id, data[0]);

    // Prices are a second step in their own table. Owner: both. Employee: sale price only (ADR-46)
    const prices = readPrices(form, EDIT_PREFIX);
    const hadPrices = state.prices.has(id);
    if (prices && (hadPrices || hasPriceValue(prices))) {
      const saved = await savePrices({ productId: id, businessId: state.session.business.id, prices, exists: hadPrices });
      if (!saved) {
        rerenderCard(id);
        errorBox.textContent = "פרטי המוצר נשמרו, המחיר לא. נסו לשמור שוב.";
        return;
      }
      state.prices.set(id, { ...state.prices.get(id), ...saved });
    }

    rerenderCard(id);
    returnFocusTo = state.cards.get(id)?.querySelector(".product-card__name");
    dialog.close();
    applySearch();
  });
}

async function openEditDialog(productId, opener) {
  const product = state.products.get(productId);
  if (!product || product.is_blocked) return;

  const form = $("edit-form");
  const withUnit = Boolean(form.querySelector(`#${EDIT_PREFIX}-unit`));
  let units = [];
  try {
    if (withUnit) units = await loadUnits();
  } catch {
    showPageError("אין חיבור לאינטרנט. נסו לרענן את הדף.");
    return;
  }

  editingId = productId;
  returnFocusTo = opener;
  fillProductFields(form, EDIT_PREFIX, product);
  fillPrices(form, EDIT_PREFIX, state.prices.get(productId));
  if (withUnit) fillUnits(form.querySelector(`#${EDIT_PREFIX}-unit`), units, product.unit);
  fillCategories(form.querySelector(`#${EDIT_PREFIX}-category`), [...state.products.values()], state.categories);
  for (const name of ["name", "unit", "purchase_price", "sale_price"]) setFieldError(form, EDIT_PREFIX, name, "");
  $("edit-error").textContent = "";
  $("edit-dialog").showModal();
  form.querySelector(`#${EDIT_PREFIX}-name`).focus();
}

// ---------- Live updates (Supabase Realtime, ADR-39) ----------
// One channel per business: quantities (count_items) and product details / blocking (products).
// Realtime applies RLS, so a user only receives rows of their own business.

function startLive() {
  const { business } = state.session;
  const filter = `business_id=eq.${business.id}`;
  supabase.channel(`business-${business.id}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "count_items", filter }, queueChange)
    .on("postgres_changes", { event: "*", schema: "public", table: "products", filter }, queueChange)
    .subscribe((status) => {
      if (status === "SUBSCRIBED") {
        if (live.down) {
          // Back after a disconnect: fill in whatever was missed
          setConnection(true);
          reload();
        }
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        setConnection(false);
      }
    });

  window.addEventListener("offline", () => setConnection(false));
  window.addEventListener("online", () => {
    setConnection(true);
    reload();
  });
  // A phone in the background drops the connection without telling: reload when it comes back
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      live.hiddenAt = Date.now();
    } else if (live.hiddenAt && Date.now() - live.hiddenAt > BACKGROUND_RELOAD) {
      live.hiddenAt = null;
      reload();
    }
  });
}

function setConnection(connected) {
  live.down = !connected;
  $("connection-status").hidden = connected;
}

function queueChange(change) {
  live.queue.push(change);
  if (!live.timer) live.timer = setTimeout(flushChanges, LIVE_DELAY);
}

async function flushChanges() {
  const batch = live.queue;
  live.queue = [];
  live.timer = null;
  if (batch.length === 0) return;

  // An import sends thousands of changes: one full reload is lighter than thousands of cards
  if (batch.length > LIVE_MAX_BATCH) {
    await reload();
    showListUpdated();
    return;
  }

  const { business } = state.session;
  let layout = false;
  for (const change of batch) {
    const row = change.new;
    if (!row || !row.business_id) continue;
    if (change.table === "count_items") {
      if (row.count_id !== business.current_count_id) {
        // Counting in another count: the owner probably started a new one
        if (await countIsNew()) return;
        continue;
      }
      await ensureName(row.last_counted_by);
      setItem(row);
      refreshCard(row.product_id);
    } else if (change.table === "products") {
      layout = applyProductChange(row) || layout;
    }
  }
  if (layout) {
    if (state.openEditor) live.needsLayout = true;
    else applySearch({ keepLimit: true });
  }
}

// True (and the page reloads with the new count) when the business's current count changed
async function countIsNew() {
  const { business } = state.session;
  const { data } = await supabase.from("businesses").select("current_count_id").eq("id", business.id).maybeSingle();
  if (!data?.current_count_id || data.current_count_id === business.current_count_id) return false;
  business.current_count_id = data.current_count_id;
  live.queue = [];
  countChanged();
  return true;
}

// A product was added, edited, blocked or unblocked. Returns true when the list
// itself (order, search or filter matches) may have changed.
function applyProductChange(row) {
  const product = Object.fromEntries(PRODUCT_COLUMNS.map((key) => [key, row[key] ?? null]));
  const previous = state.products.get(product.id);
  state.products.set(product.id, product);

  if (!previous) {
    // A product someone else added: into the sorted list (it appears if it matches)
    const index = state.sorted.findIndex((p) => p.name.localeCompare(product.name, "he") > 0);
    state.sorted.splice(index === -1 ? state.sorted.length : index, 0, product);
    return true;
  }

  const nowBlocked = product.is_blocked && !previous.is_blocked;
  if (nowBlocked && (state.openEditor === product.id || editingId === product.id)) {
    // Blocked under the user's fingers: close, and say why (PRD edge case)
    state.cards.get(product.id)?.blockEditor?.();
    if (editingId === product.id) $("edit-dialog").close();
    live.dirty.delete(product.id);
    rerenderCard(product.id);
    const note = text("p", "form-error product-card__notice", "המוצר נחסם על ידי בעל העסק.");
    note.setAttribute("role", "alert");
    state.cards.get(product.id)?.append(note);
  } else {
    refreshCard(product.id);
  }
  return ["name", "category", "subcategory", "size_description", "notes", "barcode"]
    .some((key) => previous[key] !== product[key])
    || JSON.stringify(previous.extra_fields ?? {}) !== JSON.stringify(product.extra_fields ?? {});
}

// Rebuild the card now, or after the quantity editor on it closes (keeps what was typed)
function refreshCard(productId) {
  if (state.openEditor === productId) live.dirty.add(productId);
  else rerenderCard(productId);
}

// The quantity editor or the edit dialog closed: apply what waited for it
function afterEditorClosed() {
  if (state.openEditor || $("edit-dialog").open) return;
  if (live.needsReload) {
    live.needsReload = false;
    live.dirty.clear();
    live.needsLayout = false;
    reload();
    return;
  }
  for (const id of live.dirty) rerenderCard(id);
  live.dirty.clear();
  if (live.needsLayout) {
    live.needsLayout = false;
    applySearch({ keepLimit: true });
  }
}

function showListUpdated() {
  const status = $("list-status");
  if (status.textContent && !status.textContent.includes("הרשימה עודכנה")) status.textContent += " · הרשימה עודכנה";
}
