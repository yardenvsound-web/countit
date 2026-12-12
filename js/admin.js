// Business admin screen (owner only): welcome card after self sign-up, and "start a new count".
// Employees, prices, blocking, summary, name and import come in Milestones 6-9.
import { supabase, siteBaseUrl } from "./supabase.js";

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
    const when = new Date(count.started_at).toLocaleString("he-IL", {
      day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit",
    });
    note.innerHTML = ICON_CHECK;
    note.append(document.createTextNode(`התחילה ספירה חדשה (${when})`));
    note.hidden = false;
    dialog.close();
  });
}

export function initAdminPage(session) {
  initWelcomeCard(session);
  initNewCount(session);
}
