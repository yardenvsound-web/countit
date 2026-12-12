// Counting figures computed in the browser from count_entries.
// "How many each employee counted" = number of history rows per user in the current count
// (spec/ARCHITECTURE.md assumption 8). The summary table joins in Milestone 9.
// Also: the stock chart (most / least quantity in the current count, ADR-26).
import { supabase } from "./supabase.js";

// Returns Map(user_id -> number of count updates) for the given count
export async function countUpdatesByUser(countId) {
  const counts = new Map();
  const PAGE = 1000;
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from("count_entries")
      .select("user_id")
      .eq("count_id", countId)
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw error;
    for (const row of data) counts.set(row.user_id, (counts.get(row.user_id) || 0) + 1);
    if (data.length < PAGE) break;
  }
  return counts;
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
  return { most, least, uncounted: products.size - counted.length };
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
