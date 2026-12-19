/* TwoFrames Firebase Cloud Messaging Service Worker */

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  if (!event.data) return;

  let payload = {};
  try {
    payload = event.data.json();
  } catch {
    payload = { notification: { title: "TwoFrames", body: event.data.text() } };
  }

  const notif = payload.notification || {};
  const data = payload.data || {};
  const fcmOptions = payload.fcmOptions || payload.webpush?.fcmOptions || {};

  const title = notif.title || data.title || "TwoFrames 💕";
  const body = notif.body || data.body || "You have a new update in TwoFrames.";
  const deepLink = fcmOptions.link || data.deepLink || data.link || "/dashboard";
  const tag = data.tag || data.notificationId || "twoframes-notification";

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: notif.icon || "/apple-icon.png",
      badge: "/apple-icon.png",
      tag,
      renotify: false,
      data: {
        deepLink,
        notificationId: data.notificationId || null,
      },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const rawLink = event.notification?.data?.deepLink || "/dashboard";
  let targetUrl = new URL("/dashboard", self.location.origin).href;
  try {
    const parsed = new URL(rawLink, self.location.origin);
    if (
      parsed.origin === self.location.origin &&
      (parsed.protocol === "https:" || parsed.protocol === "http:")
    ) {
      targetUrl = parsed.href;
    }
  } catch {
    targetUrl = new URL("/dashboard", self.location.origin).href;
  }

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if (client.url.startsWith(self.location.origin) && "focus" in client) {
            if ("navigate" in client) {
              client.navigate(targetUrl);
            }
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
      })
  );
});
