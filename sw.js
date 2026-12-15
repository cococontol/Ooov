/* YTTA Player - Service Worker (notifikasi + cache offline ringan) */
const CACHE = 'ytta-v5';
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(['./', './index.html']).catch(() => {})).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
/* network-first: selalu ambil versi terbaru, cache hanya cadangan saat offline */
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== location.origin) return;
  e.respondWith(
    fetch(r).then(res => {
      if (res && res.ok) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(r, cp)).catch(() => {}); }
      return res;
    }).catch(() => caches.match(r).then(m => m || caches.match('./index.html')))
  );
});

/* Desain notifikasi seragam: judul tebal, isi ringkas, tombol aksi, getar halus, tidak menumpuk (tag) */
function designNotif(title, o) {
  o = o || {};
  const url = (o.data && o.data.url) || './index.html';
  const play = /#play=/.test(url);
  return self.registration.showNotification(String(title || 'YTTA Player'), Object.assign({
    body: '',
    icon: o.icon || undefined,
    badge: o.badge || undefined,
    tag: 'ytta-' + Date.now(),
    renotify: true,
    timestamp: Date.now(),
    lang: 'id',
    dir: 'ltr',
    vibrate: [120, 60, 120],
    actions: [{ action: 'open', title: play ? '▶ Putar' : 'Buka YTTA' }, { action: 'dismiss', title: 'Tutup' }]
  }, o, { data: Object.assign({ url: url }, o.data || {}) }));
}
/* notifikasi dari server push (opsional) tampil dengan desain yang sama */
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { title: 'YTTA Player', body: e.data ? e.data.text() : '' }; }
  e.waitUntil(designNotif(d.title, { body: d.body, tag: d.tag, data: { url: d.url } }));
});
/* klik notifikasi: "Tutup" hanya menutup; selain itu buka / fokuskan aplikasi lalu kirim alamat #play=... */
self.addEventListener('notificationclick', e => {
  e.notification.close();
  if (e.action === 'dismiss') return;
  const url = (e.notification.data && e.notification.data.url) || './index.html';
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      for (const c of list) {
        if ('focus' in c) { c.postMessage({ type: 'ytta-open', url: url }); return c.focus(); }
      }
      return self.clients.openWindow(new URL(url, self.registration.scope).href);
    })
  );
});
