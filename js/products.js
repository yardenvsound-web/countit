// Product list: load, search, quantity entry + save (with history), and the edit dialog.
import { supabase } from "./supabase.js";
import {
  renderProductFields, loadUnits, fillUnits, fillCategories, readProductFields,
  fillProductFields, validateProduct, setFieldError, clearErrorsOnInput, parseQuantity, normalizeName, formatQuantity,
} from "./product-form.js";

const ICON_LOCK =
  '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';

const MAX_SAVE_ATTEMPTS = 3;
const MSG_OFFLINE = "העדכון לא נשמר. בדקו את החיבור ונסו שוב.";
const MSG_BLOCKED = "המוצר חסום לעדכון.";

const state = {
  session: null,
  products: new Map(), // id -> product
  items: new Map(), // product id -> count_items row of the current count
  names: new Map(), // profile id -> display name
  cards: new Map(), // product id -> <li>
  openEditor: null, // product id whose quantity editor is open
};

const $ = (id) => document.getElementById(id);

export async function initProductsPage(session) {
  state.session = session;
  $("search").addEventListener("input", applySearch);

  const query = new URLSearchParams(location.search).get("q");
  if (query) $("search").value = query;

  setupEditDialog();
  await loadData();
}

// ---------- Loading ----------

async function loadData() {
  const { business } = state.session;
  if (!business.current_count_id) {
    showPageError("אין ספירה פעילה בעסק. פנו לבעל העסק.");
    return;
  }

  const [products, items, profiles] = await Promise.all([
    supabase.from("products")
      .select("id, name, unit, category, subcategory, size_description, notes, barcode, is_blocked"),
    supabase.from("count_items")
      .select("product_id, quantity, version, last_counted_by, updated_at")
      .eq("count_id", business.current_count_id),
    supabase.from("profiles").select("id, display_name"),
  ]);

  if (products.error || items.error || profiles.error) {
    showPageError("אין חיבור לאינטרנט. נסו לרענן את הדף.");
    $("list-status").textContent = "";
    return;
  }

  state.products = new Map(products.data.map((p) => [p.id, p]));
  state.items = new Map(items.data.map((i) => [i.product_id, i]));
  state.names = new Map(profiles.data.map((p) => [p.id, p.display_name]));
  renderList();
}

function showPageError(text) {
  $("page-error").textContent = text;
}

// ---------- Rendering ----------

function sortedProducts() {
  return [...state.products.values()].sort((a, b) => a.name.localeCompare(b.name, "he"));
}

function renderList() {
  const list = $("product-list");
  state.cards.clear();
  state.openEditor = null;
  list.replaceChildren(...sortedProducts().map((product) => {
    const card = buildCard(product);
    state.cards.set(product.id, card);
    return card;
  }));
  applySearch();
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
  info.append(text("p", "text-small", `יחידה: ${product.unit}`));

  const extra = [product.subcategory, product.size_description].filter(Boolean).join(" · ");
  if (extra) info.append(text("p", "text-small product-card__extra", extra));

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
    <div class="button-row">
      <button type="submit" class="btn btn-primary">שמור</button>
      <button type="button" class="btn btn-secondary" data-cancel>ביטול</button>
    </div>`;

  const input = form.querySelector("input");
  const error = form.querySelector(".field-error");
  const saveButton = form.querySelector('button[type="submit"]');

  function setError(message) {
    error.textContent = message;
    input.classList.toggle("is-invalid", Boolean(message));
    input.setAttribute("aria-invalid", message ? "true" : "false");
  }

  function open(startValue) {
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
    form.hidden = true;
    setError("");
    if (state.openEditor === product.id) state.openEditor = null;
  }
  card.closeEditor = close;

  // "+" / "-": open with 1 / -1, or change the number in the open field by one
  function step(delta) {
    if (form.hidden) {
      open(String(delta));
      return;
    }
    const current = parseQuantity(input.value) ?? 0;
    input.value = String(Math.round((current + delta) * 1000) / 1000);
    setError("");
    input.focus();
  }

  form.querySelector("[data-cancel]").addEventListener("click", close);
  input.addEventListener("keydown", (event) => {
    if (event.key === "Escape") close();
  });
  input.addEventListener("input", () => setError(""));

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const added = parseQuantity(input.value);
    if (added === null) {
      setError("יש להזין כמות (אפשר 0 או מספר שלילי)");
      input.focus();
      return;
    }
    setError("");
    saveButton.disabled = true;
    saveButton.textContent = "שומר...";
    try {
      const row = await saveCount(product.id, added);
      state.items.set(product.id, row);
      state.openEditor = null;
      rerenderCard(product.id);
      state.cards.get(product.id)?.querySelector(".qty-value")?.focus();
    } catch (err) {
      saveButton.disabled = false;
      saveButton.textContent = "שמור";
      if (err.blocked) {
        setError(MSG_BLOCKED);
        setTimeout(loadData, 1500);
      } else {
        setError(MSG_OFFLINE);
      }
    }
  });

  return { form, open, step };
}

function closeEditorOf(productId) {
  state.cards.get(productId)?.closeEditor?.();
}

// ---------- Saving a count (spec/ARCHITECTURE.md "how a quantity update works") ----------
// Not counted yet: insert the row. Already counted: add to it with a conditional update on
// `version`, retrying when someone else updated first. The "already counted" alert with
// confirm/cancel is added in Milestone 4, right before the conditional update (ADR-8).

function round(value) {
  return Math.round(value * 1000) / 1000;
}

function isBlockedError(error) {
  return error?.code === "42501"; // row level security rejected the write
}

async function saveCount(productId, added) {
  const { business, profile } = state.session;
  const countId = business.current_count_id;
  let saved = null;
  let before = 0;

  for (let attempt = 0; attempt < MAX_SAVE_ATTEMPTS && !saved; attempt++) {
    const { data: current, error: readError } = await supabase.from("count_items")
      .select("quantity, version")
      .eq("count_id", countId).eq("product_id", productId)
      .maybeSingle();
    if (readError) throw readError;

    if (!current) {
      const { data, error } = await supabase.from("count_items")
        .insert({
          count_id: countId, product_id: productId, business_id: business.id,
          quantity: round(added), version: 1, last_counted_by: profile.id,
        })
        .select("product_id, quantity, version, last_counted_by, updated_at")
        .single();
      if (error?.code === "23505") continue; // someone counted it meanwhile: read again
      if (isBlockedError(error)) throw { blocked: true };
      if (error) throw error;
      saved = data;
      before = 0;
    } else {
      const quantityBefore = Number(current.quantity);
      const { data, error } = await supabase.from("count_items")
        .update({
          quantity: round(quantityBefore + added),
          version: current.version + 1,
          last_counted_by: profile.id,
        })
        .eq("count_id", countId).eq("product_id", productId).eq("version", current.version)
        .select("product_id, quantity, version, last_counted_by, updated_at");
      if (isBlockedError(error)) throw { blocked: true };
      if (error) throw error;
      if (data.length === 1) {
        saved = data[0];
        before = quantityBefore;
      }
      // No row updated: a newer version exists (or the product was blocked). Try again.
    }
  }

  if (!saved) {
    const { data: product } = await supabase.from("products")
      .select("is_blocked").eq("id", productId).maybeSingle();
    if (product?.is_blocked) throw { blocked: true };
    throw new Error("conflict");
  }

  const { error: historyError } = await supabase.from("count_entries").insert({
    business_id: business.id, count_id: countId, product_id: productId,
    user_id: profile.id, quantity_added: round(added),
    quantity_before: before, quantity_after: Number(saved.quantity),
  });
  if (historyError) console.error("History entry was not saved", historyError);

  return saved;
}

// ---------- Search ----------

function matches(product, query) {
  return [product.name, product.subcategory, product.size_description, product.notes]
    .some((field) => normalizeName(field).includes(query));
}

function applySearch() {
  const raw = $("search").value;
  const query = normalizeName(raw);
  let visible = 0;
  for (const [id, card] of state.cards) {
    const show = !query || matches(state.products.get(id), query);
    card.hidden = !show;
    if (show) visible++;
  }

  const total = state.cards.size;
  const status = $("list-status");
  if (total === 0) status.textContent = "אין עדיין מוצרים בעסק.";
  else if (query) status.textContent = visible ? `נמצאו ${visible} מוצרים` : "";
  else status.textContent = `${total} מוצרים`;

  const empty = $("empty-state");
  empty.hidden = !(query && visible === 0);
  // When nothing matches, every "add product" link carries what was typed as the new name
  const addHref = query && visible === 0
    ? `new-product.html?name=${encodeURIComponent(raw.trim())}`
    : "new-product.html";
  for (const id of ["empty-add", "add-product", "nav-add"]) $(id).href = addHref;
}

// ---------- Edit dialog ----------

const EDIT_PREFIX = "edit";
let editingId = null;
let returnFocusTo = null;

function setupEditDialog() {
  const dialog = $("edit-dialog");
  const form = $("edit-form");
  renderProductFields($("edit-fields"), EDIT_PREFIX);
  clearErrorsOnInput(form, EDIT_PREFIX);

  $("edit-cancel").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close(); // click on the backdrop
  });
  dialog.addEventListener("close", () => {
    editingId = null;
    returnFocusTo?.isConnected && returnFocusTo.focus();
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const fields = readProductFields(form, EDIT_PREFIX);
    if (!validateProduct(form, EDIT_PREFIX, fields)) return;

    const saveButton = $("edit-save");
    const errorBox = $("edit-error");
    errorBox.textContent = "";
    saveButton.disabled = true;
    saveButton.textContent = "שומר...";

    // Only product details change; quantities and history are untouched
    const { data, error } = await supabase.from("products")
      .update(fields)
      .eq("id", editingId)
      .select("id, name, unit, category, subcategory, size_description, notes, barcode, is_blocked");

    saveButton.disabled = false;
    saveButton.textContent = "שמור";
    if (error && !isBlockedError(error)) {
      errorBox.textContent = MSG_OFFLINE.replace("העדכון", "השינוי");
      return;
    }
    if (error || data.length === 0) {
      errorBox.textContent = "המוצר חסום לעריכה.";
      return;
    }

    const id = editingId;
    state.products.set(id, data[0]);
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
  let units;
  try {
    units = await loadUnits();
  } catch {
    showPageError("אין חיבור לאינטרנט. נסו לרענן את הדף.");
    return;
  }

  editingId = productId;
  returnFocusTo = opener;
  fillProductFields(form, EDIT_PREFIX, product);
  fillUnits(form.querySelector(`#${EDIT_PREFIX}-unit`), units, product.unit);
  fillCategories(form.querySelector(`#${EDIT_PREFIX}-category`), [...state.products.values()]);
  for (const name of ["name", "unit"]) setFieldError(form, EDIT_PREFIX, name, "");
  $("edit-error").textContent = "";
  $("edit-dialog").showModal();
  form.querySelector(`#${EDIT_PREFIX}-name`).focus();
}
