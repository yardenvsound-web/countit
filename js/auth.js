// Login, logout, internal email, and the shared top bar + menu.
import { supabase, fetchSession, saveSlug, getSavedSlug, loginUrl } from "./supabase.js";

const WRONG_DETAILS = "שם משתמש או סיסמה שגויים";
const NO_NETWORK = "אין חיבור לאינטרנט. נסו שוב.";
const ROLE_LABELS = { owner: "בעל העסק", employee: "עובד" };

const ICON_ALERT =
  '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/></svg>';
const ICON_MENU =
  '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>';
const ICON_LOGOUT =
  '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M15 4h4v16h-4"/><path d="M10 8l-4 4 4 4M6 12h10"/></svg>';

function clean(value) {
  return value.trim().toLowerCase();
}

export function buildEmail(username, slug) {
  return `${clean(username)}@${clean(slug)}.countit.local`;
}

export function roleLabel(role) {
  return ROLE_LABELS[role] || role;
}

export async function signOut() {
  await supabase.auth.signOut();
  location.replace(loginUrl());
}

// ---------- Login page ----------

export async function initLoginPage() {
  const form = document.getElementById("login-form");
  const slugField = document.getElementById("field-slug");
  const message = document.getElementById("login-message");
  const button = form.querySelector("button[type=submit]");

  const slugFromLink = clean(new URLSearchParams(location.search).get("b") || "");
  if (slugFromLink) {
    // Show which business this login page belongs to, with a way to switch
    slugField.hidden = true;
    document.getElementById("business-code-value").textContent = slugFromLink;
    document.getElementById("business-code").hidden = false;
  } else {
    // Prefill the last used business code, unless the user chose to switch business
    const switching = new URLSearchParams(location.search).has("switch");
    if (!switching) document.getElementById("slug").value = getSavedSlug();
  }

  // Already signed in and active: go straight to the list
  try {
    const existing = await fetchSession();
    if (existing?.inactive) await supabase.auth.signOut();
    else if (existing) return location.replace("products.html");
  } catch {
    // Offline: just show the form
  }
  document.body.classList.remove("is-loading");

  function setFieldError(id, text) {
    const input = document.getElementById(id);
    const error = document.getElementById(`${id}-error`);
    input.classList.toggle("is-invalid", Boolean(text));
    input.setAttribute("aria-invalid", text ? "true" : "false");
    error.textContent = text;
  }

  function showMessage(text) {
    message.innerHTML = text ? ICON_ALERT : "";
    if (text) message.append(document.createTextNode(text));
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    showMessage("");

    const slug = slugFromLink || clean(document.getElementById("slug").value);
    const username = clean(document.getElementById("username").value);
    const password = document.getElementById("password").value;

    const checks = [
      ["slug", !slugFromLink && !slug ? "נא למלא קוד עסק" : ""],
      ["username", !username ? "נא למלא שם משתמש" : ""],
      ["password", !password ? "נא למלא סיסמה" : ""],
    ];
    checks.forEach(([id, text]) => setFieldError(id, text));
    const firstInvalid = checks.find(([, text]) => text);
    if (firstInvalid) return document.getElementById(firstInvalid[0]).focus();

    button.disabled = true;
    button.textContent = "נכנס...";
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: buildEmail(username, slug),
        password,
      });
      if (error) {
        // Network failures surface as a fetch error with status 0 / no status
        const offline = !navigator.onLine || error.name === "AuthRetryableFetchError";
        return showMessage(offline ? NO_NETWORK : WRONG_DETAILS);
      }

      const result = await fetchSession();
      if (!result || result.inactive) {
        await supabase.auth.signOut();
        return showMessage(WRONG_DETAILS);
      }
      saveSlug(result.business.slug);
      location.replace("products.html");
    } catch {
      showMessage(NO_NETWORK);
    } finally {
      button.disabled = false;
      button.textContent = "כניסה";
    }
  });
}

// ---------- Top bar + hamburger menu (inner pages) ----------

// variant: "products" (business name as title) or "admin" ("ניהול העסק - [name]")
export function renderTopbar({ profile, business }, { variant = "products" } = {}) {
  const header = document.createElement("header");
  header.className = "topbar";
  header.innerHTML = `
    <div class="topbar__inner">
      <div class="logo-placeholder logo-placeholder--small" aria-hidden="true">לוגו</div>
      <div class="topbar__text">
        <h2 class="topbar__title"></h2>
        <p class="topbar__hello text-small"></p>
      </div>
      <button type="button" class="icon-button" id="menu-button" aria-label="תפריט"
        aria-expanded="false" aria-controls="main-menu">${ICON_MENU}</button>
    </div>
    <nav class="menu" id="main-menu" hidden>
      <ul></ul>
    </nav>`;

  header.querySelector(".topbar__title").textContent =
    variant === "admin" ? `ניהול העסק - ${business.name}` : business.name;
  header.querySelector(".topbar__hello").textContent =
    `שלום, ${profile.display_name} (${roleLabel(profile.role)})`;

  const items = [{ label: "רשימת מוצרים", href: "products.html" }];
  if (profile.role === "owner") items.push({ label: "ניהול העסק", href: "admin.html" });

  const list = header.querySelector(".menu ul");
  const currentPage = location.pathname.split("/").pop() || "index.html";
  for (const item of items) {
    const li = document.createElement("li");
    const link = document.createElement("a");
    link.href = item.href;
    link.className = "menu__item";
    link.textContent = item.label;
    if (item.href === currentPage) {
      link.classList.add("is-active");
      link.setAttribute("aria-current", "page");
    }
    li.append(link);
    list.append(li);
  }
  const logoutLi = document.createElement("li");
  const logout = document.createElement("button");
  logout.type = "button";
  logout.className = "menu__item";
  logout.innerHTML = ICON_LOGOUT;
  logout.append(document.createTextNode("יציאה"));
  logout.addEventListener("click", signOut);
  logoutLi.append(logout);
  list.append(logoutLi);

  const button = header.querySelector("#menu-button");
  const menu = header.querySelector("#main-menu");
  function setOpen(open) {
    menu.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
  }
  button.addEventListener("click", () => setOpen(menu.hidden));
  document.addEventListener("click", (event) => {
    if (!header.contains(event.target)) setOpen(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !menu.hidden) {
      setOpen(false);
      button.focus();
    }
  });

  document.body.prepend(header);
  return header;
}
