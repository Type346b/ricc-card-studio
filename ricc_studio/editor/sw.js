/* RICC Studio PWA shell.
   The app itself is served by the local Python server; do not cache API/data. */
self.addEventListener("install", function (event) {
  self.skipWaiting();
});

self.addEventListener("activate", function (event) {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", function () {
  // Network-only. The local server remains the source of truth.
});
