// Tylko powiadomienia. Niczego nie zapisujemy w pamięci podręcznej, żeby prywatne treści nie zostawały na urządzeniu.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("push", (e) => {
  const { title, body, url } = e.data ? e.data.json() : { title: "Luna", body: "Mam dla Ciebie krótką wiadomość.", url: "/" };
  e.waitUntil(self.registration.showNotification(title, { body, icon: "/logo-512.png", tag: "luna", lang: "pl", data: { url } }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  // Powiadomienie otwiera tylko Lunę, nigdy innej strony.
  const to = new URL(e.notification.data?.url ?? "/", self.location.origin), url = to.origin === self.location.origin ? to.href : self.location.origin;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (all) => {
    if (!all[0]) return self.clients.openWindow(url);
    await all[0].focus();
    all[0].postMessage({ go: new URL(url).hash });
  }));
});
