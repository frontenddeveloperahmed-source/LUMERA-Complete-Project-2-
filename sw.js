/* ============================================================================
   LUMERA — sw.js  (service worker)
   ----------------------------------------------------------------------------
   Makes the app installable and available offline (PWA).
   Registered only over https:// (GitHub Pages) or localhost — silently
   skipped when index.html is opened directly from disk (file://).
   ========================================================================== */

const CACHE_NAME = "lumera-static-v1.0.0";

/* App shell — everything needed to boot with no network. */
const APP_SHELL = [
  "./",
  "./index.html",
  "./style.css",
  "./script.js",
  "./firebase-config.js",
  "./firebase-storage.js",
  "./manifest.json",
  "./logo.svg",
  "./favicon.svg",
  "./favicon-32x32.png",
  "./icon-192.png",
  "./icon-512.png",
  "./apple-touch-icon.png",
  "./lumera-logo.png",
  "./lumera-hero.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  /* Never cache the Firebase SDK or Google Fonts calls — let them hit the
     network directly so the optional integration always uses fresh code. */
  if (url.origin === "https://www.gstatic.com" || url.origin === "https://fonts.googleapis.com" || url.origin === "https://fonts.gstatic.com") {
    return;
  }

  if (url.origin === self.location.origin) {
    /* Same-origin: cache first, then network, then offline fallback. */
    event.respondWith(
      caches.match(req).then(
        (cached) =>
          cached ||
          fetch(req)
            .then((res) => {
              if (res && res.ok && (req.destination !== "" || url.pathname.endsWith(".png") || url.pathname.endsWith(".svg"))) {
                const copy = res.clone();
                caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
              }
              return res;
            })
            .catch(() => {
              if (req.mode === "navigate") return caches.match("./index.html");
              return Response.error();
            })
      )
    );
  }
});
