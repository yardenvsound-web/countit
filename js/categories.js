// Categories of the business (Should 26, Milestone 7, ADR-30): loading, grouping, and the
// ready-made list for the business type, written on the owner's first visit to "Business admin".
import { supabase } from "./supabase.js";

// All categories of my business (active and hidden), in display order. RLS limits to my business.
export async function loadCategories() {
  const { data, error } = await supabase
    .from("categories")
    .select("id, name, group_name, sort_order, is_active")
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });
  if (error) throw error;
  return data;
}

// [{ name: group name or null, categories: [...] }]. Groups are ordered by their first category;
// categories without a group come last, as one group with name null.
export function groupCategories(categories) {
  const groups = new Map();
  for (const category of categories) {
    const key = category.group_name || null;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(category);
  }
  const named = [...groups.entries()]
    .filter(([name]) => name !== null)
    .map(([name, list]) => ({ name, categories: list }));
  if (groups.has(null)) named.push({ name: null, categories: groups.get(null) });
  return named;
}

let typesPromise;
export function loadBusinessTypes() {
  typesPromise ??= fetch("data/business-types.json").then((response) => {
    if (!response.ok) throw new Error("business-types");
    return response.json();
  });
  return typesPromise;
}

// First visit of the owner: if the business has a type with a ready-made list and no category
// rows at all (hidden ones count), write the list. A business that got a list by hand (SQL) or
// already has categories is left alone. Duplicate names are skipped (two open tabs).
export async function seedDefaultCategories(business) {
  const type = business.business_type;
  if (!type || type === "other") return false;

  const { count, error } = await supabase
    .from("categories")
    .select("id", { count: "exact", head: true });
  if (error) throw error;
  if (count > 0) return false;

  const types = await loadBusinessTypes();
  const names = types.find((t) => t.id === type)?.categories ?? [];
  if (names.length === 0) return false;

  const rows = names.map((name, index) => ({
    business_id: business.id,
    name,
    group_name: null,
    sort_order: (index + 1) * 10,
  }));
  const { error: insertError } = await supabase
    .from("categories")
    .upsert(rows, { onConflict: "business_id,name", ignoreDuplicates: true });
  if (insertError) throw insertError;
  return true;
}
