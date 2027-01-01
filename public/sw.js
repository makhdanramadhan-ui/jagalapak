self.addEventListener("install", (e) => e.waitUntil(self.skipWaiting()));
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

// Abaikan juga isi dan tautan dari push lama yang masih mengantre.
self.addEventListener("push", (e) => {
  e.waitUntil(self.registration.showNotification("Kuelola", {
    body: "Ada kabar baru di dashboard.",
    icon: "/ikon-192.png",
    badge: "/lencana.png",
    tag: "kabar-kuelola",
  }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.openWindow(new URL("/dashboard/notifikasi", self.location.origin).href));
});
