// Login, logout, internal email, and the shared top bar + menu.
import { supabase, fetchSession, saveSlug, getSavedSlug, loginUrl } from "./supabase.js";
import { setupLogo } from "./logo.js";
import { initPwa, onInstallChange, startInstall } from "./pwa.js";

// Every page loads this module, so the service worker is registered everywhere.
initPwa();

const WRONG_DETAILS = "שם משתמש או סיסמה שגויים";
const NO_NETWORK = "אין חיבור לאינטרנט. נסו שוב.";
const ROLE_LABELS = { owner: "בעל העסק", employee: "עובד" };

const ICON_ALERT =
  '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/></svg>';
const ICON_MENU =
  '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>';
const ICON_ADMIN =
  '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 21h18M5 21V8l7-5 7 5v13M9 21v-6h6v6"/></svg>';
const ICON_INSTALL =
  '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="2"/><path d="M12 7v7M9 11l3 3 3-3M10 18h4"/></svg>';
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

// ---------- Shared form helpers ----------

export function setFieldError(id, text) {
  const input = document.getElementById(id);
  const error = document.getElementById(`${id}-error`);
  input.classList.toggle("is-invalid", Boolean(text));
  input.setAttribute("aria-invalid", text ? "true" : "false");
  error.textContent = text;
}

// kind: "error" (Error Red) or "warning" (Navy text, Amber icon)
export function showFormMessage(element, text, kind = "error") {
  element.classList.toggle("form-error--warning", kind === "warning");
  element.innerHTML = text ? ICON_ALERT : "";
  if (text) element.append(document.createTextNode(text));
}

// ---------- Login page ----------

const NOT_CONFIRMED = "צריך קודם לאשר את המייל. בדוק את תיבת הדואר";
const LINK_EXPIRED = "הקישור כבר לא בתוקף. נסה להיכנס, או הירשם שוב";
const SIGNUP_FAILED = "לא הצלחנו לפתוח את העסק. נסו להיכנס שוב, או פנו אלינו.";

// Reads an error that Supabase put in the URL hash after a bad confirmation link
function linkErrorFromHash() {
  const hash = new URLSearchParams(location.hash.slice(1));
  if (!hash.has("error") && !hash.has("error_code")) return false;
  history.replaceState(null, "", location.pathname + location.search);
  return true;
}

// Business logo on the login page (ADR-35): from the business code in the link, before login.
// No logo, unknown code or an error: the Countit logo stays, without a message.
async function showBusinessLogo(slug) {
  try {
    const { data, error } = await supabase.rpc("login_branding", { p_slug: slug });
    const branding = data?.[0];
    if (error || !branding?.logo_path) return;
    const { data: file } = supabase.storage.from("logos").getPublicUrl(branding.logo_path);
    const img = document.getElementById("login-logo");
    const next = new Image();
    // The version changes when the logo is replaced, so a cached old logo is not shown
    next.src = `${file.publicUrl}?v=${branding.logo_version ?? 0}`;
    await next.decode();
    img.src = next.src;
    img.alt = `לוגו ${branding.name}`;
    img.classList.add("login-logo--business");
  } catch {
    // Keep the Countit logo
  }
}

export async function initLoginPage() {
  const form = document.getElementById("login-form");
  const slugField = document.getElementById("field-slug");
  const usernameInput = document.getElementById("username");
  const message = document.getElementById("login-message");
  const button = form.querySelector("button[type=submit]");
  const params = new URLSearchParams(location.search);
  const welcome = params.has("welcome");
  const linkError = linkErrorFromHash();

  setupInstallCard();

  const slugFromLink = clean(params.get("b") || "");
  if (slugFromLink) {
    // Show which business this login page belongs to, with a way to switch
    slugField.hidden = true;
    document.getElementById("business-code-value").textContent = slugFromLink;
    document.getElementById("business-code").hidden = false;
    showBusinessLogo(slugFromLink);
  } else if (!params.has("switch")) {
    // Prefill the last used business code, unless the user chose to switch business
    document.getElementById("slug").value = getSavedSlug();
  }

  // An email (has "@") needs no business code
  const isEmail = (value) => value.includes("@");
  const businessCodeLine = document.getElementById("business-code");
  function updateSlugField() {
    const withEmail = isEmail(usernameInput.value);
    slugField.hidden = Boolean(slugFromLink) || withEmail;
    // The business code from the link is not used with an email, so do not show it either
    businessCodeLine.hidden = !slugFromLink || withEmail;
  }
  usernameInput.addEventListener("input", updateSlugField);

  // Already signed in (also right after the confirmation link): go in
  try {
    const existing = await fetchSession();
    if (existing?.inactive) {
      await supabase.auth.signOut();
      if (welcome) showFormMessage(message, SIGNUP_FAILED);
    } else if (existing) {
      saveSlug(existing.business.slug);
      const target = welcome && existing.profile.role === "owner" ? "admin.html?welcome=1" : "products.html";
      return location.replace(target);
    }
  } catch {
    // Offline: just show the form
  }
  if (linkError) showFormMessage(message, LINK_EXPIRED, "warning");
  document.body.classList.remove("is-loading");

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    showFormMessage(message, "");

    const username = clean(usernameInput.value);
    const withEmail = isEmail(username);
    const slug = slugFromLink || clean(document.getElementById("slug").value);
    const password = document.getElementById("password").value;

    const checks = [
      ["slug", !withEmail && !slugFromLink && !slug ? "נא למלא קוד עסק" : ""],
      ["username", !username ? "נא למלא שם משתמש או מייל" : ""],
      ["password", !password ? "נא למלא סיסמה" : ""],
    ];
    checks.forEach(([id, text]) => setFieldError(id, text));
    const firstInvalid = checks.find(([, text]) => text);
    if (firstInvalid) return document.getElementById(firstInvalid[0]).focus();

    button.disabled = true;
    button.textContent = "נכנס...";
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: withEmail ? username : buildEmail(username, slug),
        password,
      });
      if (error) {
        // Network failures surface as a fetch error with status 0 / no status
        const offline = !navigator.onLine || error.name === "AuthRetryableFetchError";
        if (offline) return showFormMessage(message, NO_NETWORK);
        if (error.code === "email_not_confirmed") return showFormMessage(message, NOT_CONFIRMED, "warning");
        return showFormMessage(message, WRONG_DETAILS);
      }

      const result = await fetchSession();
      if (!result || result.inactive) {
        await supabase.auth.signOut();
        return showFormMessage(message, WRONG_DETAILS);
      }
      saveSlug(result.business.slug);
      location.replace("products.html");
    } catch {
      showFormMessage(message, NO_NETWORK);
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
  // "התקנת האפליקציה": only while the phone can install and the app is not installed yet
  const installLi = document.createElement("li");
  const install = document.createElement("button");
  install.type = "button";
  install.className = "menu__item";
  install.innerHTML = ICON_INSTALL;
  install.append(document.createTextNode("התקנת האפליקציה"));
  install.addEventListener("click", () => {
    setOpen(false);
    startInstall();
  });
  installLi.append(install);
  installLi.hidden = true;
  list.append(installLi);
  onInstallChange((kind) => {
    installLi.hidden = !kind;
  });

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
  setupLogo(header.querySelector(".logo-placeholder"), { profile, business });
  if (profile.role === "owner") addAdminNavItem(currentPage);
  return header;
}

// Owner only: "ניהול העסק" in the bottom bar, so it is one tap away on a phone
export function addAdminNavItem(currentPage) {
  const nav = document.querySelector(".bottom-nav");
  if (!nav || nav.querySelector('[href="admin.html"]')) return;
  const link = document.createElement("a");
  link.className = "bottom-nav__item";
  link.href = "admin.html";
  link.innerHTML = ICON_ADMIN;
  link.append(document.createTextNode("ניהול העסק"));
  if (currentPage === "admin.html") {
    link.classList.add("is-active");
    link.setAttribute("aria-current", "page");
  }
  nav.append(link);
}

// Login page: the "Countit on your phone" card (Should 29)
function setupInstallCard() {
  const card = document.getElementById("install-card");
  if (!card) return;
  card.querySelector("#install-button").addEventListener("click", startInstall);
  onInstallChange((kind) => {
    card.hidden = !kind;
  });
}
