// "Categories" card on the business admin screen (owner only, Milestone 7, ADR-30):
// the ready-made list on the first visit, the grouped list, add / rename / change group,
// move up and down inside a group, hide and restore. Categories are never deleted.
import { supabase, fetchAll } from "./supabase.js";
import { loadCategories, groupCategories, seedDefaultCategories } from "./categories.js";
import { setupDropdown } from "./product-form.js";
import { toast } from "./logo.js";

const $ = (id) => document.getElementById(id);
const NO_NETWORK = "לא הצלחנו לשמור. בדקו את החיבור ונסו שוב.";
const ICON_UP =
  '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg>';
const ICON_DOWN =
  '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';

function el(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
}

function smallButton(label, ariaLabel, onClick, html) {
  const button = el("button", "btn btn-secondary btn-small");
  button.type = "button";
  if (html) button.innerHTML = html;
  else button.textContent = label;
  if (ariaLabel) button.setAttribute("aria-label", ariaLabel);
  button.addEventListener("click", onClick);
  return button;
}

export function initCategories({ business }) {
  const listBox = $("categories-list");
  const errorBox = $("categories-error");
  const loading = $("categories-loading");
  const empty = $("categories-empty");
  const hiddenBox = $("categories-hidden");
  const dialog = $("category-dialog");
  const form = $("category-form");
  const nameInput = $("cat-name");
  const groupInput = $("cat-group");
  const saveButton = $("category-save");

  let categories = [];
  let productCounts = new Map(); // category name -> number of products with it
  let editing = null; // category being edited; null = adding
  let busy = false;

  setupDropdown(groupInput, { editable: true });

  async function load({ seed = false } = {}) {
    errorBox.textContent = "";
    try {
      if (seed) await seedDefaultCategories(business);
      const [rows, products] = await Promise.all([
        loadCategories(),
        fetchAll(() => supabase.from("products").select("category")),
      ]);
      categories = rows;
      productCounts = new Map();
      for (const { category } of products) {
        if (category) productCounts.set(category, (productCounts.get(category) ?? 0) + 1);
      }
      render();
    } catch {
      errorBox.textContent = "לא הצלחנו לטעון את הקטגוריות. בדקו את החיבור ורעננו את הדף.";
    } finally {
      loading.hidden = true;
    }
  }

  function render() {
    const active = categories.filter((c) => c.is_active);
    const hidden = categories.filter((c) => !c.is_active);
    empty.hidden = categories.length > 0;

    const groups = groupCategories(active);
    listBox.replaceChildren(...groups.map((group) => {
      const block = el("div", "category-group");
      // "No group" title only when there are real groups too
      if (group.name || groups.length > 1) {
        block.append(el("h3", "category-group__title", group.name ?? "בלי קבוצה"));
      }
      const ul = el("ul", "category-rows");
      ul.append(...group.categories.map((category, index) => activeRow(category, index, group.categories)));
      block.append(ul);
      return block;
    }));

    hiddenBox.hidden = hidden.length === 0;
    $("categories-hidden-summary").textContent = `קטגוריות מוסתרות (${hidden.length})`;
    $("categories-hidden-list").replaceChildren(...hidden.map(hiddenRow));
  }

  function productsLine(category) {
    const count = productCounts.get(category.name) ?? 0;
    return el("span", "caption category-row__count", count === 1 ? "מוצר אחד" : `${count} מוצרים`);
  }

  function activeRow(category, index, siblings) {
    const li = el("li", "category-row");
    const info = el("div", "category-row__info");
    info.append(el("span", "category-row__name", category.name), productsLine(category));
    const actions = el("div", "category-row__actions");
    const up = smallButton("", `הזזת ${category.name} למעלה`, () => move(siblings, index, -1), ICON_UP);
    const down = smallButton("", `הזזת ${category.name} למטה`, () => move(siblings, index, 1), ICON_DOWN);
    up.classList.add("btn-icon");
    down.classList.add("btn-icon");
    up.disabled = index === 0;
    down.disabled = index === siblings.length - 1;
    actions.append(
      up,
      down,
      smallButton("עריכה", `עריכת ${category.name}`, () => openDialog(category)),
      smallButton("הסתרה", `הסתרת ${category.name}`, () => setActive(category, false)),
    );
    li.append(info, actions);
    return li;
  }

  function hiddenRow(category) {
    const li = el("li", "category-row category-row--hidden");
    const info = el("div", "category-row__info");
    info.append(el("span", "category-row__name", category.name), productsLine(category));
    const actions = el("div", "category-row__actions");
    actions.append(smallButton("החזרה", `החזרת ${category.name}`, () => setActive(category, true)));
    li.append(info, actions);
    return li;
  }

  async function run(action, success) {
    if (busy) return;
    busy = true;
    errorBox.textContent = "";
    try {
      await action();
      if (success) toast(success);
    } catch {
      errorBox.textContent = NO_NETWORK;
    } finally {
      busy = false;
      await load();
    }
  }

  async function update(id, values) {
    const { data, error } = await supabase.from("categories").update(values).eq("id", id).select("id");
    if (error || data.length === 0) throw error ?? new Error("not updated");
  }

  function setActive(category, isActive) {
    run(
      () => update(category.id, { is_active: isActive }),
      isActive ? "הקטגוריה חזרה לרשימה." : "הקטגוריה הוסתרה. המוצרים שלה לא השתנו.",
    );
  }

  // Swaps the order with the neighbour in the same group. If the group has equal or unordered
  // numbers (e.g. after a manual SQL insert), it is first renumbered from its first number.
  function move(siblings, index, direction) {
    const target = index + direction;
    if (target < 0 || target >= siblings.length) return;
    run(async () => {
      const orders = siblings.map((c) => c.sort_order);
      const clean = orders.every((value, i) => i === 0 || value > orders[i - 1]);
      let numbers = orders;
      if (!clean) {
        numbers = siblings.map((_, i) => orders[0] + i);
        for (let i = 0; i < siblings.length; i++) {
          if (siblings[i].sort_order !== numbers[i]) await update(siblings[i].id, { sort_order: numbers[i] });
        }
      }
      await update(siblings[index].id, { sort_order: numbers[target] });
      await update(siblings[target].id, { sort_order: numbers[index] });
    });
  }

  // ---------- Add / edit dialog ----------

  function setNameError(text) {
    $("cat-name-error").textContent = text;
    nameInput.classList.toggle("is-invalid", Boolean(text));
    nameInput.setAttribute("aria-invalid", text ? "true" : "false");
  }

  function openDialog(category = null) {
    editing = category;
    $("category-dialog-title").textContent = category ? `עריכת ${category.name}` : "הוספת קטגוריה";
    nameInput.value = category?.name ?? "";
    groupInput.value = category?.group_name ?? "";
    const groups = [...new Set(categories.map((c) => c.group_name).filter(Boolean))];
    groupInput.dropdown.setOptions(groups);
    const count = category ? productCounts.get(category.name) ?? 0 : 0;
    const hint = $("cat-name-hint");
    hint.hidden = count === 0;
    hint.textContent = count === 1 ? "השם יתעדכן גם במוצר אחד." : `השם יתעדכן גם ב-${count} מוצרים.`;
    setNameError("");
    $("category-form-error").textContent = "";
    dialog.showModal();
    nameInput.focus();
  }

  nameInput.addEventListener("input", () => setNameError(""));
  $("add-category").addEventListener("click", () => openDialog());
  $("category-cancel").addEventListener("click", () => dialog.close());

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (busy) return;
    const name = nameInput.value.trim().replace(/\s+/g, " ");
    const group = groupInput.value.trim().replace(/\s+/g, " ");
    if (!name) {
      setNameError("צריך שם לקטגוריה");
      nameInput.focus();
      return;
    }

    busy = true;
    saveButton.disabled = true;
    saveButton.textContent = "שומר...";
    $("category-form-error").textContent = "";
    let error;
    if (editing) {
      ({ error } = await supabase.rpc("rename_category", {
        p_category_id: editing.id,
        p_name: name,
        p_group: group,
      }));
    } else {
      const maxOrder = Math.max(0, ...categories.map((c) => c.sort_order));
      ({ error } = await supabase.from("categories").insert({
        business_id: business.id,
        name,
        group_name: group || null,
        sort_order: maxOrder + 10,
      }));
    }
    busy = false;
    saveButton.disabled = false;
    saveButton.textContent = "שמור";

    if (error?.code === "23505") {
      setNameError("כבר יש קטגוריה בשם הזה");
      nameInput.focus();
      return;
    }
    if (error) {
      $("category-form-error").textContent = NO_NETWORK;
      return;
    }
    dialog.close();
    toast("הקטגוריה נשמרה");
    await load();
  });

  // First visit: the ready-made list for the business type, if the business has no categories yet
  // Excel import may add categories (js/import.js)
  document.addEventListener("countit:categories-changed", () => load());
  load({ seed: true });
}
