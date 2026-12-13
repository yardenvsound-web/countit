// Counting figures computed in the browser from count_entries.
// "How many each employee counted" = number of history rows per user in the current count
// (spec/ARCHITECTURE.md assumption 8). The summary table joins in Milestone 9.
// Also: the current-count summary (products counted out of all, and per person).
// Also: the stock chart (most / least quantity in the current count, ADR-26).
import { supabase } from "./supabase.js";

// All history rows (who counted which product) of the given count, page by page
async function fetchEntries(countId) {
  const rows = [];
  const PAGE = 1000;
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from("count_entries")
      .select("user_id, product_id")
      .eq("count_id", countId)
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < PAGE) break;
  }
  return rows;
}

// Returns Map(user_id -> number of count updates) for the given count
export async function countUpdatesByUser(countId) {
  const counts = new Map();
  for (const row of await fetchEntries(countId)) {
    counts.set(row.user_id, (counts.get(row.user_id) || 0) + 1);
  }
  return counts;
}

// Per person who counted in the given count: how many different products they counted
// and how many updates they made. Includes deleted employees (their history stays).
export async function loadCountByPerson(businessId, countId) {
  const [entries, people] = await Promise.all([
    fetchEntries(countId),
    supabase.from("profiles").select("id, display_name, role").eq("business_id", businessId),
  ]);
  if (people.error) throw people.error;
  const names = new Map(people.data.map((p) => [p.id, p]));
  const byUser = new Map();
  for (const { user_id, product_id } of entries) {
    if (!byUser.has(user_id)) byUser.set(user_id, { products: new Set(), updates: 0 });
    const entry = byUser.get(user_id);
    entry.products.add(product_id);
    entry.updates += 1;
  }
  return [...byUser].map(([id, { products, updates }]) => {
    const person = names.get(id);
    return {
      name: person ? person.display_name + (person.role === "owner" ? " (בעל העסק)" : "") : "עובד שנמחק",
      products: products.size,
      updates,
    };
  }).sort((a, b) => b.products - a.products || b.updates - a.updates || a.name.localeCompare(b.name, "he"));
}

// Splits the products counted in the current count into the `size` with the most quantity
// and the `size` with the least, with no product in both lists.
// Products not counted yet are only counted (they would all be 0 and hide real low stock).
export function stockExtremes(products, items, size = 5) {
  const counted = [];
  for (const item of items) {
    const product = products.get(item.product_id);
    if (product) counted.push({ ...product, quantity: Number(item.quantity) });
  }
  counted.sort((a, b) => b.quantity - a.quantity || a.name.localeCompare(b.name, "he"));
  const most = counted.slice(0, size);
  const least = counted.slice(most.length).slice(-size).reverse(); // lowest first
  return { most, least, counted: counted.length, total: products.size, uncounted: products.size - counted.length };
}

// Loads what the stock chart needs for the given count
export async function loadStockExtremes(countId) {
  const [products, items] = await Promise.all([
    supabase.from("products").select("id, name, unit"),
    supabase.from("count_items").select("product_id, quantity").eq("count_id", countId),
  ]);
  if (products.error || items.error) throw products.error || items.error;
  return stockExtremes(new Map(products.data.map((p) => [p.id, p])), items.data);
}
