// Balance — служебный файл (service worker): приложение открывается с устройства сразу, даже без сети,
// а новая версия скачивается в фоне и включается, когда приложение свернули или открыли заново.
// - Каждая версия — своя копия файлов (bal-<метка>). Метку сюда и в index.html ставит tools/stamp.py, она одна и та же.
// - Новая копия принимается только целиком и только если страница в ней — той же версии: сразу после выкладки серверы
//   несколько минут отдают то новые файлы, то прежние. Не сошлось — работает прежняя копия, попробуем в следующий раз.
// - Копию на устройстве стёрли (целиком или частично) — при открытии с интернетом она докачивается сама (repair).
// - Когда новая версия включена, странице об этом говорит событие controllerchange (src/js/95-boot.js).
const BUILD = '2026-12-24·66ac67d2';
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
// Каких-то файлов своей версии на устройстве нет — докачиваем. Сначала страница: если на сайте уже другая версия,
// load остановится на сверке меток и ничего не запишет. Нет связи — попробуем при следующем открытии.
let repairing = null;
async function repair() {
  const cache = await caches.open(CACHE);
  const have = await Promise.all(FILES.map((f) => cache.match(f)));
  const lost = FILES.filter((f, i) => !have[i]);
  if (!lost.length) return;
  await load(cache, './');
  await Promise.all(lost.filter((f) => f !== './').map((f) => load(cache, f)));
}
self.addEventListener('install', (e) => e.waitUntil(install()));
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('bal-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// страница спрашивает, какая версия лежит на устройстве
self.addEventListener('message', (e) => { if (e.data === 'build' && e.ports[0]) e.ports[0].postMessage(BUILD); });

const fromCache = (name, req) => caches.open(CACHE).then((c) => c.match(name)).catch(() => null).then((r) => r || fetch(req));
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || url.searchParams.has('upd')) return; // ?upd= — проверка обновления из версий до 7-й
  if (req.mode === 'navigate') {
    if (!/\/(index\.html)?$/.test(url.pathname)) return; // другой файл, открытый прямо по адресу, — из сети
    const answer = fromCache('./', req);
    e.respondWith(answer);
    // сначала отдаём страницу, потом проверяем, цела ли копия, — открытие не ждёт
    e.waitUntil(answer.catch(() => {}).then(() => (repairing = repairing || repair().catch(() => {}).then(() => { repairing = null; }))));
    return;
  }
  const name = url.pathname.split('/').pop();
  if (FILES.includes(name)) e.respondWith(fromCache(name, req));
});
