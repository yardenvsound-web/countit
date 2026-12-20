// Creates the shared Supabase client (public key only; data is protected by RLS),
// and checks the session + loads the user's profile and business on every inner page.
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const SLUG_KEY = "countit_slug";

export function getSavedSlug() {
  return localStorage.getItem(SLUG_KEY) || "";
}

export function saveSlug(slug) {
  localStorage.setItem(SLUG_KEY, slug);
}

// The site's folder URL (works on localhost and on GitHub Pages), e.g. https://x.github.io/countit/
export function siteBaseUrl() {
  return new URL(".", location.href).href;
}

// Login page URL, keeping the business code so the user does not have to type it again
export function loginUrl() {
  const slug = getSavedSlug();
  return slug ? `index.html?b=${encodeURIComponent(slug)}` : "index.html";
}

// Loads profile + business of the signed-in user.
// Returns null when there is no session, or when the user is inactive:
// my_business_id() is null for inactive users, so RLS hides even their own profile row.
export async function fetchSession() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return null;

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, business_id, username, display_name, role")
    .eq("id", session.user.id)
    .maybeSingle();
  if (profileError) throw profileError;
  if (!profile) return { inactive: true };

  const { data: business, error: businessError } = await supabase
    .from("businesses")
    .select("id, slug, name, logo_path, current_count_id, show_prices_to_employees, hide_unit, business_type, product_fields")
    .eq("id", profile.business_id)
    .maybeSingle();
  if (businessError) throw businessError;
  if (!business) return { inactive: true };

  return { user: session.user, profile, business };
}

// A promise that never settles: stops the page script while the browser navigates away
const STOP = () => new Promise(() => {});

// Guard for inner pages. Redirects away when not allowed; otherwise reveals the page.
export async function loadSession({ ownerOnly = false } = {}) {
  let result;
  try {
    result = await fetchSession();
  } catch {
    document.body.classList.remove("is-loading");
    document.body.innerHTML =
      '<main class="page"><p class="form-error" role="alert">אין חיבור לאינטרנט. נסו לרענן את הדף.</p></main>';
    return STOP();
  }

  if (!result || result.inactive) {
    if (result?.inactive) await supabase.auth.signOut();
    location.replace(loginUrl());
    return STOP();
  }

  if (ownerOnly && result.profile.role !== "owner") {
    location.replace("products.html");
    return STOP();
  }

  saveSlug(result.business.slug);
  document.body.classList.remove("is-loading");
  return result;
}

// Reads all rows of a table, 1000 at a time (Supabase returns at most 1000 per request).
// After a full first page, the next pages are read a few at a time in parallel, so a
// business with ~21,000 products loads in a few round trips instead of 21 (ADR-37).
// Prices this user may read (ADR-46): the owner gets both through owner_product_prices();
// an employee reads the sale price only, and RLS returns rows only when the owner allows it.
export function fetchPrices(isOwner) {
  return isOwner
    ? fetchAll(() => supabase.rpc("owner_product_prices"), "product_id")
    : fetchAll(() => supabase.from("product_prices").select("product_id, sale_price"), "product_id");
}

// Saves the price fields of one product. Update when a row exists, otherwise insert; an insert that
// meets a row someone else just added becomes an update. No upsert: once purchase_price is hidden
// from direct reads, an upsert that sets it is refused (ADR-46). Returns the saved row, or null.
export async function savePrices({ productId, businessId, prices, exists }) {
  const update = () => supabase.from("product_prices").update(prices)
    .eq("product_id", productId).select("product_id, sale_price");
  let result = exists
    ? await update()
    : await supabase.from("product_prices").insert({ product_id: productId, business_id: businessId, ...prices })
      .select("product_id, sale_price");
  if (!exists && result.error?.code === "23505") result = await update();
  if (result.error || !result.data?.length) return null;
  // purchase_price is not returned (not readable directly); the owner's value is what was sent
  return "purchase_price" in prices ? { ...result.data[0], purchase_price: prices.purchase_price } : result.data[0];
}

export async function fetchAll(query, orderColumn = "id") {
  const PAGE = 1000;
  const PARALLEL = 6;
  const page = (from) => query().order(orderColumn).range(from, from + PAGE - 1);
  const first = await page(0);
  if (first.error) throw first.error;
  const rows = [...first.data];
  if (first.data.length < PAGE) return rows;
  for (let start = PAGE; ; start += PAGE * PARALLEL) {
    const pages = await Promise.all(Array.from({ length: PARALLEL }, (_, i) => page(start + i * PAGE)));
    for (const { data, error } of pages) {
      if (error) throw error;
      rows.push(...data);
    }
    if (pages.some(({ data }) => data.length < PAGE)) return rows;
  }
}
