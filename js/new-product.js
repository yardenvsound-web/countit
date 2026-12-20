// New product form: validation, "name already exists" warning, and saving.
// A product created with a quantity is also its first count (spec/ARCHITECTURE.md assumption 4).
import { supabase, fetchAll, savePrices } from "./supabase.js";
import {
  ICON_WARNING, renderProductFields, loadUnits, fillUnits, fillCategories,
  readProductFields, validateProduct, parseQuantity, normalizeName,
  clearErrorsOnInput, setupStepper, readPrices, readExtraFields, priceMode, hasPriceValue,
  showUnit, unitText, DEFAULT_UNIT,
} from "./product-form.js";
import { activeFields } from "./product-fields.js";
import { loadCategories } from "./categories.js";

const PREFIX = "new";
const $ = (id) => document.getElementById(id);

export async function initNewProductPage(session) {
  const form = $("product-form");
  const withUnit = showUnit(session.business);
  renderProductFields($("product-fields"), PREFIX, {
    withQuantity: true, withUnit, prices: priceMode(session), extraFields: activeFields(session.business),
  });
  clearErrorsOnInput(form, PREFIX);
  setupStepper(form, PREFIX);

  const presetName = new URLSearchParams(location.search).get("name");
  if (presetName) $(`${PREFIX}-name`).value = presetName.slice(0, 120);
  // From a barcode scan that found nothing (Should 12)
  const presetBarcode = new URLSearchParams(location.search).get("barcode");
  if (presetBarcode) $(`${PREFIX}-barcode`).value = presetBarcode.slice(0, 50);

  // Existing products: for category suggestions and the duplicate-name warning
  let existing = [];
  const [unitsResult, productsResult, categoriesResult] = await Promise.allSettled([
    withUnit ? loadUnits() : Promise.resolve([]),
    fetchAll(() => supabase.from("products").select("id, name, unit, category")),
    loadCategories(),
  ]);
  if (unitsResult.status === "fulfilled") {
    if (withUnit) fillUnits($(`${PREFIX}-unit`), unitsResult.value);
  } else {
    $("form-error").textContent = "אין חיבור לאינטרנט. נסו לרענן את הדף.";
  }
  if (productsResult.status === "fulfilled") {
    existing = productsResult.value;
    // Without the category list (offline), fall back to the categories used in products
    const categories = categoriesResult.status === "fulfilled" ? categoriesResult.value : [];
    fillCategories($(`${PREFIX}-category`), existing, categories);
  }

  let allowDuplicate = false;
  let saving = false;

  // Changing the name hides an old warning
  $(`${PREFIX}-name`).addEventListener("input", () => {
    allowDuplicate = false;
    $("duplicate-warning").hidden = true;
  });

  $("duplicate-continue").addEventListener("click", () => {
    allowDuplicate = true;
    $("duplicate-warning").hidden = true;
    form.requestSubmit();
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (saving) return;
    $("form-error").textContent = "";

    const fields = { ...readProductFields(form, PREFIX), extra_fields: readExtraFields(form) };
    // Business without units (ADR-47): every new product is counted in DEFAULT_UNIT
    if (!withUnit) fields.unit = DEFAULT_UNIT;
    const quantityRaw = $(`${PREFIX}-quantity`).value;
    if (!validateProduct(form, PREFIX, fields, { quantityRaw })) return;
    const quantity = parseQuantity(quantityRaw);

    const duplicate = existing.find((p) => normalizeName(p.name) === normalizeName(fields.name));
    if (duplicate && !allowDuplicate) {
      showDuplicate(duplicate, session.business);
      return;
    }

    saving = true;
    setSaving(true);
    const result = await saveProduct(session, fields, quantity, readPrices(form, PREFIX));
    saving = false;
    setSaving(false);

    if (result.ok && result.pricesFailed) {
      location.href = `products.html?q=${encodeURIComponent(fields.name)}&prices=failed`;
    } else if (result.ok) {
      location.href = `products.html?q=${encodeURIComponent(fields.name)}`;
    } else if (result.productCreated) {
      // The product exists; do not let a second click create it again
      form.querySelectorAll("input, select, textarea, button").forEach((el) => { el.disabled = true; });
      $("form-error").innerHTML = "";
      $("form-error").append(
        "המוצר נוצר, אבל הכמות לא נשמרה. ",
        Object.assign(document.createElement("a"), {
          href: `products.html?q=${encodeURIComponent(fields.name)}`,
          textContent: "לעדכון הכמות ברשימה",
        }),
      );
    } else {
      $("form-error").textContent = "המוצר לא נשמר. בדקו את החיבור ונסו שוב.";
    }
  });
}

function setSaving(on) {
  const button = $("save");
  button.disabled = on;
  button.textContent = on ? "שומר..." : "שמור והוסף לרשימה";
}

function showDuplicate(product, business) {
  const box = $("duplicate-warning");
  const textEl = $("duplicate-text");
  textEl.innerHTML = ICON_WARNING;
  const strong = document.createElement("strong");
  strong.textContent = product.name;
  const unit = unitText(product.unit, business);
  textEl.append(" כבר יש מוצר בשם ", strong, `${unit ? ` (${unit})` : ""}. לעבור אליו או להקים בכל זאת?`);
  $("duplicate-go").href = `products.html?q=${encodeURIComponent(product.name)}`;
  box.hidden = false;
  box.scrollIntoView({ block: "nearest" });
}

async function saveProduct({ profile, business }, fields, quantity, prices) {
  const { data: product, error } = await supabase.from("products")
    .insert({ ...fields, business_id: business.id, created_by: profile.id, is_blocked: false })
    .select("id")
    .single();
  if (error) return { ok: false };

  // Prices go to their own table (second step; the product already exists).
  // Owner: both prices. Employee: sale price only, when the owner allows it (ADR-46).
  let pricesFailed = false;
  if (hasPriceValue(prices)) {
    const saved = await savePrices({ productId: product.id, businessId: business.id, prices, exists: false });
    pricesFailed = !saved;
  }

  // First count of the new product in the current count
  const insertItem = () => supabase.from("count_items").insert({
    count_id: business.current_count_id, product_id: product.id, business_id: business.id,
    quantity, version: 1, last_counted_by: profile.id,
  });
  let { error: itemError } = await insertItem();
  if (itemError?.code === "42501") {
    // Rejected: maybe the owner started a new count while the form was open.
    // A new product has nothing to confirm, so its quantity goes into the new count.
    const { data: fresh } = await supabase.from("businesses")
      .select("current_count_id").eq("id", business.id).maybeSingle();
    if (fresh?.current_count_id && fresh.current_count_id !== business.current_count_id) {
      business.current_count_id = fresh.current_count_id;
      ({ error: itemError } = await insertItem());
    }
  }
  if (itemError) return { ok: false, productCreated: true };

  const { error: historyError } = await supabase.from("count_entries").insert({
    business_id: business.id, count_id: business.current_count_id, product_id: product.id,
    user_id: profile.id, quantity_added: quantity, quantity_before: 0, quantity_after: quantity,
  });
  if (historyError) console.error("History entry was not saved", historyError);

  return { ok: true, pricesFailed };
}
