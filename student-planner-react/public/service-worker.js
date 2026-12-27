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

self.addEventListener("push", (event) => {
  // Browsers require a visible notification for every push, so there is a fallback text.
  let message = {};
  try {
    message = event.data?.json() ?? {};
  } catch {
    // Keep the fallback.
  }
  event.waitUntil(self.registration.showNotification(message.title || "Student Planner", {
    body: message.body || "Open your planner to see what is due.",
    icon: "/icons/app-icon-192.png",
    badge: "/icons/notification-badge.png",
    tag: message.tag,
    data: { url: message.url || "/app" },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/app", self.location.origin);
  if (url.origin !== self.location.origin) return;
  event.waitUntil((async () => {
    const [openWindow] = await self.clients.matchAll({ type: "window" });
    if (!openWindow) return self.clients.openWindow(url.href);
    try {
      await openWindow.navigate(url.href);
      return await openWindow.focus();
    } catch {
      return self.clients.openWindow(url.href); // The browser did not allow reusing that window.
    }
  })());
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
