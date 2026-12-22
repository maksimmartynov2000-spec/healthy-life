// Balance — служебный файл (service worker): открытие без интернета.
// Страница — из сети (свежая версия), без сети или за 4 секунды не ответила — из сохранённой копии.
// Значки, manifest и кадры 3D-Луни — из копии. Проверка обновления (?upd=) сюда не попадает.
const CACHE = 'bal-v3';
const FILES = ['./', 'manifest.webmanifest', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'luna-jump.webp', 'luna-wave.webp', 'luna-hop.webp', 'luna-sleep.webp', 'luna-hug.webp'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('bal-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// страница приложения — корень сайта; другой файл, открытый прямо по адресу, её копию подменять не должен
const isApp = (url) => /\/(index\.html)?$/.test(url.pathname);
function fromNetwork(req) {
  return fetch(req).then((r) => {
    if (r.ok && r.type === 'basic' && isApp(new URL(req.url))) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put('./', copy)); }
    return r;
  });
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (url.searchParams.has('upd')) return;
  if (req.mode === 'navigate') {
    const net = fromNetwork(req);
    e.respondWith(new Promise((resolve) => {
      let done = false;
      const fallback = () => caches.match('./').then((c) => { if (c && !done) { done = true; resolve(c); } });
      const t = setTimeout(fallback, 4000);
      net.then((r) => { clearTimeout(t); if (!done) { done = true; resolve(r); } })
        .catch(() => { clearTimeout(t); caches.match('./').then((c) => { if (!done) { done = true; resolve(c || Response.error()); } }); });
    }));
    return;
  }
  const name = url.pathname.split('/').pop();
  if (FILES.includes(name)) e.respondWith(caches.match(name).then((c) => c || fetch(req)));
});
