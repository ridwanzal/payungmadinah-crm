/* Service worker CPM (PWA).
 * - Font, vendor, gambar: cache-first.
 * - CSS: jaringan dulu (berubah tiap rilis), cache hanya saat offline.
 * - Halaman: selalu dari jaringan (data CRM harus segar & per pengguna); jika offline → halaman offline.
 * - POST & /api tidak pernah di-cache.
 */
const VERSI = 'cpm-v4';
const STATIS = ['/offline.html', '/stylesheets/tailwind.css', '/assets/vendor/alpine/alpine.min.js', '/assets/vendor/lucide/lucide.min.js', '/images/launcher/cpm-logo.svg'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSI).then((c) => c.addAll(STATIS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSI).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(() => caches.match('/offline.html')));
    return;
  }
  if (url.pathname.startsWith('/stylesheets/')) {
    e.respondWith(fetch(req).then((res) => {
      if (res.ok) { const salin = res.clone(); caches.open(VERSI).then((c) => c.put(req, salin)); }
      return res;
    }).catch(() => caches.match(req)));
    return;
  }
  if (/^\/(fonts|assets|images)\//.test(url.pathname)) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const salin = res.clone(); caches.open(VERSI).then((c) => c.put(req, salin)); }
      return res;
    })));
  }
});
