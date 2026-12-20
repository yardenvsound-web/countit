// "Manage and block products" card on the business admin screen (owner only, Milestone 9, ADR-41).
// Without a search only the blocked products are shown; with a search, the first 50 matches.
// Blocking is protected in the database (RLS): employees cannot block, unblock or count a blocked product.
import { supabase, fetchAll } from "./supabase.js";
import { normalizeName, unitText } from "./product-form.js";
import { toast } from "./logo.js";

const $ = (id) => document.getElementById(id);
const MAX_RESULTS = 50;
const ICON_LOCK =
  '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
const ICON_OPEN =
  '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/></svg>';

function el(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
}

export function initBlocking({ business } = {}) {
  const search = $("block-search");
  const list = $("block-list");
  const status = $("block-status");
  const errorBox = $("block-error");
  let products = []; // sorted by name
  let loaded = false;

  function matches(product, query) {
    return [product.name, product.barcode, product.category].some((field) => normalizeName(field).includes(query));
  }

  function row(product) {
    const li = el("li", "block-row");
    if (product.is_blocked) li.classList.add("block-row--blocked");
    const info = el("div", "block-row__info");
    info.append(el("span", "block-row__name", product.name));
    info.append(el("span", "caption", [unitText(product.unit, business), product.barcode].filter(Boolean).join(" · ")));

    const button = el("button", "switch block-switch");
    button.type = "button";
    button.setAttribute("role", "switch");
    button.setAttribute("aria-checked", String(product.is_blocked));
    button.setAttribute("aria-label", `חסימת ${product.name}`);
    button.innerHTML = product.is_blocked ? ICON_LOCK : ICON_OPEN;
    const track = el("span", "switch__track");
    track.setAttribute("aria-hidden", "true");
    track.append(el("span", "switch__thumb"));
    button.append(track, el("span", "switch__word", product.is_blocked ? "חסום - בטל חסימה" : "פתוח - חסום מוצר"));
    button.addEventListener("click", () => toggle(product, button));

    li.append(info, button);
    return li;
  }

  async function toggle(product, button) {
    const next = !product.is_blocked;
    errorBox.textContent = "";
    button.disabled = true;
    const { data, error } = await supabase.from("products")
      .update({ is_blocked: next })
      .eq("id", product.id)
      .select("is_blocked");
    button.disabled = false;
    if (error || !data?.length) {
      errorBox.textContent = "החסימה לא נשמרה. בדקו את החיבור ונסו שוב.";
      button.focus();
      return;
    }
    product.is_blocked = next;
    toast(next ? "המוצר נחסם" : "החסימה בוטלה");
    // Keep the list where it is; the changed row is rebuilt in place
    const fresh = row(product);
    button.closest("li").replaceWith(fresh);
    fresh.querySelector("button").focus();
    if (!search.value.trim()) updateStatus(products.filter((p) => p.is_blocked).length);
  }

  function updateStatus(blockedCount) {
    status.textContent = blockedCount
      ? `מוצרים חסומים (${blockedCount})`
      : "אין מוצרים חסומים. חפש מוצר כדי לחסום אותו.";
  }

  function render() {
    if (!loaded) return;
    const query = normalizeName(search.value);
    if (!query) {
      const blocked = products.filter((p) => p.is_blocked);
      updateStatus(blocked.length);
      list.replaceChildren(...blocked.map(row));
      return;
    }
    const found = products.filter((p) => matches(p, query));
    const shown = found.slice(0, MAX_RESULTS);
    list.replaceChildren(...shown.map(row));
    if (found.length === 0) status.textContent = "לא נמצא מוצר";
    else if (found.length > MAX_RESULTS) {
      status.textContent = `נמצאו ${found.length.toLocaleString("he-IL")} מוצרים. מוצגים ${MAX_RESULTS} הראשונים, חדד את החיפוש.`;
    } else status.textContent = `נמצאו ${found.length} מוצרים`;
  }

  async function load() {
    status.textContent = "טוען מוצרים...";
    errorBox.textContent = "";
    try {
      const rows = await fetchAll(() => supabase.from("products").select("id, name, unit, barcode, category, is_blocked"));
      products = rows.sort((a, b) => a.name.localeCompare(b.name, "he"));
      loaded = true;
      render();
    } catch {
      status.textContent = "";
      errorBox.textContent = "המוצרים לא נטענו. בדקו את החיבור ורעננו את הדף.";
    }
  }

  search.addEventListener("input", render);
  // An import adds products
  document.addEventListener("countit:new-count", load);
  load();
}
