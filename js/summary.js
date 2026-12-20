// Counting figures computed in the browser from count_entries.
// "How many each employee counted" = number of history rows per user in the current count
// (spec/PRD.md assumption 2).
// Also: the summary table (Should 17, ADR-40): five figures, computed on demand.
// Also: the current-count summary (products counted out of all, and per person).
// Also: the stock chart (most / least quantity in the current count, ADR-26).
import { supabase, fetchAll } from "./supabase.js";
import { unitText } from "./product-form.js";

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
    fetchAll(() => supabase.from("products").select("id, name, unit")),
    fetchAll(() => supabase.from("count_items").select("product_id, quantity").eq("count_id", countId), "product_id"),
  ]);
  return stockExtremes(new Map(products.map((p) => [p.id, p])), items);
}

// ---------- Summary table (Should 17, ADR-40) ----------

const DAY = 24 * 60 * 60 * 1000;

function formatNumber(value) {
  return Number(value).toLocaleString("he-IL", { maximumFractionDigits: 3 });
}

function byName(a, b) {
  return a.name.localeCompare(b.name, "he");
}

// Pure: the five figures from already loaded rows. Each figure:
// { key, label, value (number | string | null = "no data"), caption, items ([{ name, detail }] or null) }
//   products: [{ id, name, unit, is_blocked, created_at }]
//   weekEntries: count_entries of the last 7 days (any count): [{ product_id, count_id, created_at }]
//   currentEntries: count_entries of the current count: [{ user_id }]
//   currentItems / previousItems: count_items: [{ product_id, quantity }]; previousItems null = no previous count
//   people: [{ id, display_name, role }]
// business: only for hiding the unit word (ADR-47)
export function buildSummary({ products, weekEntries, currentEntries, currentItems, previousItems, previousCount, people, countId, business = null, now = new Date() }) {
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const byId = new Map(products.map((p) => [p.id, p]));
  const listOf = (ids) => [...ids].map((id) => byId.get(id)).filter(Boolean)
    .sort(byName).map((p) => ({ name: p.name }));

  // 1. Products counted today (distinct products, current count)
  const today = new Set(weekEntries
    .filter((e) => e.count_id === countId && new Date(e.created_at) >= startOfToday)
    .map((e) => e.product_id));
  const countedToday = today.size
    ? { value: today.size, caption: "מוצרים שונים שנספרו היום בספירה הנוכחית", items: listOf(today) }
    : { value: null, caption: "לא נספר אף מוצר היום", items: null };

  // 2. New products (created today)
  const created = products.filter((p) => new Date(p.created_at) >= startOfToday).map((p) => p.id);
  const newProducts = created.length
    ? { value: created.length, caption: "מוצרים שהוקמו היום", items: listOf(created) }
    : { value: null, caption: "לא נוסף מוצר חדש היום", items: null };

  // 3. The person with the most count updates in the current count (ties: all of them)
  const updates = new Map();
  for (const { user_id } of currentEntries) updates.set(user_id, (updates.get(user_id) || 0) + 1);
  const most = Math.max(0, ...updates.values());
  const names = new Map(people.map((p) => [p.id, p]));
  const leaders = [...updates].filter(([, n]) => n === most).map(([id]) => {
    const person = names.get(id);
    return person ? person.display_name : "עובד שנמחק";
  }).sort((a, b) => a.localeCompare(b, "he"));
  const topCounter = most
    ? { value: leaders.join(", "), caption: `${formatNumber(most)} ${most === 1 ? "עדכון" : "עדכונים"} בספירה הנוכחית`, items: null }
    : { value: null, caption: "עוד אף אחד לא ספר בספירה הנוכחית", items: null };

  // 4. Not counted this week: open (not blocked) products with no entry in the last 7 days
  const weekAgo = new Date(now.getTime() - 7 * DAY);
  const countedThisWeek = new Set(weekEntries.filter((e) => new Date(e.created_at) >= weekAgo).map((e) => e.product_id));
  const open = products.filter((p) => !p.is_blocked);
  const stale = open.filter((p) => !countedThisWeek.has(p.id)).map((p) => p.id);
  const notCounted = open.length === 0
    ? { value: null, caption: "אין בעסק מוצרים פתוחים לספירה", items: null }
    : {
      value: stale.length,
      caption: stale.length ? "בלי אף עדכון ב-7 הימים האחרונים" : "כל המוצרים נספרו השבוע",
      items: stale.length ? listOf(stale) : null,
    };

  // 5. Dropped by 50% or more since the previous count: only products counted in both,
  //    with a previous quantity above 0 (a percent of 0 or of a shortage means nothing, ADR-9)
  let dropped;
  if (!previousItems) {
    dropped = { value: null, caption: "אין ספירה קודמת להשוואה", items: null };
  } else {
    const before = new Map(previousItems.map((i) => [i.product_id, Number(i.quantity)]));
    const both = currentItems.filter((i) => before.has(i.product_id) && byId.has(i.product_id));
    if (both.length === 0) {
      dropped = { value: null, caption: "עוד לא נספרו מוצרים שהיו בספירה הקודמת", items: null };
    } else {
      const fell = both.map((i) => ({ product: byId.get(i.product_id), was: before.get(i.product_id), now: Number(i.quantity) }))
        .filter(({ was, now: current }) => was > 0 && current <= was / 2)
        .sort((a, b) => (b.was - b.now) / b.was - (a.was - a.now) / a.was || byName(a.product, b.product));
      const since = previousCount ? ` מתאריך ${new Date(previousCount.started_at).toLocaleDateString("he-IL")}` : "";
      dropped = {
        value: fell.length,
        caption: fell.length ? `לעומת הספירה הקודמת${since}` : "אף מוצר לא ירד ב-50% ומעלה",
        items: fell.length
          ? fell.map(({ product, was, now: current }) => ({
            name: product.name,
            detail: [`${formatNumber(was)} ← ${formatNumber(current)}`, unitText(product.unit, business)]
              .filter(Boolean).join(" ") + (current < 0 ? " (חוסר)" : ""),
          }))
          : null,
      };
    }
  }

  return [
    { key: "today", label: "מוצרים שנספרו היום", ...countedToday },
    { key: "new", label: "מוצרים חדשים", ...newProducts },
    { key: "top", label: "העובד שספר הכי הרבה", ...topCounter },
    { key: "stale", label: "מוצרים שלא נספרו השבוע", ...notCounted },
    { key: "dropped", label: "מוצרים שירדו ב-50% ומעלה", ...dropped },
  ];
}

// Loads what the summary table needs (all rows, page by page) and builds it
export async function loadSummary(business, now = new Date()) {
  const countId = business.current_count_id;
  const weekAgo = new Date(now.getTime() - 7 * DAY);
  const [products, weekEntries, currentEntries, people, current] = await Promise.all([
    fetchAll(() => supabase.from("products").select("id, name, unit, is_blocked, created_at")),
    fetchAll(() => supabase.from("count_entries").select("id, product_id, count_id, created_at")
      .gte("created_at", weekAgo.toISOString())),
    fetchEntries(countId),
    supabase.from("profiles").select("id, display_name, role").eq("business_id", business.id),
    supabase.from("counts").select("id, started_at").eq("id", countId).single(),
  ]);
  if (people.error) throw people.error;
  if (current.error) throw current.error;

  const { data: previous, error: previousError } = await supabase.from("counts")
    .select("id, started_at")
    .eq("business_id", business.id)
    .lt("started_at", current.data.started_at)
    .order("started_at", { ascending: false })
    .limit(1);
  if (previousError) throw previousError;
  const previousCount = previous[0] ?? null;

  const items = (id) => fetchAll(() => supabase.from("count_items").select("product_id, quantity").eq("count_id", id), "product_id");
  const [currentItems, previousItems] = await Promise.all([
    items(countId),
    previousCount ? items(previousCount.id) : Promise.resolve(null),
  ]);

  return buildSummary({
    products, weekEntries, currentEntries, currentItems, previousItems, previousCount,
    people: people.data, countId, business, now,
  });
}
