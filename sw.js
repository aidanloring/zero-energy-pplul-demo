const CACHE = 'zero-energy-pplul-v1';
const ASSETS = ['./', './index.html', './styles.css', './app.js', './system.js', './manifest.json',
  './fonts/BebasNeue-Regular.ttf', './icons/icon-192.png', './icons/icon-512.png',
  './icons/apple-touch-icon.png', './icons/favicon-32.png', './vendor/html5-qrcode.min.js', './art/core-power-26.jpg',
  './class-icons.js', './anim.js', './anim.css', './build.js', './xpui.js', './xp.css', './photos.js', './photos.css'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('zero-energy-pplul') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const nav = req.mode === 'navigate';
  e.respondWith(caches.open(CACHE).then(async cache => {
    const hit = await cache.match(nav ? './index.html' : req, { ignoreSearch: nav });
    const net = fetch(req).then(r => { if (r.ok && !nav) cache.put(req, r.clone()); if (r.ok && nav) cache.put('./index.html', r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
