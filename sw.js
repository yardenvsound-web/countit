// Minimal service worker: exists only so phones offer "install app" (PWA).
// It caches nothing on purpose (ADR-44): every request goes to the network,
// so users always get the latest version after a deploy.

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  // Pass-through: same as having no service worker, but keeps the app installable.
  // Other sites (Supabase, CDN, fonts) are left to the browser untouched.
  if (event.request.method !== "GET") return;
  if (new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith(fetch(event.request));
});
