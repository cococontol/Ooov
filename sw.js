/* YTTA Player - Service Worker
   // PWA + Notif hanya jalan jika dibuka lewat https://, bukan file://
   // Notif PWA ini hanya bisa kirim dari HP sendiri ke HP sendiri (pengingat, lirik ketemu, lanjut nonton).
   // Untuk kirim notif dari HP kamu ke HP orang lain, butuh Firebase Cloud Messaging (server),
   // dan itu di luar scope 1 file HTML ini. */
var VER = 'ytta-v1.0.0'; // naikkan angka ini tiap rilis agar cache lama dibuang
var SHELL = ['./', './index.html'];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(VER).then(function (c) {
      return Promise.all(SHELL.map(function (u) { return c.add(new Request(u, { cache: 'reload' })).catch(function () {}); }));
    }).then(function () { return self.skipWaiting(); }) // versi baru langsung aktif
  );
});
self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (ks) {
      return Promise.all(ks.filter(function (k) { return k !== VER; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});
self.addEventListener('message', function (e) { if (e.data === 'SKIP_WAITING') self.skipWaiting(); });

self.addEventListener('fetch', function (e) {
  var r = e.request;
  if (r.method !== 'GET') return;
  var u = new URL(r.url);
  if (u.origin !== location.origin) return; // YouTube / Spotify / LRCLIB selalu lewat jaringan (butuh internet)
  if (r.mode === 'navigate' || /\.html$/.test(u.pathname) || /\/$/.test(u.pathname)) {
    // Halaman utama: jaringan dulu (supaya update otomatis), cadangan dari cache saat offline
    e.respondWith(
      fetch(r).then(function (res) {
        var copy = res.clone();
        caches.open(VER).then(function (c) { c.put('./index.html', copy); });
        return res;
      }).catch(function () {
        return caches.match('./index.html').then(function (x) { return x || caches.match('./'); });
      })
    );
    return;
  }
  // File statis lain: pakai cache, perbarui diam-diam
  e.respondWith(
    caches.match(r).then(function (hit) {
      var net = fetch(r).then(function (res) {
        if (res && res.ok) { var copy = res.clone(); caches.open(VER).then(function (c) { c.put(r, copy); }); }
        return res;
      }).catch(function () { return hit; });
      return hit || net;
    })
  );
});

// Notifikasi push (dipakai jika suatu saat ada server push) - juga dasar untuk notif lokal
self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'YTTA Player', {
    body: d.body || '', icon: d.icon, badge: d.icon,
    vibrate: [200, 100, 200], tag: d.tag || 'ytta', data: { url: d.url || './index.html' }
  }));
});
// Klik notifikasi -> buka / fokus aplikasi dan arahkan ke lagu / video yang sesuai
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var target = new URL((e.notification.data && e.notification.data.url) || './index.html', self.registration.scope).href;
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
      for (var i = 0; i < list.length; i++) {
        if (list[i].url.indexOf(self.registration.scope) === 0) {
          list[i].postMessage({ type: 'ytta-open', url: target });
          return list[i].focus();
        }
      }
      return self.clients.openWindow(target);
    })
  );
});
