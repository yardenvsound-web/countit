// Self sign-up of a new business (Must 25). The business itself is opened by the
// handle_confirmed_signup trigger (db/signup.sql) once the email is confirmed.
import { supabase, fetchSession, siteBaseUrl, loginUrl } from "./supabase.js";
import { setFieldError, showFormMessage } from "./auth.js";
import { setupDropdown } from "./product-form.js";
import { loadBusinessTypes } from "./categories.js";

const NO_NETWORK = "אין חיבור לאינטרנט. נסו שוב.";
const TOO_MANY = "נשלחו יותר מדי מיילים. נסו שוב בעוד כמה דקות.";
const GENERIC = "לא הצלחנו לפתוח את העסק. נסו שוב מאוחר יותר.";
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function redirectUrl() {
  return `${siteBaseUrl()}index.html?welcome=1`;
}

// Maps a Supabase auth error to a Hebrew message (never shows raw Supabase text)
function errorMessage(error) {
  if (!navigator.onLine || error.name === "AuthRetryableFetchError") return NO_NETWORK;
  if (error.status === 429 || /rate_limit/.test(error.code || "")) return TOO_MANY;
  return GENERIC;
}

export async function initSignupPage() {
  const form = document.getElementById("signup-form");
  const button = form.querySelector("button[type=submit]");
  const message = document.getElementById("signup-message");
  const sentCard = document.getElementById("sent-card");

  document.getElementById("login-link").href = loginUrl();
  document.getElementById("back-link").href = loginUrl();

  // Already signed in and active: nothing to open here
  try {
    const existing = await fetchSession();
    if (existing && !existing.inactive) return location.replace("products.html");
  } catch {
    // Offline: just show the form
  }
  document.body.classList.remove("is-loading");

  // Business type (Should 26), optional: pick from the list only; the label is shown, the id is sent.
  // Skipped (or the list did not load) = no type, which behaves like "other".
  const typeInput = document.getElementById("business-type");
  setupDropdown(typeInput, { editable: false });
  let businessTypes = [];
  try {
    businessTypes = await loadBusinessTypes();
    typeInput.dropdown.setOptions(businessTypes.map((t) => t.label));
  } catch {
    // Offline: the form still works without a business type
  }

  let email = "";

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    showFormMessage(message, "");

    const businessName = document.getElementById("business-name").value.trim();
    const businessType = businessTypes.find((t) => t.label === typeInput.value)?.id ?? null;
    const displayName = document.getElementById("display-name").value.trim();
    email = document.getElementById("email").value.trim().toLowerCase();
    const password = document.getElementById("password").value;

    const checks = [
      ["business-name", !businessName ? "נא למלא את שם העסק" : ""],
      ["display-name", !displayName ? "נא למלא את השם שלך" : ""],
      ["email", !email ? "נא למלא מייל" : !EMAIL_PATTERN.test(email) ? "המייל לא תקין" : ""],
      ["password", !password ? "נא למלא סיסמה" : password.length < 8 ? "הסיסמה צריכה לפחות 8 תווים" : ""],
    ];
    checks.forEach(([id, text]) => setFieldError(id, text));
    const firstInvalid = checks.find(([, text]) => text);
    if (firstInvalid) return document.getElementById(firstInvalid[0]).focus();

    button.disabled = true;
    button.textContent = "פותחים...";
    try {
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            signup_business_name: businessName,
            signup_display_name: displayName,
            ...(businessType ? { signup_business_type: businessType } : {}),
          },
          emailRedirectTo: redirectUrl(),
        },
      });
      // An already registered email also lands here without an error, so it is not exposed
      if (error) return showFormMessage(message, errorMessage(error));

      document.getElementById("sent-email").textContent = email;
      form.hidden = true;
      sentCard.hidden = false;
      document.getElementById("resend-button").focus();
    } catch {
      showFormMessage(message, NO_NETWORK);
    } finally {
      button.disabled = false;
      button.textContent = "פתיחת העסק";
    }
  });

  const resendButton = document.getElementById("resend-button");
  const resendNote = document.getElementById("resend-note");
  const resendMessage = document.getElementById("resend-message");

  resendButton.addEventListener("click", async () => {
    resendNote.hidden = true;
    showFormMessage(resendMessage, "");
    resendButton.disabled = true;
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email,
        options: { emailRedirectTo: redirectUrl() },
      });
      if (error) return showFormMessage(resendMessage, errorMessage(error));
      resendNote.innerHTML =
        '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>';
      resendNote.append(document.createTextNode("נשלח שוב"));
      resendNote.hidden = false;
    } catch {
      showFormMessage(resendMessage, NO_NETWORK);
    } finally {
      resendButton.disabled = false;
    }
  });
}
