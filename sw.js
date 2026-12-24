// Balance — служебный файл (service worker): приложение открывается с устройства сразу, даже без сети,
// а новая версия скачивается в фоне и включается, когда приложение свернули или открыли заново.
// - Каждая версия — своя копия файлов (bal-<метка>). Метку сюда и в index.html ставит tools/stamp.py, она одна и та же.
// - Новая копия принимается только целиком и только если страница в ней — той же версии: сразу после выкладки серверы
//   несколько минут отдают то новые файлы, то прежние. Не сошлось — работает прежняя копия, попробуем в следующий раз.
// - Когда новая версия включена, странице об этом говорит событие controllerchange (src/js/95-boot.js).
const BUILD = '2026-12-24·18f08e13';
const CACHE = 'bal-' + BUILD;
const FILES = ['./', 'manifest.webmanifest', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'];

async function load(cache, name) {
  // метка в адресе — чтобы не получить прежний файл из кэша браузера или GitHub Pages
  const r = await fetch(new Request(name + '?v=' + encodeURIComponent(BUILD), { cache: 'reload' }));
  if (!r.ok) throw new Error(name + ': ' + r.status);
  if (name === './') {
    const text = await r.clone().text();
    if (!text.includes('<meta name="app-build" content="' + BUILD + '">')) throw new Error('страница другой версии');
  }
  await cache.put(name, r);
}
async function install() {
  try {
    const cache = await caches.open(CACHE);
    await Promise.all(FILES.map((f) => load(cache, f)));
  } catch (e) {
    await caches.delete(CACHE);
    throw e;
  }
  await self.skipWaiting();
}
self.addEventListener('install', (e) => e.waitUntil(install()));
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('bal-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// страница спрашивает, какая версия лежит на устройстве
self.addEventListener('message', (e) => { if (e.data === 'build' && e.ports[0]) e.ports[0].postMessage(BUILD); });

const fromCache = (name, req) => caches.open(CACHE).then((c) => c.match(name)).then((r) => r || fetch(req));
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || url.searchParams.has('upd')) return; // ?upd= — проверка обновления из версий до 7-й
  if (req.mode === 'navigate') {
    if (/\/(index\.html)?$/.test(url.pathname)) e.respondWith(fromCache('./', req)); // другой файл, открытый прямо по адресу, — из сети
    return;
  }
  const name = url.pathname.split('/').pop();
  if (FILES.includes(name)) e.respondWith(fromCache(name, req));
});
