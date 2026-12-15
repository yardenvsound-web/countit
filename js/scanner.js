// Barcode scanning with the phone camera (Should 12, ADR-43).
// Android Chrome: the browser's own BarcodeDetector. iPhone Safari (no built-in detector):
// the "barcode-detector" library (ZXing), same interface, loaded only on the first scan.
// The camera permission is asked only when the scan button is pressed, and the camera is
// switched off as soon as a code is read or the window is closed.

const LIBRARY_URL = "https://cdn.jsdelivr.net/npm/barcode-detector@3.2.6/dist/es/ponyfill.js";
const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "itf"];
const SCAN_EVERY_MS = 160; // about 6 checks per second

// Comparable form of a barcode: letters and digits only, upper case, no leading zeros.
// "07290000123456" and "7290000123456" match; a UPC-A matches the same code as EAN-13.
export function barcodeKey(code) {
  return String(code ?? "").replace(/[^0-9a-z]/gi, "").toUpperCase().replace(/^0+/, "");
}

export function canScan() {
  return Boolean(navigator.mediaDevices?.getUserMedia);
}

let detectorPromise;
async function getDetector() {
  detectorPromise ??= (async () => {
    if ("BarcodeDetector" in window) {
      try {
        const supported = await window.BarcodeDetector.getSupportedFormats();
        const formats = FORMATS.filter((f) => supported.includes(f));
        if (formats.includes("ean_13")) return new window.BarcodeDetector({ formats });
      } catch {
        // Fall through to the library
      }
    }
    const { BarcodeDetector } = await import(LIBRARY_URL);
    return new BarcodeDetector({ formats: FORMATS });
  })().catch((error) => {
    detectorPromise = null; // allow a retry after a network error
    throw Object.assign(error ?? new Error("library"), { kind: "offline" });
  });
  return detectorPromise;
}

const MESSAGES = {
  denied: "אין הרשאה למצלמה. כדי לסרוק, אפשרו גישה למצלמה בהגדרות הדפדפן. בינתיים אפשר לחפש בהקלדה.",
  camera: "לא הצלחנו לפתוח את המצלמה. אפשר לחפש בהקלדה.",
  offline: "אין חיבור לאינטרנט. נסו שוב, או חפשו בהקלדה.",
};

// Wires the scan dialog. onResult(code) gets the raw code that was read.
export function setupScanner({ dialog, video, statusEl, messageEl, closeButton, onResult }) {
  let stream = null;
  let timer = null;
  let session = 0; // bumps on every open / close, so a late camera start is switched off
  let last = null; // previous reading: a code counts when read twice in a row

  function stopCamera() {
    clearInterval(timer);
    timer = null;
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
    video.srcObject = null;
    last = null;
  }

  function showMessage(kind) {
    stopCamera();
    dialog.classList.add("has-message");
    statusEl.hidden = true;
    messageEl.querySelector("[data-text]").textContent = MESSAGES[kind] ?? MESSAGES.camera;
    messageEl.hidden = false;
    closeButton.focus();
  }

  async function open() {
    const mine = ++session;
    dialog.classList.remove("has-message");
    messageEl.hidden = true;
    statusEl.hidden = false;
    statusEl.textContent = "פותחים את המצלמה...";
    dialog.showModal();
    closeButton.focus();

    let detector;
    try {
      // Camera first: the permission prompt appears right after the tap
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      if (mine !== session) return stopCamera();
      video.srcObject = stream;
      await video.play().catch(() => {});
      detector = await getDetector();
      if (mine !== session) return stopCamera();
    } catch (error) {
      if (mine !== session) return stopCamera();
      const name = error?.name;
      if (error?.kind === "offline") showMessage("offline");
      else if (name === "NotAllowedError" || name === "SecurityError") showMessage("denied");
      else showMessage("camera");
      return;
    }

    statusEl.textContent = "כוונו את הברקוד למסגרת";
    let busy = false;
    timer = setInterval(async () => {
      if (busy || video.readyState < 2) return;
      busy = true;
      try {
        const codes = await detector.detect(video);
        const code = codes.find((c) => c.rawValue)?.rawValue?.trim();
        if (mine !== session || !code) return;
        if (code === last) {
          session++;
          stopCamera();
          navigator.vibrate?.(80);
          dialog.close();
          onResult(code);
        } else {
          last = code;
        }
      } catch {
        // A frame that could not be read: try the next one
      } finally {
        busy = false;
      }
    }, SCAN_EVERY_MS);
  }

  // Esc, the Android back button and "סגירה" all close the dialog; the camera goes off
  dialog.addEventListener("close", () => {
    session++;
    stopCamera();
  });
  closeButton.addEventListener("click", () => dialog.close());

  return { open };
}
