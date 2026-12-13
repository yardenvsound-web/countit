// Business logo in the top bar (Should 18).
// Everyone in the business sees it; the owner clicks the square to add or replace it.
// The image is resized in the browser and stored as <business_id>/logo.jpg in the private "logos" bucket.
import { supabase } from "./supabase.js";

const BUCKET = "logos";
const MAX_SIDE = 256; // pixels, enough for a 48px square on sharp screens
const MAX_FILE_BYTES = 15 * 1024 * 1024; // before resizing

const ICON_CAMERA =
  '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';

async function signedLogoUrl(path) {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 60 * 60);
  return error ? null : data.signedUrl;
}

// Short message at the bottom of the screen
export function toast(text) {
  const note = document.createElement("p");
  note.className = "toast";
  note.setAttribute("role", "alert");
  note.textContent = text;
  document.body.append(note);
  setTimeout(() => note.remove(), 4000);
}

// Draws the image on a white square-limited canvas and returns a JPEG blob
async function resizeToJpeg(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff"; // transparent PNG areas become white in JPEG
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Keeps the file input (owner) inside the box when the image replaces the placeholder
function showImage(box, src, alt) {
  const img = document.createElement("img");
  img.className = "topbar-logo__img";
  img.src = src;
  img.alt = alt;
  const input = box.querySelector("input");
  box.replaceChildren(...(input ? [img, input] : [img]));
  box.classList.add("has-logo");
}

// Replaces the placeholder square with the business logo (and, for the owner, an upload button)
export async function setupLogo(placeholder, { profile, business }) {
  const isOwner = profile.role === "owner";
  // Owner: a <label> wrapping a visually hidden file input. Tapping a label opens the
  // picker natively on iPhone and Android, unlike a script click on a hidden input.
  const box = document.createElement(isOwner ? "label" : "div");
  box.className = "logo-placeholder logo-placeholder--small topbar-logo";
  box.textContent = "לוגו";
  let input = null;
  if (isOwner) {
    box.classList.add("topbar-logo--owner");
    box.innerHTML = ICON_CAMERA;
    box.append(document.createTextNode("לוגו"));
    box.title = business.logo_path ? "החלפת הלוגו של העסק" : "הוספת לוגו לעסק";
    input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.id = "logo-input"; // other labels (admin settings) point here too
    input.className = "visually-hidden";
    input.setAttribute("aria-label", box.title);
    box.append(input);
  } else {
    box.setAttribute("aria-hidden", "true");
  }
  placeholder.replaceWith(box);

  if (business.logo_path) {
    const src = await signedLogoUrl(business.logo_path);
    if (src) showImage(box, src, isOwner ? "" : `הלוגו של ${business.name}`);
  }
  if (!isOwner) return;

  input.addEventListener("change", async () => {
    const file = input.files[0];
    input.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast("אפשר להעלות רק קובץ תמונה.");
    if (file.size > MAX_FILE_BYTES) return toast("התמונה גדולה מדי. בחרו תמונה עד 15MB.");

    input.disabled = true;
    box.classList.add("is-uploading");
    try {
      let blob;
      try {
        blob = await resizeToJpeg(file);
      } catch {
        return toast("לא הצלחנו לקרוא את התמונה. נסו תמונה אחרת.");
      }
      const path = `${business.id}/logo.jpg`;
      const { error: uploadError } = await supabase.storage
        .from(BUCKET)
        .upload(path, blob, { upsert: true, contentType: "image/jpeg" });
      if (uploadError) throw uploadError;

      const { error: updateError } = await supabase
        .from("businesses")
        .update({ logo_path: path })
        .eq("id", business.id);
      if (updateError) throw updateError;
      business.logo_path = path;

      const src = await signedLogoUrl(path);
      if (src) showImage(box, src, "");
      box.title = "החלפת הלוגו של העסק";
      input.setAttribute("aria-label", box.title);
      document.dispatchEvent(new Event("countit:logo-saved"));
      toast("הלוגו נשמר");
    } catch {
      toast(navigator.onLine ? "הלוגו לא נשמר. נסו שוב." : "אין חיבור לאינטרנט. הלוגו לא נשמר.");
    } finally {
      input.disabled = false;
      box.classList.remove("is-uploading");
    }
  });
}
