self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (e) => {
  const { judul, teks, alamat } = e.data.json();
  e.waitUntil(
    self.registration.showNotification(judul, {
      body: teks,
      icon: "/ikon-192.png",
      badge: "/lencana.png",
      tag: alamat,
      renotify: true,
      data: { alamat },
    }),
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const tujuan = new URL(e.notification.data.alamat, self.location.origin).href;
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (jendela) => {
      const terbuka = jendela.find((j) => new URL(j.url).pathname.startsWith("/dashboard"));
      if (!terbuka) return self.clients.openWindow(tujuan);
      await terbuka.focus();
      return terbuka.navigate(tujuan);
    }),
  );
});
