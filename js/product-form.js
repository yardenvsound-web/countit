// Shared helpers for the new-product form and the edit-product dialog:
// field markup, units list, category suggestions, the shared dropdown, reading values and validation.
import { groupCategories } from "./categories.js";

export const ICON_WARNING =
  '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/></svg>';

// Price fields: [id suffix / column, label]. The owner gets both; an employee only the sale price,
// and only when the owner allows it (priceMode, ADR-46).
// Text with a decimal keypad (not type="number"): "12,90" is accepted and letters show an error
// instead of being silently dropped.
const PRICE_FIELDS = [
  ["purchase_price", "מחיר קנייה ₪ (רשות)"],
  ["sale_price", "מחיר מכירה ליחידה ₪ (רשות)"],
];
const MAX_PRICE = 1000000;
const MAX_FIELD_VALUE = 200; // same limit as js/product-fields.js

// Which price fields this user gets: "all" (owner), "sale" (employee, when the owner allows) or "none"
export function priceMode({ profile, business }) {
  if (profile.role === "owner") return "all";
  return business.show_prices_to_employees ? "sale" : "none";
}

// Unit of measure (ADR-47): a business may hide it. Then new products get DEFAULT_UNIT,
// edits keep the stored unit, and the unit word is not shown anywhere.
export const DEFAULT_UNIT = "יחידות";

export function showUnit(business) {
  return !business?.hide_unit;
}

// The unit to show next to a quantity, or "" when the business hides units
export function unitText(unit, business) {
  return showUnit(business) && unit ? unit : "";
}

// Optional text fields: [id suffix, label, maxlength]
const OPTIONAL_FIELDS = [
  ["category", "קטגוריה (רשות)", 120],
  ["subcategory", "אזור / תת-קטגוריה (רשות)", 120],
  ["size_description", "גודל / תיאור (רשות)", 120],
  ["barcode", "ברקוד (רשות)", 50],
];

// Builds the product fields inside `container`. Ids are prefixed so two forms can share a page.
// withQuantity: the new-product form also asks for the starting quantity.
// prices: "all" | "sale" | "none" (see priceMode). Prices live in product_prices (ADR-46).
// extraFields: the business's active product fields (Should 24), shown after the barcode.
// withUnit: false when the business hides the unit of measure (ADR-47).
export function renderProductFields(container, prefix, { withQuantity = false, withUnit = true, prices: mode = "none", extraFields = [] } = {}) {
  const id = (name) => `${prefix}-${name}`;
  const errorId = (name) => `${prefix}-${name}-error`;

  const quantityField = withQuantity
    ? `<div class="field">
        <label for="${id("quantity")}">כמות התחלתית / נספרת <span class="required" aria-hidden="true">*</span></label>
        <div class="stepper">
          <button type="button" class="qty-button" data-step="1" aria-label="הוספה של 1">+</button>
          <input id="${id("quantity")}" name="quantity" type="number" step="any" dir="ltr"
            placeholder="הזן כמות" required aria-describedby="${errorId("quantity")} ${id("quantity")}-hint">
          <button type="button" class="qty-button" data-step="-1" aria-label="הפחתה של 1">−</button>
        </div>
        <p class="caption field-hint" id="${id("quantity")}-hint">אפשר 0, ואפשר מספר שלילי לסימון חוסר.</p>
        <p class="field-error" id="${errorId("quantity")}" role="alert"></p>
      </div>`
    : "";

  const unitField = withUnit
    ? `<div class="field">
      <label for="${id("unit")}">יחידת מידה <span class="required" aria-hidden="true">*</span></label>
      <input id="${id("unit")}" name="unit" type="text" class="dropdown-input" readonly
        placeholder="בחרו יחידה" required aria-describedby="${errorId("unit")}">
      <p class="field-error" id="${errorId("unit")}" role="alert"></p>
    </div>`
    : "";

  const optional = OPTIONAL_FIELDS.map(([name, label, max]) => `
      <div class="field">
        <label for="${id(name)}">${label}</label>
        <input id="${id(name)}" name="${name}" type="text" maxlength="${max}"
          ${name === "category" ? 'class="dropdown-input" autocomplete="off"' : ""}
          ${name === "barcode" ? 'dir="ltr" inputmode="numeric"' : ""}>
      </div>`).join("");

  const prices = PRICE_FIELDS
    .filter(([name]) => mode === "all" || (mode === "sale" && name === "sale_price"))
    .map(([name, label]) => `
      <div class="field">
        <label for="${id(name)}">${label}</label>
        <input id="${id(name)}" name="${name}" type="text" maxlength="12"
          dir="ltr" inputmode="decimal" autocomplete="off" placeholder="0.00" aria-describedby="${errorId(name)}">
        <p class="field-error" id="${errorId(name)}" role="alert"></p>
      </div>`).join("");

  container.innerHTML = `
    <div class="field">
      <label for="${id("name")}">שם המוצר <span class="required" aria-hidden="true">*</span></label>
      <input id="${id("name")}" name="name" type="text" maxlength="120" placeholder="הזן שם מוצר"
        required aria-describedby="${errorId("name")}">
      <p class="field-error" id="${errorId("name")}" role="alert"></p>
    </div>
    ${quantityField}
    ${unitField}
    ${optional}
    <div class="extra-fields" data-extra-fields></div>
    <div class="field">
      <label for="${id("notes")}">הערות (רשות)</label>
      <textarea id="${id("notes")}" name="notes" rows="3" maxlength="500"></textarea>
    </div>
    ${prices}`;

  // Owner-defined fields: built as DOM nodes, because their names are typed by the owner
  const extraBox = container.querySelector("[data-extra-fields]");
  for (const field of extraFields) {
    const wrap = document.createElement("div");
    wrap.className = "field";
    const label = document.createElement("label");
    label.htmlFor = id(`x-${field.id}`);
    label.textContent = `${field.name} (רשות)`;
    const input = document.createElement("input");
    Object.assign(input, { id: id(`x-${field.id}`), type: "text", maxLength: MAX_FIELD_VALUE, autocomplete: "off" });
    input.dataset.fieldId = field.id;
    wrap.append(label, input);
    extraBox.append(wrap);
  }

  // Unit: pick from the list only. Category: type freely, or pick an existing one.
  const unitInput = container.querySelector(`#${id("unit")}`);
  if (unitInput) setupDropdown(unitInput, { editable: false });
  setupDropdown(container.querySelector(`#${id("category")}`), { editable: true });
}

// ---------- Shared dropdown ----------
// One custom list for both fields, so they open with the same size, position and text
// (the browser's own select and suggestion popups look different from each other).
// Options are strings; { header: "..." } adds a group title that cannot be chosen and is shown
// only when at least one option under it matches what was typed.
export function setupDropdown(input, { editable }) {
  const wrap = document.createElement("div");
  wrap.className = "dropdown-wrap";
  input.replaceWith(wrap);
  wrap.append(input);

  const list = document.createElement("ul");
  list.className = "dropdown";
  list.id = `${input.id}-listbox`;
  list.setAttribute("role", "listbox");
  const labelText = input.closest(".field")?.querySelector("label")?.textContent.replace("*", "").trim();
  if (labelText) list.setAttribute("aria-label", labelText);
  list.hidden = true;
  wrap.append(list);

  input.setAttribute("role", "combobox");
  input.setAttribute("aria-controls", list.id);
  input.setAttribute("aria-expanded", "false");
  input.setAttribute("aria-autocomplete", editable ? "list" : "none");

  let options = [];
  let active = -1;
  let choosing = false;

  const items = () => [...list.querySelectorAll('li[role="option"]')];

  function render() {
    const query = editable ? normalizeName(input.value) : "";
    const matching = (option) => !query || normalizeName(option).includes(query);
    const nodes = [];
    let header = null;
    let index = 0;
    for (const option of options) {
      if (typeof option === "object") {
        header = option.header;
        continue;
      }
      if (!matching(option)) continue;
      if (header !== null) {
        const title = document.createElement("li");
        title.className = "dropdown-group";
        title.setAttribute("role", "presentation");
        title.textContent = header;
        title.addEventListener("mousedown", (event) => event.preventDefault());
        nodes.push(title);
        header = null;
      }
      const li = document.createElement("li");
      li.id = `${list.id}-${index++}`;
      li.setAttribute("role", "option");
      li.textContent = option;
      const selected = option === input.value;
      li.setAttribute("aria-selected", String(selected));
      li.addEventListener("mousedown", (event) => event.preventDefault()); // keep focus in the field
      li.addEventListener("click", () => choose(option));
      nodes.push(li);
    }
    list.replaceChildren(...nodes);
    return index > 0;
  }

  function highlight() {
    items().forEach((li, index) => li.classList.toggle("is-active", index === active));
    const current = items()[active];
    if (current) {
      input.setAttribute("aria-activedescendant", current.id);
      current.scrollIntoView({ block: "nearest" });
    } else {
      input.removeAttribute("aria-activedescendant");
    }
  }

  function open() {
    if (!render()) {
      close();
      return;
    }
    list.hidden = false;
    wrap.classList.add("is-open");
    input.setAttribute("aria-expanded", "true");
    active = items().findIndex((li) => li.getAttribute("aria-selected") === "true");
    highlight();
  }

  function close() {
    list.hidden = true;
    wrap.classList.remove("is-open");
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
    active = -1;
  }

  function choose(option) {
    input.value = option;
    choosing = true;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
    choosing = false;
    close();
  }

  input.addEventListener("click", () => {
    if (list.hidden) open();
    else if (!editable) close();
  });
  input.addEventListener("input", () => {
    if (editable && !choosing) open();
  });
  input.addEventListener("blur", close);
  input.addEventListener("keydown", (event) => {
    const count = items().length;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (list.hidden) {
        open();
        return;
      }
      const delta = event.key === "ArrowDown" ? 1 : -1;
      active = Math.min(Math.max(active + delta, 0), count - 1);
      highlight();
    } else if (event.key === "Enter") {
      if (!list.hidden && active >= 0) {
        event.preventDefault();
        choose(items()[active].textContent);
      } else if (!editable) {
        event.preventDefault();
        open();
      }
    } else if (event.key === " " && !editable) {
      event.preventDefault();
      if (list.hidden) open();
    } else if (event.key === "Escape" && !list.hidden) {
      event.preventDefault(); // close the list only, not the edit dialog
      event.stopPropagation();
      close();
    } else if (event.key === "Tab") {
      close();
    }
  });

  input.dropdown = {
    setOptions(values) {
      options = values;
      if (!list.hidden) render();
    },
  };
}

// "+" / "-" next to the starting quantity change it by one (negative allowed)
export function setupStepper(form, prefix) {
  const input = form.querySelector(`#${prefix}-quantity`);
  if (!input) return;
  form.querySelectorAll(".stepper [data-step]").forEach((button) => {
    button.addEventListener("click", () => {
      const current = parseQuantity(input.value) ?? 0;
      input.value = String(Math.round((current + Number(button.dataset.step)) * 1000) / 1000);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  });
}

let unitsPromise;
export function loadUnits() {
  unitsPromise ??= fetch("data/units.json").then((response) => {
    if (!response.ok) throw new Error("units");
    return response.json();
  });
  return unitsPromise;
}

// Fills the unit list. A unit that is not in the fixed list (e.g. from an import) is kept.
export function fillUnits(input, units, current = "") {
  const list = current && !units.includes(current) ? [...units, current] : units;
  input.dropdown.setOptions(list);
  input.value = current;
}

// Category suggestions.
// With a category list (categories table): active categories by group, then categories typed
// in products that are not in the list at all (hidden ones are not offered).
// Without a list: the categories the business already uses, as before.
export function fillCategories(input, products, categories = []) {
  const used = [...new Set(products.map((p) => p.category).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, "he"));
  if (categories.length === 0) {
    input.dropdown.setOptions(used);
    return;
  }
  const known = new Set(categories.map((c) => c.name));
  const options = [];
  // Categories without a group first (no title), then each group under its title
  const groups = groupCategories(categories.filter((c) => c.is_active));
  for (const group of [...groups.filter((g) => !g.name), ...groups.filter((g) => g.name)]) {
    if (group.name) options.push({ header: group.name });
    options.push(...group.categories.map((c) => c.name));
  }
  const extra = used.filter((name) => !known.has(name));
  if (extra.length) options.push({ header: "קטגוריות נוספות" }, ...extra);
  input.dropdown.setOptions(options);
}

function clean(value) {
  const trimmed = (value ?? "").trim();
  return trimmed === "" ? null : trimmed;
}

// Parses a quantity typed by the user. 0 and negative (shortage) are allowed; empty is not.
export function parseQuantity(raw) {
  const text = String(raw ?? "").trim().replace(",", ".");
  if (text === "") return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

export function readProductFields(form, prefix) {
  const value = (name) => form.querySelector(`#${prefix}-${name}`)?.value;
  return {
    name: clean(value("name")),
    // undefined when the form has no unit field (hidden units): the caller decides
    unit: form.querySelector(`#${prefix}-unit`) ? clean(value("unit")) : undefined,
    category: clean(value("category")),
    subcategory: clean(value("subcategory")),
    size_description: clean(value("size_description")),
    barcode: clean(value("barcode")),
    notes: clean(value("notes")),
  };
}

// Owner-defined field values, merged into what the product already has, so values of hidden
// fields are kept. Empty inputs remove the value.
export function readExtraFields(form, current = {}) {
  const result = { ...(current && typeof current === "object" ? current : {}) };
  for (const input of form.querySelectorAll("[data-field-id]")) {
    const text = input.value.trim().slice(0, MAX_FIELD_VALUE);
    if (text) result[input.dataset.fieldId] = text;
    else delete result[input.dataset.fieldId];
  }
  return result;
}

// Price text -> number. Empty -> null; not a number or out of range -> NaN.
export function parsePrice(raw) {
  const text = String(raw ?? "").trim().replace(",", ".");
  if (text === "") return null;
  const value = Number(text);
  return Number.isFinite(value) && value >= 0 && value <= MAX_PRICE
    ? Math.round(value * 100) / 100
    : NaN;
}

// Reads the price fields that are in the form; null when it has none.
// An employee's form has only sale_price, so purchase_price is never sent by an employee.
export function readPrices(form, prefix) {
  const prices = {};
  for (const [name] of PRICE_FIELDS) {
    const input = form.querySelector(`#${prefix}-${name}`);
    if (input) prices[name] = parsePrice(input.value);
  }
  return Object.keys(prices).length ? prices : null;
}

// True when at least one price field has a value
export function hasPriceValue(prices) {
  return Boolean(prices) && Object.values(prices).some((value) => value !== null);
}

export function fillPrices(form, prefix, row) {
  for (const [name] of PRICE_FIELDS) {
    const input = form.querySelector(`#${prefix}-${name}`);
    if (input) input.value = row?.[name] ?? "";
  }
}

export function formatPrice(value) {
  return new Intl.NumberFormat("he-IL", { minimumFractionDigits: 0, maximumFractionDigits: 2 })
    .format(value);
}

export function fillProductFields(form, prefix, product) {
  for (const name of ["name", "category", "subcategory", "size_description", "barcode", "notes"]) {
    const input = form.querySelector(`#${prefix}-${name}`);
    if (input) input.value = product[name] ?? "";
  }
  const values = product.extra_fields ?? {};
  for (const input of form.querySelectorAll("[data-field-id]")) {
    input.value = values[input.dataset.fieldId] ?? "";
  }
}

// Removes a field's error message once the user starts correcting it
export function clearErrorsOnInput(form, prefix) {
  for (const name of ["name", "quantity", "unit", "purchase_price", "sale_price"]) {
    const input = form.querySelector(`#${prefix}-${name}`);
    if (!input) continue;
    const clear = () => setFieldError(form, prefix, name, "");
    input.addEventListener("input", clear);
    input.addEventListener("change", clear);
  }
}

export function setFieldError(form, prefix, name, text) {
  const input = form.querySelector(`#${prefix}-${name}`);
  const error = form.querySelector(`#${prefix}-${name}-error`);
  if (!input || !error) return;
  error.textContent = text || "";
  input.classList.toggle("is-invalid", Boolean(text));
  input.setAttribute("aria-invalid", text ? "true" : "false");
}

// Validates the required fields. Marks invalid fields, focuses the first one, returns true when valid.
export function validateProduct(form, prefix, fields, { quantityRaw } = {}) {
  const errors = [];
  if (!fields.name) errors.push(["name", "יש להזין שם מוצר"]);
  if (quantityRaw !== undefined && parseQuantity(quantityRaw) === null) {
    errors.push(["quantity", "יש להזין כמות (אפשר 0 או מספר שלילי)"]);
  }
  if (form.querySelector(`#${prefix}-unit`) && !fields.unit) errors.push(["unit", "יש לבחור יחידת מידה"]);
  const prices = readPrices(form, prefix);
  for (const [name] of PRICE_FIELDS) {
    if (prices && name in prices && Number.isNaN(prices[name])) errors.push([name, "יש להזין מחיר תקין (0 ומעלה)"]);
  }

  for (const name of ["name", "quantity", "unit", "purchase_price", "sale_price"]) {
    setFieldError(form, prefix, name, "");
  }
  for (const [name, text] of errors) setFieldError(form, prefix, name, text);
  if (errors.length) form.querySelector(`#${prefix}-${errors[0][0]}`)?.focus();
  return errors.length === 0;
}

// Same name check used for the "already exists" warning: trimmed, case-insensitive, single spaces
export function normalizeName(name) {
  return (name ?? "").trim().replace(/\s+/g, " ").toLocaleLowerCase("he");
}

// Formats a quantity for display (no trailing zeros, Hebrew-friendly)
export function formatQuantity(value) {
  return new Intl.NumberFormat("he-IL", { maximumFractionDigits: 3 }).format(value);
}
