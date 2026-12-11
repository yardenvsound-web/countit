// Temporary connectivity check (Milestone 1): makes real network calls to Supabase and Vercel.
import { SUPABASE_URL, SUPABASE_ANON_KEY, API_BASE_URL } from "./config.js";

const ICON_OK =
  '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M7 12l3 3 7-7"/></svg>';
const ICON_ERROR =
  '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/></svg>';

function show(id, label, ok, reason = "") {
  const row = document.getElementById(id);
  row.className = `status-row ${ok ? "is-ok" : "is-error"}`;
  const text = document.createElement("span");
  text.textContent = `${label}: ${ok ? "מחובר" : "לא מחובר"}`;
  if (!ok && reason) {
    const why = document.createElement("span");
    why.className = "status-reason";
    why.textContent = reason;
    text.appendChild(why);
  }
  row.innerHTML = ok ? ICON_OK : ICON_ERROR;
  row.appendChild(text);
}

async function checkSupabase() {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return show("status-supabase", "Supabase", false, "חסרים כתובת או מפתח ב-js/config.js");
  }
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/health`, {
      headers: { apikey: SUPABASE_ANON_KEY },
    });
    show("status-supabase", "Supabase", res.ok, res.ok ? "" : `תשובה ${res.status}`);
  } catch {
    show("status-supabase", "Supabase", false, "אין תשובה מהשרת");
  }
}

async function checkVercel() {
  if (!API_BASE_URL) {
    return show("status-vercel", "Vercel", false, "חסרה כתובת API_BASE_URL ב-js/config.js");
  }
  try {
    const res = await fetch(`${API_BASE_URL}/api/employees`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    const data = await res.json();
    show("status-vercel", "Vercel", data.ok === true, data.ok ? "" : "תשובה לא צפויה");
  } catch {
    show("status-vercel", "Vercel", false, "אין תשובה מהשרת או חסימת CORS");
  }
}

checkSupabase();
checkVercel();
