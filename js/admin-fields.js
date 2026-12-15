// "Product fields" card on the business admin screen (owner only, Should 24, ADR-42):
// add, rename (inline, inside the row), hide and restore. Fields are never deleted, so values
// stored in products are never lost. Saving reads the latest list first, then writes it back.
import { supabase } from "./supabase.js";
import { toast } from "./logo.js";
import {
  allFields, newFieldId, validateFieldName, MAX_FIELDS, MAX_FIELD_NAME,
} from "./product-fields.js";

const $ = (id) => document.getElementById(id);
const NO_NETWORK = "השינוי לא נשמר. בדקו את החיבור ונסו שוב.";

function el(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
}

function smallButton(label, ariaLabel, onClick, primary = false) {
  const button = el("button", `btn ${primary ? "btn-primary" : "btn-secondary"} btn-small`, label);
  button.type = "button";
  if (ariaLabel) button.setAttribute("aria-label", ariaLabel);
  button.addEventListener("click", onClick);
  return button;
}

export function initProductFields({ business }) {
  const listBox = $("fields-list");
  const hiddenBox = $("fields-hidden");
  const errorBox = $("fields-error");
  const addButton = $("add-field");
  let editor = null; // { id | null, row } of the open inline form
  let busy = false;

  const fields = () => allFields(business);
  const activeCount = (list) => list.filter((f) => f.active !== false).length;

  function render() {
    editor = null;
    const list = fields();
    const active = list.filter((f) => f.active !== false);
    const hidden = list.filter((f) => f.active === false);
    $("fields-empty").hidden = list.length > 0;
    listBox.replaceChildren(...active.map(activeRow));
    hiddenBox.hidden = hidden.length === 0;
    $("fields-hidden-summary").textContent = `שדות מוסתרים (${hidden.length})`;
    $("fields-hidden-list").replaceChildren(...hidden.map(hiddenRow));
    const full = active.length >= MAX_FIELDS;
    addButton.disabled = full;
    $("fields-max").hidden = !full;
  }

  function activeRow(field) {
    const li = el("li", "category-row");
    li.dataset.fieldId = field.id;
    const info = el("div", "category-row__info");
    info.append(el("span", "category-row__name", field.name));
    const actions = el("div", "category-row__actions");
    actions.append(
      smallButton("עריכה", `עריכת השדה ${field.name}`, () => openEditor(field, li)),
      smallButton("הסתרה", `הסתרת השדה ${field.name}`, () => setActive(field, false)),
    );
    li.append(info, actions);
    return li;
  }

  function hiddenRow(field) {
    const li = el("li", "category-row category-row--hidden");
    const info = el("div", "category-row__info");
    info.append(el("span", "category-row__name", field.name));
    const actions = el("div", "category-row__actions");
    actions.append(smallButton("החזרה", `החזרת השדה ${field.name}`, () => setActive(field, true)));
    li.append(info, actions);
    return li;
  }

  // Reads the latest list from the database, applies `change` to a copy, and saves it.
  // `change` returns an error message (nothing saved) or nothing.
  async function save(change, success) {
    if (busy) return null;
    busy = true;
    errorBox.textContent = "";
    try {
      const { data: fresh, error: readError } = await supabase.from("businesses")
        .select("product_fields").eq("id", business.id).maybeSingle();
      if (readError || !fresh) throw readError ?? new Error("not read");
      const list = (Array.isArray(fresh.product_fields) ? fresh.product_fields : []).map((f) => ({ ...f }));
      const problem = change(list);
      if (problem) return problem;
      const { data, error } = await supabase.from("businesses")
        .update({ product_fields: list }).eq("id", business.id).select("product_fields");
      if (error || !data?.length) throw error ?? new Error("not saved");
      business.product_fields = data[0].product_fields;
      render();
      toast(success);
      return null;
    } catch {
      errorBox.textContent = NO_NETWORK;
      return NO_NETWORK;
    } finally {
      busy = false;
    }
  }

  async function setActive(field, active) {
    const problem = await save((list) => {
      const target = list.find((f) => f.id === field.id);
      if (!target) return "השדה לא נמצא. רעננו את הדף.";
      if (active && activeCount(list) >= MAX_FIELDS) return `אפשר עד ${MAX_FIELDS} שדות. הסתירו שדה אחר קודם.`;
      target.active = active;
      return null;
    }, active ? "השדה הוחזר." : "השדה הוסתר. הערכים במוצרים נשמרו.");
    if (problem && problem !== NO_NETWORK) errorBox.textContent = problem;
  }

  // ---------- Inline add / rename ----------

  function closeEditor() {
    if (!editor) return;
    const { field, row, original } = editor;
    editor = null;
    if (field) row.replaceChildren(...original);
    else row.remove();
    $("fields-empty").hidden = fields().length > 0;
    addButton.focus();
  }

  function openEditor(field, row) {
    closeEditor();
    const isNew = !field;
    if (isNew) {
      row = el("li", "category-row field-editor-row");
      listBox.append(row);
      $("fields-empty").hidden = true;
    }
    const original = [...row.childNodes];

    const form = el("form", "form field-editor");
    form.noValidate = true;
    const inputId = "field-name-input";
    const label = el("label", "", "שם השדה");
    label.htmlFor = inputId;
    const input = el("input");
    Object.assign(input, { id: inputId, type: "text", maxLength: MAX_FIELD_NAME, autocomplete: "off", required: true });
    input.value = field?.name ?? "";
    input.setAttribute("aria-describedby", "field-name-error");
    const error = el("p", "field-error");
    error.id = "field-name-error";
    error.setAttribute("role", "alert");
    const wrap = el("div", "field");
    wrap.append(label, input, error);

    const buttons = el("div", "field-editor__buttons");
    const saveButton = el("button", "btn btn-primary btn-small", "שמור");
    saveButton.type = "submit";
    buttons.append(saveButton, smallButton("ביטול", null, closeEditor));
    form.append(wrap, buttons);
    row.replaceChildren(form);
    editor = { field, row, original };

    const setError = (text) => {
      error.textContent = text || "";
      input.classList.toggle("is-invalid", Boolean(text));
      input.setAttribute("aria-invalid", text ? "true" : "false");
    };
    input.addEventListener("input", () => setError(""));
    form.addEventListener("keydown", (event) => {
      if (event.key === "Escape") closeEditor();
    });

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const name = input.value.trim().replace(/\s+/g, " ");
      const local = validateFieldName(name, fields(), field?.id ?? null);
      if (local) {
        setError(local);
        input.focus();
        return;
      }
      saveButton.disabled = true;
      saveButton.textContent = "שומר...";
      const problem = await save((list) => {
        // Checked again on the latest list (another tab may have changed it)
        const again = validateFieldName(name, list, field?.id ?? null);
        if (again) return again;
        if (isNew) {
          if (activeCount(list) >= MAX_FIELDS) return `אפשר עד ${MAX_FIELDS} שדות`;
          list.push({ id: newFieldId(), name, active: true });
        } else {
          const target = list.find((f) => f.id === field.id);
          if (!target) return "השדה לא נמצא. רעננו את הדף.";
          target.name = name;
        }
        return null;
      }, "השדה נשמר");
      if (problem && row.isConnected) {
        saveButton.disabled = false;
        saveButton.textContent = "שמור";
        if (problem !== NO_NETWORK) setError(problem);
        input.focus();
      }
    });
    input.focus();
  }

  addButton.addEventListener("click", () => openEditor(null));
  render();
}
