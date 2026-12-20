// Business admin screen (owner only): welcome card after self sign-up, "start a new count",
// employees (add / delete / change password / count updates) and the "employees see prices" switch.
// Business name, Excel import / template / export (Milestone 8). Blocking and the summary table (Milestone 9).
// Product fields card (Milestone 10, js/admin-fields.js).
import { supabase, siteBaseUrl } from "./supabase.js";
import { API_BASE_URL } from "./config.js";
import { countUpdatesByUser, loadStockExtremes, loadCountByPerson, loadSummary } from "./summary.js";
import { initBlocking } from "./admin-blocking.js";
import { formatQuantity, unitText } from "./product-form.js";
import { initCategories } from "./admin-categories.js";
import { initProductFields } from "./admin-fields.js";
import { initImport } from "./import.js";
import { initExport } from "./export.js";
import { toast } from "./logo.js";

const ICON_CHECK =
  '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>';

export function employeeLoginUrl(slug) {
  return `${siteBaseUrl()}index.html?b=${encodeURIComponent(slug)}`;
}

// "Copy link" button with a short "copied" mark
function setupCopy(button, input, note) {
  let noteTimer;
  function showCopied() {
    note.innerHTML = ICON_CHECK;
    note.append(document.createTextNode("הועתק"));
    note.hidden = false;
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => (note.hidden = true), 3000);
  }

  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(input.value);
      return showCopied();
    } catch {
      // Clipboard API blocked: select the text, try the older copy command,
      // and if that fails too the selected text can be copied by hand
      input.focus();
      input.select();
      if (document.execCommand?.("copy")) showCopied();
    }
  });
}

function initWelcomeCard({ business }) {
  const params = new URLSearchParams(location.search);
  if (!params.has("welcome")) return;

  // Show once: a refresh should not bring the card back
  params.delete("welcome");
  const query = params.toString();
  history.replaceState(null, "", location.pathname + (query ? `?${query}` : ""));

  const card = document.getElementById("welcome-card");
  const linkInput = document.getElementById("welcome-link");
  const copyButton = document.getElementById("copy-link");
  const note = document.getElementById("copy-note");

  document.getElementById("welcome-slug").textContent = business.slug;
  linkInput.value = employeeLoginUrl(business.slug);
  card.hidden = false;

  setupCopy(copyButton, linkInput, note);

  document.getElementById("welcome-close").addEventListener("click", () => {
    card.hidden = true;
  });
}

// "Start a new count": a new row in `counts` becomes the business's current count.
// Nothing is deleted or reset: earlier counts stay with their date (spec/ARCHITECTURE.md assumption 2).
function initNewCount({ business, profile }) {
  const dialog = document.getElementById("new-count-dialog");
  const confirmButton = document.getElementById("new-count-confirm");
  const cancelButton = document.getElementById("new-count-cancel");
  const errorBox = document.getElementById("new-count-error");
  const note = document.getElementById("new-count-note");
  let busy = false;

  document.getElementById("new-count").addEventListener("click", () => {
    errorBox.textContent = "";
    dialog.showModal();
    cancelButton.focus(); // a stray Enter must not start a new count
  });
  cancelButton.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog && !busy) dialog.close(); // click on the backdrop
  });
  dialog.addEventListener("cancel", (event) => {
    if (busy) event.preventDefault();
  });
  dialog.addEventListener("close", () => document.getElementById("new-count").focus());

  function setBusy(on) {
    busy = on;
    confirmButton.disabled = on;
    cancelButton.disabled = on;
    confirmButton.textContent = on ? "מתחילים..." : "התחל ספירה חדשה";
  }

  confirmButton.addEventListener("click", async () => {
    if (busy) return;
    setBusy(true);
    errorBox.textContent = "";

    const { data: count, error } = await supabase.from("counts")
      .insert({ business_id: business.id, started_by: profile.id, source: "manual" })
      .select("id, started_at")
      .single();
    let updated = null;
    if (!error) {
      ({ data: updated } = await supabase.from("businesses")
        .update({ current_count_id: count.id })
        .eq("id", business.id)
        .select("current_count_id"));
    }
    setBusy(false);

    // A failed second step leaves an unused empty row in `counts`; nothing changes for users
    if (error || !updated?.length) {
      errorBox.textContent = "הספירה החדשה לא התחילה. בדקו את החיבור ונסו שוב.";
      return;
    }

    business.current_count_id = count.id;
    document.dispatchEvent(new Event("countit:new-count")); // employee table restarts from 0
    const when = new Date(count.started_at).toLocaleString("he-IL", {
      day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit",
    });
    note.innerHTML = ICON_CHECK;
    note.append(document.createTextNode(`התחילה ספירה חדשה (${when})`));
    note.hidden = false;
    dialog.close();
  });
}

// ---------- Employees ----------

const $ = (id) => document.getElementById(id);

// Same rules as api/employees.js
const USERNAME_RE = /^[a-z0-9._-]{2,30}$/;

function validateEmployee({ username, display_name, password }) {
  const errors = [];
  if (!display_name) errors.push(["display_name", "נא למלא שם תצוגה"]);
  if (!username) errors.push(["username", "נא למלא שם משתמש"]);
  else if (!USERNAME_RE.test(username)) {
    errors.push(["username", "2 עד 30 תווים: אותיות באנגלית, ספרות, נקודה, מקף או קו תחתון"]);
  }
  if (password.length < 8) errors.push(["password", "הסיסמה צריכה לפחות 8 תווים"]);
  return errors;
}

// Calls the Vercel function with the signed-in user's token. Always resolves to { ok, ... }.
async function callEmployeesApi(body) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return { ok: false, error: "צריך להתחבר מחדש" };
  try {
    const response = await fetch(`${API_BASE_URL}/api/employees`, {
      method: "POST",
      headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const result = await response.json().catch(() => null);
    return result && typeof result.ok === "boolean"
      ? result
      : { ok: false, error: "הפעולה לא הצליחה. נסו שוב" };
  } catch {
    return { ok: false, error: "אין חיבור לשרת. נסו שוב" };
  }
}

function showNote(note, message) {
  note.innerHTML = ICON_CHECK;
  note.append(document.createTextNode(message));
  note.hidden = false;
  clearTimeout(note.timer);
  note.timer = setTimeout(() => (note.hidden = true), 6000);
}

function initEmployees({ business, profile }) {
  const tbody = $("employees-body");
  const table = $("employees-table");
  const empty = $("employees-empty");
  const listError = $("employees-error");
  const note = $("employees-note");

  $("business-slug").textContent = business.slug;
  $("employees-link").value = employeeLoginUrl(business.slug);
  setupCopy($("copy-employees-link"), $("employees-link"), $("copy-employees-note"));

  async function loadEmployees() {
    listError.textContent = "";
    try {
      const [{ data: users, error }, updates] = await Promise.all([
        supabase.from("profiles").select("id, username, display_name, role, is_active")
          .eq("business_id", business.id).eq("is_active", true),
        countUpdatesByUser(business.current_count_id),
      ]);
      if (error) throw error;
      render(users, updates);
    } catch {
      listError.textContent = "רשימת העובדים לא נטענה. בדקו את החיבור ורעננו את הדף.";
    }
  }

  function render(users, updates) {
    // Owner first (they count too, but cannot be deleted), then employees by name
    const owners = users.filter((u) => u.role === "owner");
    const employees = users.filter((u) => u.role === "employee")
      .sort((a, b) => a.display_name.localeCompare(b.display_name, "he"));
    tbody.replaceChildren(...[...owners, ...employees].map((u) => row(u, updates.get(u.id) || 0)));
    table.hidden = false;
    empty.hidden = employees.length > 0;
  }

  function row(user, updates) {
    const tr = document.createElement("tr");
    const nameCell = document.createElement("td");
    const name = document.createElement("span");
    name.className = "employee-name";
    name.textContent = user.display_name + (user.role === "owner" ? " (בעל העסק)" : "");
    const username = document.createElement("bdi");
    username.className = "employee-username";
    username.dir = "ltr";
    username.textContent = user.username;
    nameCell.append(name, username);

    const countCell = document.createElement("td");
    countCell.className = "number";
    countCell.textContent = String(updates);

    const actionCell = document.createElement("td");
    if (user.role === "employee" && user.id !== profile.id) {
      const actions = document.createElement("div");
      actions.className = "row-actions";
      const pwButton = document.createElement("button");
      pwButton.type = "button";
      pwButton.className = "btn btn-secondary btn-small";
      pwButton.textContent = "סיסמה";
      pwButton.setAttribute("aria-label", `שינוי סיסמה ל${user.display_name}`);
      pwButton.addEventListener("click", () => askPassword(user, pwButton));
      const button = document.createElement("button");
      button.type = "button";
      button.className = "btn btn-danger btn-small";
      button.textContent = "מחק";
      button.setAttribute("aria-label", `מחיקת ${user.display_name}`);
      button.addEventListener("click", () => askDelete(user, button));
      actions.append(pwButton, button);
      actionCell.append(actions);
    }
    tr.append(nameCell, countCell, actionCell);
    return tr;
  }

  // --- Add employee dialog ---
  const dialog = $("employee-dialog");
  const form = $("employee-form");
  const saveButton = $("employee-save");
  const cancelButton = $("employee-cancel");
  const formError = $("employee-form-error");
  const FIELDS = ["display_name", "username", "password"];
  let saving = false;

  function setFieldError(name, message) {
    const input = $(`emp-${name}`);
    $(`emp-${name}-error`).textContent = message || "";
    input.classList.toggle("is-invalid", Boolean(message));
    input.setAttribute("aria-invalid", message ? "true" : "false");
  }

  function setSaving(on) {
    saving = on;
    saveButton.disabled = on;
    cancelButton.disabled = on;
    saveButton.textContent = on ? "מוסיפים..." : "הוסף עובד";
  }

  $("add-employee").addEventListener("click", () => {
    form.reset();
    FIELDS.forEach((name) => setFieldError(name, ""));
    formError.textContent = "";
    dialog.showModal();
    $("emp-display_name").focus();
  });
  cancelButton.addEventListener("click", () => dialog.close());
  dialog.addEventListener("cancel", (event) => { if (saving) event.preventDefault(); });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog && !saving) dialog.close();
  });
  dialog.addEventListener("close", () => $("add-employee").focus());
  for (const name of FIELDS) $(`emp-${name}`).addEventListener("input", () => setFieldError(name, ""));

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (saving) return;
    const values = {
      display_name: $("emp-display_name").value.trim(),
      username: $("emp-username").value.trim().toLowerCase(),
      password: $("emp-password").value,
    };
    FIELDS.forEach((name) => setFieldError(name, ""));
    formError.textContent = "";
    const errors = validateEmployee(values);
    if (errors.length) {
      errors.forEach(([name, message]) => setFieldError(name, message));
      $(`emp-${errors[0][0]}`).focus();
      return;
    }

    setSaving(true);
    const result = await callEmployeesApi({ action: "create", ...values });
    setSaving(false);
    if (!result.ok) {
      if (result.field && FIELDS.includes(result.field)) {
        setFieldError(result.field, result.error);
        $(`emp-${result.field}`).focus();
      } else {
        formError.textContent = result.error;
      }
      return;
    }
    dialog.close();
    showNote(note, `העובד ${values.display_name} נוסף. שם משתמש: ${values.username}`);
    await loadEmployees();
  });

  // --- Change password dialog ---
  const pwDialog = $("password-dialog");
  const pwForm = $("password-form");
  const pwInput = $("pw-password");
  const pwFieldError = $("pw-password-error");
  const pwSave = $("password-save");
  const pwCancel = $("password-cancel");
  const pwFormError = $("password-form-error");
  let pwTarget = null;
  let pwReturnFocus = null;
  let pwSaving = false;

  function setPwError(message) {
    pwFieldError.textContent = message || "";
    pwInput.classList.toggle("is-invalid", Boolean(message));
    pwInput.setAttribute("aria-invalid", message ? "true" : "false");
  }

  function setPwSaving(on) {
    pwSaving = on;
    pwSave.disabled = on;
    pwCancel.disabled = on;
    pwSave.textContent = on ? "שומרים..." : "שמור סיסמה";
  }

  function askPassword(user, button) {
    pwTarget = user;
    pwReturnFocus = button;
    $("password-title").textContent = `סיסמה חדשה ל${user.display_name}`;
    pwForm.reset();
    setPwError("");
    pwFormError.textContent = "";
    pwDialog.showModal();
    pwInput.focus();
  }

  pwCancel.addEventListener("click", () => pwDialog.close());
  pwDialog.addEventListener("cancel", (event) => { if (pwSaving) event.preventDefault(); });
  pwDialog.addEventListener("click", (event) => {
    if (event.target === pwDialog && !pwSaving) pwDialog.close();
  });
  pwDialog.addEventListener("close", () => { if (pwReturnFocus?.isConnected) pwReturnFocus.focus(); });
  pwInput.addEventListener("input", () => setPwError(""));

  pwForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (pwSaving || !pwTarget) return;
    const password = pwInput.value;
    pwFormError.textContent = "";
    if (password.length < 8) {
      setPwError("הסיסמה צריכה לפחות 8 תווים");
      pwInput.focus();
      return;
    }
    setPwSaving(true);
    const result = await callEmployeesApi({ action: "set_password", user_id: pwTarget.id, password });
    setPwSaving(false);
    if (!result.ok) {
      if (result.field === "password") {
        setPwError(result.error);
        pwInput.focus();
      } else {
        pwFormError.textContent = result.error;
      }
      return;
    }
    const name = pwTarget.display_name;
    pwDialog.close();
    showNote(note, `הסיסמה של ${name} עודכנה`);
  });

  // --- Delete employee dialog ---
  const deleteDialog = $("delete-dialog");
  const deleteConfirm = $("delete-confirm");
  const deleteCancel = $("delete-cancel");
  const deleteError = $("delete-error");
  let target = null;
  let returnFocus = null;
  let deleting = false;

  function askDelete(user, button) {
    target = user;
    returnFocus = button;
    $("delete-title").textContent = `למחוק את ${user.display_name}?`;
    deleteError.textContent = "";
    deleteDialog.showModal();
    deleteCancel.focus(); // a stray Enter must not delete
  }

  function setDeleting(on) {
    deleting = on;
    deleteConfirm.disabled = on;
    deleteCancel.disabled = on;
    deleteConfirm.textContent = on ? "מוחקים..." : "מחק";
  }

  deleteCancel.addEventListener("click", () => deleteDialog.close());
  deleteDialog.addEventListener("cancel", (event) => { if (deleting) event.preventDefault(); });
  deleteDialog.addEventListener("click", (event) => {
    if (event.target === deleteDialog && !deleting) deleteDialog.close();
  });
  deleteDialog.addEventListener("close", () => {
    if (returnFocus?.isConnected) returnFocus.focus();
    else $("add-employee").focus();
  });

  deleteConfirm.addEventListener("click", async () => {
    if (deleting || !target) return;
    setDeleting(true);
    const result = await callEmployeesApi({ action: "delete", user_id: target.id });
    setDeleting(false);
    if (!result.ok) {
      deleteError.textContent = result.error;
      return;
    }
    const name = target.display_name;
    deleteDialog.close();
    showNote(note, `${name} נמחק`);
    await loadEmployees();
  });

  document.addEventListener("countit:new-count", loadEmployees);
  loadEmployees();
}

// ---------- Business on/off settings: a switch saved to one boolean column of `businesses` ----------
// idPrefix: "<idPrefix>-switch", "-switch-word" and "-switch-error" in admin.html
function initBusinessSwitch(business, idPrefix, column) {
  const button = $(`${idPrefix}-switch`);
  const word = $(`${idPrefix}-switch-word`);
  const errorBox = $(`${idPrefix}-switch-error`);

  function show(on) {
    button.setAttribute("aria-checked", String(on));
    word.textContent = on ? "פעיל" : "כבוי";
  }
  show(Boolean(business[column]));

  button.addEventListener("click", async () => {
    const next = !business[column];
    errorBox.textContent = "";
    show(next);
    button.disabled = true;
    const { data, error } = await supabase.from("businesses")
      .update({ [column]: next })
      .eq("id", business.id)
      .select(column);
    button.disabled = false;
    if (error || !data?.length) {
      show(Boolean(business[column]));
      errorBox.textContent = "ההגדרה לא נשמרה. בדקו את החיבור ונסו שוב.";
    } else {
      business[column] = next;
    }
    button.focus();
  });
}

// ---------- Current count summary: products counted, updates, and per person ----------
function initCountSummary({ business }) {
  function personRow(person, max) {
    const li = document.createElement("li");
    li.className = "bar-row";
    li.title = `${person.name}: ${person.products} מוצרים, ${person.updates} עדכונים`;
    const name = document.createElement("span");
    name.className = "bar-row__name";
    name.textContent = person.name;
    const track = document.createElement("span");
    track.className = "bar-row__track";
    track.setAttribute("aria-hidden", "true");
    const bar = document.createElement("span");
    bar.className = "bar-row__bar";
    bar.style.width = `${Math.max((person.products / max) * 100, 2)}%`;
    track.append(bar);
    const value = document.createElement("span");
    value.className = "bar-row__value";
    const number = document.createElement("bdi");
    number.className = "number";
    number.dir = "ltr";
    number.textContent = String(person.products);
    value.append(number, person.products === 1 ? " מוצר" : " מוצרים");
    li.append(name, track, value);
    return li;
  }

  async function load() {
    $("count-summary-error").textContent = "";
    let people, stock;
    try {
      [people, stock] = await Promise.all([
        loadCountByPerson(business.id, business.current_count_id),
        loadStockExtremes(business.current_count_id),
      ]);
    } catch {
      $("count-summary-error").textContent = "הסיכום לא נטען. בדקו את החיבור ורעננו את הדף.";
      return;
    }
    $("summary-counted").textContent = String(stock.counted);
    $("summary-counted-of").textContent = `מתוך ${stock.total} מוצרים`;
    $("summary-updates").textContent = String(people.reduce((sum, p) => sum + p.updates, 0));
    const max = Math.max(...people.map((p) => p.products), 1);
    $("people-bars").replaceChildren(...people.map((p) => personRow(p, max)));
    $("people-empty").hidden = people.length > 0;
  }

  document.addEventListener("countit:new-count", load);
  load();
}

// ---------- Stock chart: most / least quantity in the current count ----------
function initStockChart({ business }) {
  // Both lists share one scale, so a short bar always means a small quantity
  function bars(list, rows, max) {
    list.replaceChildren(...rows.map((row) => {
      const li = document.createElement("li");
      li.className = "bar-row";
      const unit = unitText(row.unit, business);
      const amount = [formatQuantity(row.quantity), unit].filter(Boolean).join(" ");
      const shortage = row.quantity < 0;
      li.title = `${row.name}: ${amount}${shortage ? " (חוסר)" : ""}`;

      const name = document.createElement("span");
      name.className = "bar-row__name";
      name.textContent = row.name;

      const track = document.createElement("span");
      track.className = "bar-row__track";
      track.setAttribute("aria-hidden", "true");
      const bar = document.createElement("span");
      bar.className = "bar-row__bar" + (shortage ? " bar-row__bar--shortage" : "");
      // A visible sliver for 0, so the row never looks empty by mistake
      bar.style.width = `${Math.max((Math.abs(row.quantity) / max) * 100, row.quantity === 0 ? 0 : 2)}%`;
      track.append(bar);

      const value = document.createElement("span");
      value.className = "bar-row__value";
      const number = document.createElement("bdi");
      number.className = "number";
      number.dir = "ltr";
      number.textContent = formatQuantity(row.quantity);
      value.append(number, unit ? ` ${unit}` : "");
      if (shortage) {
        const badge = document.createElement("span");
        badge.className = "badge badge--shortage";
        badge.textContent = "חוסר";
        value.append(" ", badge);
      }

      li.append(name, track, value);
      return li;
    }));
  }

  async function load() {
    $("stock-error").textContent = "";
    let data;
    try {
      data = await loadStockExtremes(business.current_count_id);
    } catch {
      $("stock-error").textContent = "הגרף לא נטען. בדקו את החיבור ורעננו את הדף.";
      return;
    }
    const { most, least, uncounted } = data;
    $("stock-empty").hidden = most.length > 0;
    $("stock-groups").hidden = most.length === 0;
    const max = Math.max(...[...most, ...least].map((r) => Math.abs(r.quantity)), 0) || 1;
    bars($("stock-most"), most, max);
    bars($("stock-least"), least, max);
    $("stock-least-group").hidden = least.length === 0;
    const note = $("stock-uncounted");
    note.hidden = uncounted === 0;
    note.textContent = uncounted === 1
      ? "מוצר אחד עוד לא נספר בספירה הנוכחית, ולא מופיע בגרף."
      : `${uncounted} מוצרים עוד לא נספרו בספירה הנוכחית, ולא מופיעים בגרף.`;
  }

  document.addEventListener("countit:new-count", load);
  load();
}

// ---------- Summary table (Should 17, ADR-40): five figures on demand ----------
const SUMMARY_LIST_MAX = 50;
function initSummaryTable({ business }) {
  const button = $("make-summary");
  const label = button.lastChild; // the text node after the icon
  const tiles = $("summary-tiles");

  function tile(figure) {
    const box = document.createElement("div");
    box.className = "stat-tile summary-tile";
    const title = document.createElement("p");
    title.className = "stat-tile__label";
    title.textContent = figure.label;
    const value = document.createElement("p");
    if (figure.value === null) {
      value.className = "summary-tile__none";
      value.textContent = "אין נתונים";
    } else if (typeof figure.value === "number") {
      value.className = "stat-tile__value";
      const number = document.createElement("bdi");
      number.className = "number";
      number.dir = "ltr";
      number.textContent = figure.value.toLocaleString("he-IL");
      value.append(number);
    } else {
      value.className = "stat-tile__value summary-tile__text";
      value.textContent = figure.value;
    }
    const caption = document.createElement("p");
    caption.className = "caption";
    caption.textContent = figure.caption;
    box.append(title, value, caption);

    if (figure.items?.length) {
      const details = document.createElement("details");
      details.className = "summary-tile__list";
      const summary = document.createElement("summary");
      summary.textContent = "הצג מוצרים";
      const list = document.createElement("ul");
      for (const item of figure.items.slice(0, SUMMARY_LIST_MAX)) {
        const li = document.createElement("li");
        li.textContent = item.name;
        if (item.detail) {
          const detail = document.createElement("span");
          detail.className = "caption";
          detail.textContent = ` ${item.detail}`;
          li.append(detail);
        }
        list.append(li);
      }
      details.append(summary, list);
      if (figure.items.length > SUMMARY_LIST_MAX) {
        const more = document.createElement("p");
        more.className = "caption";
        more.textContent = `ועוד ${(figure.items.length - SUMMARY_LIST_MAX).toLocaleString("he-IL")}`;
        details.append(more);
      }
      box.append(details);
    }
    return box;
  }

  function reset() {
    tiles.hidden = true;
    tiles.replaceChildren();
    $("summary-time").hidden = true;
    $("summary-intro").hidden = false;
    $("summary-error").textContent = "";
  }

  button.addEventListener("click", async () => {
    $("summary-error").textContent = "";
    button.disabled = true;
    label.textContent = " מחשבים...";
    let figures;
    try {
      figures = await loadSummary(business);
    } catch {
      $("summary-error").textContent = "הסיכום לא הופק. בדקו את החיבור ונסו שוב.";
      return;
    } finally {
      button.disabled = false;
      label.textContent = " הפק סיכום ספירה";
    }
    tiles.replaceChildren(...figures.map(tile));
    tiles.hidden = false;
    $("summary-intro").hidden = true;
    const time = $("summary-time");
    time.textContent = `הופק ב-${new Date().toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit" })}`;
    time.hidden = false;
    $("summary-table").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  // A new count makes the table belong to the previous count
  document.addEventListener("countit:new-count", reset);
}

// "Upload logo" button in business settings: a label for the top bar's file input
function initLogoRow(session) {
  const button = $("logo-row-button");
  const setText = (hasLogo) => (button.textContent = hasLogo ? "החלפת לוגו" : "העלאת לוגו");
  setText(Boolean(session.business.logo_path));
  document.addEventListener("countit:logo-saved", () => setText(true));
}

// ---------- Business name (Should 18) ----------
const MAX_NAME = 60;
function initBusinessName({ business }) {
  const form = $("name-form");
  const input = $("business-name");
  const errorBox = $("business-name-error");
  const saveButton = $("business-name-save");
  input.value = business.name;

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const name = input.value.trim().replace(/\s+/g, " ");
    errorBox.textContent = "";
    input.classList.remove("is-invalid");
    input.removeAttribute("aria-invalid");
    if (!name || name.length > MAX_NAME) {
      errorBox.textContent = !name ? "נא למלא את שם העסק" : `עד ${MAX_NAME} תווים`;
      input.classList.add("is-invalid");
      input.setAttribute("aria-invalid", "true");
      input.focus();
      return;
    }
    if (name === business.name) {
      input.value = name;
      return toast("שם העסק נשמר");
    }
    saveButton.disabled = true;
    const { data, error } = await supabase.from("businesses")
      .update({ name })
      .eq("id", business.id)
      .select("name");
    saveButton.disabled = false;
    if (error || !data?.length) {
      errorBox.textContent = "השם לא נשמר. בדקו את החיבור ונסו שוב.";
      return;
    }
    business.name = name;
    input.value = name;
    const title = document.querySelector(".topbar__title");
    if (title) title.textContent = `ניהול העסק - ${name}`;
    toast("שם העסק נשמר");
  });
}

export function initAdminPage(session) {
  initWelcomeCard(session);
  initBusinessName(session);
  initLogoRow(session);
  initNewCount(session);
  initEmployees(session);
  // "Employees see and update the sale price" (ADR-46) and "no unit of measure" (ADR-47)
  initBusinessSwitch(session.business, "prices", "show_prices_to_employees");
  initBusinessSwitch(session.business, "unit", "hide_unit");
  initCategories(session);
  initProductFields(session);
  initSummaryTable(session);
  initBlocking(session);
  initCountSummary(session);
  initStockChart(session);
  initImport(session);
  initExport(session);
}
