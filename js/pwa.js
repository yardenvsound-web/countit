// Install-on-phone support (PWA, Should 29).
// Android: the browser's own install prompt. iPhone: a short how-to dialog,
// because Apple allows no install button. Nothing is shown once installed.

const ICON_SHARE =
  '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M6 11H5v10h14V11h-1"/></svg>';

let deferredPrompt = null;
let installed = false;
const listeners = new Set();

function notify() {
  for (const listener of listeners) listener(canOfferInstall());
}

export function isInstalled() {
  return (
    installed ||
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true
  );
}

export function isIos() {
  const ua = navigator.userAgent;
  // iPadOS reports itself as a Mac, so also check for touch.
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

// "android" (browser prompt ready), "ios" (how-to dialog), or "" (nothing to offer).
export function canOfferInstall() {
  if (isInstalled()) return "";
  if (deferredPrompt) return "android";
  if (isIos()) return "ios";
  return "";
}

// Calls back now and whenever the answer changes.
export function onInstallChange(callback) {
  listeners.add(callback);
  callback(canOfferInstall());
}

export async function startInstall() {
  if (deferredPrompt) {
    const prompt = deferredPrompt;
    deferredPrompt = null;
    prompt.prompt();
    await prompt.userChoice.catch(() => null);
    notify();
    return;
  }
  if (isIos()) openIosDialog();
}

function openIosDialog() {
  let dialog = document.getElementById("install-dialog");
  if (!dialog) {
    dialog = document.createElement("dialog");
    dialog.className = "dialog install-dialog";
    dialog.id = "install-dialog";
    dialog.setAttribute("aria-labelledby", "install-dialog-title");
    dialog.innerHTML = `
      <h2 id="install-dialog-title">התקנת Countit על האייפון</h2>
      <ol class="install-steps">
        <li>לחצו על כפתור השיתוף <span class="install-steps__icon">${ICON_SHARE}</span>
          (בתחתית המסך או ליד שורת הכתובת).</li>
        <li>גללו ובחרו <strong>"הוספה למסך הבית"</strong>.</li>
        <li>לחצו <strong>"הוספה"</strong>. האייקון של Countit יופיע במסך הבית.</li>
      </ol>
      <p class="text-small install-note">בפעם הראשונה שפותחים מהאייקון צריך להיכנס שוב עם שם המשתמש והסיסמה.</p>
      <button type="button" class="btn btn-primary" id="install-dialog-close">הבנתי</button>`;
    dialog.querySelector("#install-dialog-close").addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
    document.body.append(dialog);
  }
  dialog.showModal();
}

// Called once per page: registers the service worker and listens for install events.
let started = false;
export function initPwa() {
  if (started) return;
  started = true;

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(() => {
      // Not fatal: the site works the same without it, only install is unavailable.
    });
  }

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event;
    notify();
  });

  window.addEventListener("appinstalled", () => {
    installed = true;
    deferredPrompt = null;
    notify();
  });
}
