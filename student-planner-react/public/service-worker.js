// The build replaces these two values (see vite.config.js): a version and every file the app needs.
const VERSION = "development";
const APP_FILES = [];

const CACHE_NAME = `student-planner-shell-${VERSION}`;
const APP_SHELL = ["/index.html", "/manifest.webmanifest", ...APP_FILES];

self.addEventListener("install", (event) => {
  // "reload" skips the browser's own cache, which could still hold the previous version.
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL.map((url) => new Request(url, { cache: "reload" })))),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith("student-planner-shell-") && key !== CACHE_NAME)
          .map((key) => caches.delete(key)),
      ))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  // API replies are never stored here. The app saves its own copies and removes them at sign-out.
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => (await caches.match("/index.html", { ignoreVary: true })) || Response.error()),
    );
    return;
  }
  // File names change with their content, so a match is right whatever "Vary" header it was sent with.
  event.respondWith(caches.match(request, { ignoreVary: true }).then((cached) => cached || fetch(request)));
});
