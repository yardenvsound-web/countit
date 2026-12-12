// Business admin screen (owner only). Milestone 4: welcome card after self sign-up.
// Employees, new count, prices, blocking, summary, name/logo and import come in Milestones 5-8.
import { siteBaseUrl } from "./supabase.js";

const ICON_CHECK =
  '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>';

export function employeeLoginUrl(slug) {
  return `${siteBaseUrl()}index.html?b=${encodeURIComponent(slug)}`;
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

  let noteTimer;
  function showCopied() {
    note.innerHTML = ICON_CHECK;
    note.append(document.createTextNode("הועתק"));
    note.hidden = false;
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => (note.hidden = true), 3000);
  }

  copyButton.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(linkInput.value);
      return showCopied();
    } catch {
      // Clipboard API blocked: select the text, try the older copy command,
      // and if that fails too the selected text can be copied by hand
      linkInput.focus();
      linkInput.select();
      if (document.execCommand?.("copy")) showCopied();
    }
  });

  document.getElementById("welcome-close").addEventListener("click", () => {
    card.hidden = true;
  });
}

export function initAdminPage(session) {
  initWelcomeCard(session);
}
