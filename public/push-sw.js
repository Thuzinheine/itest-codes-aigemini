/**
 * Push service worker for closed-app alerts.
 *
 * A page cannot show a notification after the tab is gone, so the notification
 * itself lives here: the Worker pushes a JSON payload, this handler draws it,
 * and a tap focuses an existing tab or opens a new one on the notice list.
 *
 * Deliberately dependency-free and cache-free. It must never intercept
 * navigation or fetch — the app already ships its own bundle and the browser
 * cache, and a stale worker shell is the classic way to break a deploy.
 */

/* Chrome only allows the notification to focus a tab after a tap, so the
 * click handler resolves the target URL at that moment, not at push time. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

/* The icons live under /icons/, not at the site root. A 404 image is not a
 * harmless detail on iOS: Safari rejects the whole notification and the alert
 * silently never appears, so these paths must match public/icons exactly. */
const ICON_URL = "./icons/icon-192.png";
const BADGE_URL = "./icons/icon-192.png";

/* PushMessageData.json()/text() are synchronous, so this must be async:
 * returning the object directly made `.then` throw a TypeError and the whole
 * notification was silently lost. */
async function normalizePayload(raw) {
  if (!raw) return null;
  try {
    return raw.json();
  } catch {
    return { title: "Football Odds Matcher", body: raw.text() };
  }
}

self.addEventListener("push", (event) => {
  if (!event.data) {
    console.warn("[push-sw] push event had no payload");
    return;
  }
  event.waitUntil(
    normalizePayload(event.data)
      .then((data) => {
        if (!data || !data.title) {
          console.warn("[push-sw] payload had no title", data);
          return;
        }
        return self.registration
          .showNotification(data.title, {
            body: data.body || "",
            icon: data.icon || ICON_URL,
            badge: data.badge || BADGE_URL,
            tag: data.tag || "odds-alert",
            renotify: Boolean(data.tag),
            lang: data.lang || "my",
            data: { url: data.url || "./", at: Date.now() },
            vibrate: [90, 60, 90],
          })
          .then(() => console.log("[push-sw] shown", data.tag || ""));
      })
      .catch((err) => {
        /* A malformed payload must not crash the worker; log the reason so a
         * silent phone can be diagnosed from DevTools or chrome://inspect. */
        console.error(
          "[push-sw] showNotification failed:",
          err && err.message ? err.message : String(err)
        );
      })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || "./";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ("focus" in client) {
          client.postMessage({ type: "push-open", url: target });
          return client.focus();
        }
      }
      return self.clients.openWindow(target);
    })
  );
});
