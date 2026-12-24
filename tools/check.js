// Проверка приложения в настоящем браузере (Chromium, Playwright).
//   node tools/check.js              — всё подряд (около 12 минут)
//   node tools/check.js cal night    — только эти части; части можно запускать одновременно, у каждой свои папки
//   node tools/check.js view size=i12pm,i15 — вид только на этих экранах; quick — iPhone 12 Pro Max и iPad mini лёжа
// Части: view — все экраны и окна на 11 размерах (нет прокрутки вбок, ничего за краем, кнопки не меньше 44 px, поля
//   не мельче 16 px, текст не мельче 12 px и не обрезан, окно целиком на экране);
//   scenes — сценарии касаниями, их тоже можно по одному: day, swipe, night, cal, set, copy, streak, reduced, desk,
//   rotate, midnight, many; edges — редкие случаи; zef — Мелли в 3D (WebGL настоящий, рисует процессор);
//   moves — все её движения до одного, react — ответы на заметку, факторы, касания и время суток;
//   sview — последний кадр всех сцен заставки на всех экранах (size= тоже годится), splash — заставка по секундам
//   (отдельно от тяжёлых частей: в ней важно время); cloud — копия в облаке; upd — обновление в фоне и работа без интернета.
// GitHub подменён хранилищем в памяти; без подмены любой запрос к нему — ошибка: без ключа приложение в сеть не ходит.
// Во всех частях, кроме zef, moves и react, 3D выключено (window.__noGl): вместо Мелли — её картинка, так быстрее.
// Скриншоты — в .work/check-<часть>/ (в git не попадают): посмотреть их глазами.
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const demo = require('./demo.js');

const QUICK = process.argv.includes('quick');
const ROOT = path.resolve(__dirname, '..');
const ONLY = process.argv.slice(2).filter((a) => a !== 'quick' && !a.startsWith('size='));
const SIZE = (process.argv.find((a) => a.startsWith('size=')) || '').slice(5).split(',').filter(Boolean); // size=i12pm,mini — только эти экраны
const PART = ONLY.concat(SIZE.slice(0, 1)).map((x) => '-' + x).join(''); // у части проверки свои папки: части можно запускать одновременно
const WORK = path.join(ROOT, '.work', 'check' + PART);
fs.rmSync(WORK, { recursive: true, force: true });
fs.mkdirSync(WORK, { recursive: true });
const SITE = path.join(ROOT, '.work', 'site' + PART);
fs.rmSync(SITE, { recursive: true, force: true });
fs.mkdirSync(SITE, { recursive: true });
const SRC = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const SW = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
for (const f of ['manifest.webmanifest', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png']) fs.copyFileSync(path.join(ROOT, f), path.join(SITE, f));
// копия сайта: в ней меняем метку и номер версии, чтобы изобразить «вышла новая версия»
const putPage = (build, ver) => fs.writeFileSync(path.join(SITE, 'index.html'),
  SRC.replace(/(name="app-build" content=")[^"]*/, '$1' + build).replace(/(name="app-version" content=")[^"]*/, '$1' + (ver || 1)));
const putSw = (build) => fs.writeFileSync(path.join(SITE, 'sw.js'), SW.replace(/^const BUILD = '[^']*';$/m, "const BUILD = '" + build + "';"));
const put = (build, ver) => { putPage(build, ver); putSw(build); };
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', webmanifest: 'application/manifest+json', png: 'image/png', webp: 'image/webp' };
const hits = []; // что просили у сайта
const server = http.createServer((req, res) => {
  hits.push(req.url);
  const p = path.join(SITE, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!p.startsWith(SITE) || !fs.existsSync(p)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[p.split('.').pop()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  res.end(fs.readFileSync(p));
});

let fails = 0, passed = 0;
const failed = [];
function ok(cond, what, more) {
  if (cond) { passed++; return true; }
  fails++; failed.push(what);
  console.log('  ✗ ' + what + (more ? ' — ' + more : ''));
  return false;
}
const eq = (a, b, what) => ok(JSON.stringify(a) === JSON.stringify(b), what, 'получили ' + JSON.stringify(a) + ', ждали ' + JSON.stringify(b));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// «сегодня» в проверках — воскресенье 20 декабря 2026, 14:00 по Бали
const TZ = 'Asia/Makassar';
const at = (s) => new Date(s + '+08:00').getTime();
const NOW = at('2026-12-20T14:00:00');
const TODAY = '2026-12-20', YDAY = '2026-12-19';

const SIZES = [
  ['i12pm', 428, 926], ['i15', 393, 852], ['small', 320, 568], ['android', 360, 640],
  ['mini', 744, 1133], ['miniL', 1133, 744], ['pro11', 834, 1194], ['pro11L', 1194, 834],
  ['air13', 1470, 956, 'mouse'], ['air15', 1710, 1112, 'mouse'], ['i12pmL', 926, 428],
].filter((s) => (SIZE.length ? SIZE.includes(s[0]) : !QUICK || s[0] === 'i12pm' || s[0] === 'miniL'));
const PHONE = [428, 926];

let browser, browserGl, URL0;

const allErrs = [];
// открыть приложение: o = {doc, started, now, reduced, mouse, sw, keys: {ключ: значение}, tag}
// видеокарта-заглушка «как на телефоне»: программа собирается link мс, первый рисунок каждой программой и в каждом
// состоянии — ещё first мс, любой кадр — draw мс (ждём его в readPixels). Что и когда нарисовано впервые — в __gl.first
function slowGl(o) {
  const busy = (ms) => { const t = performance.now(); while (performance.now() - t < ms); };
  const seen = new Set(), G = window.__gl = { first: [], frames: 0, clears: 0 };
  let id = 1, prog = 0, mask = '';
  const fns = {
    createShader: () => ({}), createProgram: () => ({ id: id++ }), createBuffer: () => ({}), createVertexArray: () => ({ id: id++ }), getShaderInfoLog: () => '', getProgramInfoLog: () => '',
    isContextLost: () => false, getExtension: () => null, getError: () => 0, getUniformLocation: (p, k) => ({ k }),
    getProgramParameter(p) { if (!p.ok) { p.ok = 1; busy(o.link || 0); } return true; },
    useProgram(p) { prog = p && p.id; }, colorMask(a) { mask = a ? 1 : 0; }, clear() { G.clears++; },
    draw() { const k = prog + ':' + mask; if (!seen.has(k)) { seen.add(k); G.first.push(performance.now()); busy(o.first || 0); } },
    drawElements() { fns.draw(); }, drawArrays() { fns.draw(); }, readPixels() { busy(o.draw || 0); },
  };
  const gl = new Proxy(fns, { get: (t, k) => (k in t ? t[k] : typeof k === 'string' && /^[A-Z_0-9]+$/.test(k) ? k.length * 7 + k.charCodeAt(0) : () => ({})) });
  const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (k, ...a) { return k === 'webgl2' ? gl : get.call(this, k, ...a); };
}

async function open(size, o) {
  o = o || {};
  const [w, h] = size;
  if (o.gl && !browserGl) browserGl = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await (o.gl ? browserGl : browser).newContext({
    viewport: { width: w, height: h }, deviceScaleFactor: o.dpr || 1, hasTouch: !o.mouse, isMobile: !o.mouse && w < 1200,
    userAgent: o.ua || undefined, colorScheme: o.scheme || 'dark', reducedMotion: o.reduced ? 'reduce' : 'no-preference', timezoneId: TZ, locale: 'ru-RU', acceptDownloads: true,
  });
  // GitHub в проверках подменён (o.gh — ghMock()); без подмены любой запрос туда — ошибка: приложение без ключа в сеть не ходит
  await ctx.route('https://api.github.com/**', (route) => (o.gh ? o.gh.handle(route) : (allErrs.push((o.tag || '') + ' лишний запрос к GitHub: ' + route.request().url()), route.abort())));
  const page = await ctx.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', (e) => allErrs.push((o.tag || '') + ' ' + String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_INTERNET_DISCONNECTED|CONTEXT_LOST_WEBGL/.test(m.text())) allErrs.push((o.tag || '') + ' ' + m.text()); });
  await page.addInitScript((a) => {
    window.__now = a.now;
    if (!a.sw) window.__noSw = true;
    if (!a.gl && !a.fake) window.__noGl = true; else window.__zefKeep = true;
    if (a.gl) window.__noFit = true; // рисует процессор — подбор числа точек под телефон тут ни к чему
    if (!a.splash) window.__noSplash = true;
    if (!localStorage.getItem('chk:seeded')) {
      localStorage.setItem('chk:seeded', '1');
      if (a.doc) localStorage.setItem('bal:doc', JSON.stringify(a.doc));
      if (a.started) localStorage.setItem('bal:started', '1');
      for (const k of Object.keys(a.keys || {})) localStorage.setItem('bal:' + k, JSON.stringify(a.keys[k]));
    }
  }, { now: o.now === undefined ? NOW : o.now, sw: !!o.sw, gl: !!o.gl, fake: !!o.fake, splash: !!o.splash, doc: o.doc || null, started: o.started !== false && (o.started || !!o.doc), keys: o.keys || null });
  if (o.fake) { await page.addInitScript(slowGl, o.fake); await page.addInitScript(o.probe || (() => {})); }
  await page.goto(o.url || URL0);
  await page.waitForTimeout(250);
  const cdp = o.mouse ? null : await ctx.newCDPSession(page);
  const T = {
    ctx, page, w, h, mouse: !!o.mouse,
    doc: () => page.evaluate(() => JSON.parse(localStorage.getItem('bal:doc') || 'null')),
    day: async (d) => { const doc = await T.doc(); return (doc && doc.days[d]) || { food: 0, sport: 0, rest: 0, f: {}, note: '' }; },
    box: async (sel, n) => {
      const loc = page.locator(sel).nth(n || 0);
      // если элемент за экраном или под меню — прокрутить его в середину
      await loc.evaluate((el) => {
        const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
        const hit = y > 0 && y < window.innerHeight ? document.elementFromPoint(x, y) : null;
        if (!hit || !(el.contains(hit) || hit.contains(el))) { el.scrollIntoView({ block: 'center' }); return true; }
        return false;
      }).then((moved) => moved && page.waitForTimeout(140)); // сразу после прокрутки касание шкалы — это остановка прокрутки, а не оценка
      // дождаться, пока элемент встанет на место (окно выезжает, экран доезжает)
      let b = await loc.boundingBox();
      for (let i = 0; i < 25; i++) {
        await page.waitForTimeout(45);
        const c = await loc.boundingBox();
        if (b && c && Math.abs(b.x - c.x) < 0.5 && Math.abs(b.y - c.y) < 0.5) { b = c; break; }
        b = c;
      }
      if (!b) throw new Error('нет на экране: ' + sel);
      return { x: b.x + b.width / 2, y: b.y + b.height / 2, b };
    },
    tap: async (sel, n) => { const c = await T.box(sel, n); if (T.mouse) await page.mouse.click(c.x, c.y); else await page.touchscreen.tap(c.x, c.y); await page.waitForTimeout(60); },
    touch: (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' || type === 'touchCancel' ? [] : [{ x: Math.round(x), y: Math.round(y), id: 1 }] }),
    // провести пальцем от (x1, y1) до (x2, y2)
    swipe: async (x1, y1, x2, y2, steps) => {
      steps = steps || 6;
      await T.touch('touchStart', x1, y1);
      for (let i = 1; i <= steps; i++) { await T.touch('touchMove', x1 + (x2 - x1) * i / steps, y1 + (y2 - y1) * i / steps); await page.waitForTimeout(16); }
      await T.touch('touchEnd');
    },
    // листнуть день: палец идёт по сцене с Мелли (dir 1 — следующий день, −1 — предыдущий)
    flick: async (dir, steps) => {
      const b = await page.locator('#tswipe .scene').boundingBox(), y = b.y + b.height / 2, x1 = w * (dir > 0 ? 0.78 : 0.28), x2 = w * (dir > 0 ? 0.25 : 0.8);
      await T.swipe(x1, y, x2, y + 4, steps);
    },
    rate: async (k, v) => { await T.tap('#rate-' + k + ' .pl', v - 1); },
    say: () => page.evaluate(() => { const p = document.querySelector('#tswipe #say'); return p ? p.textContent.replace(/[\u00A0\u2060]/g, (c) => (c === '\u00A0' ? ' ' : '')) : ''; }),
    text: async (sel) => ((await page.textContent(sel)) || '').replace(/\u2060/g, '').replace(/\u00A0/g, ' ').trim(),
    shown: () => page.evaluate(() => window.__app.day()),
    shot: (name) => page.screenshot({ path: path.join(WORK, name + '.png') }),
    close: () => ctx.close(),
  };
  return T;
}

// ---------- подмена GitHub: закрытое хранилище копий в памяти ----------
const GH_REPO = '/repos/maksimmartynov2000-spec/balance-data';
const KEY = (ch) => 'github_pat_' + String(ch).repeat(22) + '_' + String(ch).repeat(40); // вымышленные ключи
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const IPAD_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';
function ghMock() {
  const M = {
    files: {}, n: 0, log: [], auths: new Set(), stray: [], messages: [],
    good: new Set([KEY('A')]), norepo: new Set([KEY('N')]), net: true, conflict: 0, down: false,
    puts: () => M.log.filter((l) => l.startsWith('PUT')).length,
    put: (name, obj) => { M.files[name] = { text: JSON.stringify(obj), sha: 'sha' + (++M.n) }; },
    json: (name) => JSON.parse(M.files[name].text),
    names: () => Object.keys(M.files).sort(),
    handle: async (route) => {
      const req = route.request(), u = new URL(req.url()), m = req.method();
      const H = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS' };
      if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: H });
      M.log.push(m + ' ' + u.pathname);
      if (!M.net) return route.abort('internetdisconnected');
      const send = (status, body, type) => route.fulfill({ status, headers: Object.assign({ 'Content-Type': type || 'application/json' }, H), body: typeof body === 'string' ? body : JSON.stringify(body || {}) });
      const auth = (req.headers().authorization || '').replace(/^Bearer /, '');
      M.auths.add(auth);
      if (!u.pathname.startsWith(GH_REPO)) { M.stray.push(m + ' ' + u.pathname); return send(404, { message: 'Not Found' }); }
      if (M.down) return send(500, { message: 'Server Error' });
      if (M.limit) return route.fulfill({ status: 403, headers: Object.assign({ 'Content-Type': 'application/json', 'Access-Control-Expose-Headers': 'X-RateLimit-Remaining, Retry-After', 'X-RateLimit-Remaining': '0' }, H), body: '{"message":"API rate limit exceeded"}' });
      if (!M.good.has(auth) && !M.norepo.has(auth)) return send(401, { message: 'Bad credentials' });
      if (M.norepo.has(auth)) return send(404, { message: 'Not Found' });
      const rest = u.pathname.slice(GH_REPO.length);
      if (rest === '' && m === 'GET') return send(200, { full_name: 'x/balance-data', private: true });
      if (rest === '/contents/copies' && m === 'GET') {
        const names = M.names();
        return names.length ? send(200, names.map((name) => ({ type: 'file', name, sha: M.files[name].sha }))) : send(404, { message: 'Not Found' });
      }
      const f = rest.match(/^\/contents\/copies\/([^/]+)$/);
      if (f && m === 'GET') {
        const x = M.files[decodeURIComponent(f[1])];
        if (!x) return send(404, { message: 'Not Found' });
        return /raw/.test(req.headers().accept || '') ? send(200, x.text, 'application/vnd.github.raw+json') : send(200, { sha: x.sha, content: Buffer.from(x.text).toString('base64') });
      }
      if (f && m === 'PUT') {
        const name = decodeURIComponent(f[1]), b = JSON.parse(req.postData() || '{}'), cur = M.files[name];
        if (M.conflict > 0) { M.conflict--; if (cur) cur.sha = 'sha' + (++M.n); return send(409, { message: 'is at … but expected …' }); }
        if (cur && !b.sha) return send(422, { message: 'sha wasn\'t supplied' });
        if (cur && b.sha !== cur.sha) return send(409, { message: 'does not match' });
        if (!cur && b.sha) return send(422, { message: 'no such file' });
        M.files[name] = { text: Buffer.from(b.content, 'base64').toString('utf8'), sha: 'sha' + (++M.n) };
        M.messages.push(b.message);
        return send(cur ? 200 : 201, { content: { name, sha: M.files[name].sha } });
      }
      M.stray.push(m + ' ' + u.pathname);
      return send(404, { message: 'Not Found' });
    },
  };
  return M;
}

// ---------- вид: что не так на экране (пустой список — всё хорошо) ----------
function layoutProbe(opt) {
  const W = window.innerWidth, H = window.innerHeight, bad = [];
  const say = (el) => {
    let s = el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : '');
    const t = (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 24);
    return s + (t ? ' «' + t + '»' : '');
  };
  if (document.documentElement.scrollWidth > W) bad.push('прокрутка вбок: ' + document.documentElement.scrollWidth + ' > ' + W);
  const sheet = document.querySelector('.sheet-wrap.on:last-of-type .sheet');
  const root = sheet || document.querySelector('.mile.on .mile-card') || document.body;
  const off = (el) => {
    for (let x = el; x && x !== document.body; x = x.parentElement) {
      const cs = getComputedStyle(x);
      if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.05) return true;
      if (x.hidden || x.getAttribute('aria-hidden') === 'true' && !x.classList.contains('cal-wd') && !x.classList.contains('sky')) return true;
      if (x.id === 'sparks' || x.classList.contains('pg-nb') || x.classList.contains('sky')) return true;
    }
    return false;
  };
  const small = W < 375;
  for (const el of root.querySelectorAll('*')) {
    if (el.closest('svg') && el.tagName.toLowerCase() !== 'svg') continue;
    if (el.closest('.isl-pet')) continue; // в плашке поле рисунка чуть шире рамки, сама Мелли — целиком
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || off(el)) continue;
    if (!sheet && el.closest('#sheets, .mile')) continue;
    const cs = getComputedStyle(el), tag = el.tagName.toLowerCase();
    if (r.left < -1 || r.right > W + 1) bad.push('за краем экрана: ' + say(el) + ' (' + Math.round(r.left) + '…' + Math.round(r.right) + ')');
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (own) {
      const fs = parseFloat(cs.fontSize);
      if (fs < 12) bad.push('текст мельче 12 px: ' + say(el) + ' (' + fs + ')');
      if ((cs.overflow === 'hidden' || cs.textOverflow === 'ellipsis') && el.scrollWidth > el.clientWidth + 1 && !el.matches('.nm, .lab')) bad.push('текст обрезан: ' + say(el));
      if (el.scrollWidth > el.clientWidth + 1 && cs.whiteSpace === 'nowrap' && cs.overflow === 'visible' && cs.display !== 'inline') bad.push('текст не помещается: ' + say(el));
    }
    if (el.matches('.nm, .lab') && el.scrollWidth > el.clientWidth + 1) bad.push('название обрезано: ' + say(el));
    if (el.matches('input:not([type=checkbox]):not([type=file]), textarea, select') && parseFloat(cs.fontSize) < 16) bad.push('поле мельче 16 px: ' + say(el));
    if (el.matches('button, a[href], [role=slider], label.frow, textarea, input:not([type=checkbox]):not([type=file])') && !opt.flat) {
      // дни календаря и недели на узком телефоне уже 44 px (семь в ряд), зато выше; месяцы в виде «Год» — тоже
      const min = el.matches('.cd, .wd') ? (small ? 36 : 42) : el.matches('.ym') ? 44 : 44;
      const side = el.matches('.cd, .wd') ? r.width : Math.min(r.width, r.height);
      if (side < min - 0.5) bad.push('кнопка меньше ' + min + ' px: ' + say(el) + ' (' + Math.round(r.width) + '×' + Math.round(r.height) + ')');
      if (el.matches('.cd, .wd') && r.height < 44) bad.push('кнопка ниже 44 px: ' + say(el));
    }
  }
  if (sheet) {
    const r = sheet.getBoundingClientRect();
    if (r.top < -1 || r.bottom > H + 1) bad.push('окно не помещается по высоте: ' + Math.round(r.top) + '…' + Math.round(r.bottom) + ' из ' + H);
    const f = sheet.querySelector('.sheet-f');
    if (f) { const fr = f.getBoundingClientRect(); if (fr.bottom > H + 1 || fr.top < 0) bad.push('кнопки окна за экраном'); }
    const x = sheet.querySelector('.sheet-x');
    if (x) { const xr = x.getBoundingClientRect(); if (xr.top < 0 || xr.right > W) bad.push('крестик окна за экраном'); }
  }
  // кнопки не наезжают друг на друга (соседи по общему родителю)
  const btns = [...root.querySelectorAll('button, .chip, .frow')].filter((el) => { const r = el.getBoundingClientRect(); return r.width && r.height && !off(el) && (sheet || !el.closest('#sheets, .mile')); });
  for (const a of btns) {
    for (const b of btns) {
      if (a === b || a.contains(b) || b.contains(a) || a.parentElement !== b.parentElement) continue;
      const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
      const ox = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left), oy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
      if (ox > 2 && oy > 2) { bad.push('наезжают: ' + say(a) + ' и ' + say(b)); break; }
    }
  }
  return [...new Set(bad)].slice(0, 12);
}
async function look(T, name, opt) {
  await T.page.waitForTimeout((opt && opt.wait) || 420);
  const bad = await T.page.evaluate(layoutProbe, opt || {});
  ok(!bad.length, 'вид ' + name, bad.join('; '));
  await T.shot(name);
}
// внизу страницы последнее не спрятано под меню
async function bottomFree(T, name) {
  const r = await T.page.evaluate(async () => {
    window.scrollTo(0, 1e6);
    await new Promise((x) => setTimeout(x, 120));
    const tabs = document.querySelector('#tabs').getBoundingClientRect(), wide = window.innerWidth >= 900;
    const els = [...document.querySelectorAll('#app button, #app textarea, #app .ver, #app .hint')].filter((e) => e.getBoundingClientRect().height && !e.closest('.pg-nb, [aria-hidden="true"]'));
    const last = els.map((e) => e.getBoundingClientRect().bottom).reduce((a, b) => Math.max(a, b), 0);
    window.scrollTo(0, 0);
    await new Promise((x) => setTimeout(x, 160));
    return { wide, last: Math.round(last), top: Math.round(tabs.top), H: window.innerHeight };
  });
  ok(r.wide ? r.last <= r.H : r.last <= r.top, 'вид ' + name + ': внизу страницы ничего не спрятано под меню', JSON.stringify(r));
}

// ======================================================================================================
async function viewAll() {
  console.log('Вид на всех экранах:');
  const seeded = demo(400, NOW);
  for (const [nm, w, h, kind] of SIZES) {
    const mouse = kind === 'mouse', sz = [w, h], flat = nm === 'i12pmL';
    const L = (T, name, o) => look(T, nm + '-' + name, Object.assign({ flat }, o || {}));
    // знакомство и пустое «Сегодня»
    let T = await open(sz, { mouse, tag: nm });
    await L(T, '01-intro');
    await T.tap('[data-a="start"]');
    await L(T, '02-today-empty');
    await bottomFree(T, nm + '-today-empty');
    await T.tap('.tab[data-id="cal"]');
    await L(T, '03-cal-empty');
    await T.close();

    const GH = ghMock();
    T = await open(sz, { mouse, doc: seeded, tag: nm, gh: GH });
    const P = T.page;
    await L(T, '10-today');
    await bottomFree(T, nm + '-today');
    await T.rate('food', 9);
    await P.waitForTimeout(1300);
    if (await P.locator('.mile').count()) await T.tap('.mile [data-a="mile-ok"].btn');
    eq((await T.day(TODAY)).food, 9, nm + ': оценка поставлена');
    await P.evaluate(() => window.scrollTo(0, 0));
    await L(T, '11-today-rated');
    // самая длинная фраза — в облачке и в плашке сверху
    await P.evaluate(() => { sayText('Не переживай: чтобы набрать 1 кг, нужно съесть примерно 7700 ккал сверх нормы. Один день так не умеет.', true); });
    await L(T, '12-today-long');
    const sc = await P.evaluate(() => { const s = document.querySelector('#tswipe .scene'), b = s.querySelector('.say').getBoundingClientRect(), r = s.getBoundingClientRect(); return { h: s.offsetHeight, min: parseFloat(getComputedStyle(s).minHeight), in: b.top >= r.top && b.bottom <= r.bottom + 1 && b.right <= r.right }; });
    ok(sc.h <= sc.min + 1 && sc.in, nm + ': длинная фраза не растягивает сцену и помещается в ней', JSON.stringify(sc));
    await P.evaluate(() => { Cheer.island('Если завтра весы покажут больше — это вода: каждый грамм запасённых углеводов держит около 3 г воды.', { mood: 'love' }); });
    await L(T, '13-island');
    await P.evaluate(() => { document.querySelector('#island').click(); });
    await P.evaluate(() => { Cheer.mileShow({ kind: 'log', n: 30 }); });
    await P.waitForTimeout(700);
    await L(T, '14-mile');
    await P.evaluate(() => Cheer.closeMile());
    await P.waitForTimeout(350);
    // будущий день
    await P.evaluate(() => { setDay(Core.addDays(todayStr(), 2)); render(); });
    await L(T, '15-future');
    await P.evaluate(() => { setDay(Core.addDays(todayStr(), -40)); render(); });
    await L(T, '16-past');
    await P.evaluate(() => { setDay(todayStr()); render(); });
    // окна «Сегодня»
    await T.tap('[data-a="fx-manage"]');
    await L(T, '20-factors');
    await T.tap('.sheet [data-a="fx-new"]');
    await L(T, '21-factor-new');
    await T.tap('.sheet-wrap.on:last-of-type [data-a="fx-group"][data-v="+"]');
    await P.keyboard.type('Тренировки');
    await T.tap('.sheet-wrap.on:last-of-type [data-a="seg"][data-v="lv"]');
    await T.tap('.sheet-wrap.on:last-of-type [data-a="fx-save"]');
    await L(T, '22-factor-error');
    await P.evaluate(() => closeSheet());
    await P.waitForTimeout(380);
    await T.tap('.sheet [data-a="fx-edit"]');
    await L(T, '23-factor-edit');
    await P.evaluate(() => closeSheet());
    await P.waitForTimeout(380);
    await T.tap('.sheet [data-a="group-edit"]');
    await L(T, '24-group');
    await P.evaluate(() => { closeSheet(); closeSheet(); });
    await P.waitForTimeout(380);
    // вопрос после полуночи
    await P.evaluate((t) => { window.__now = t; const y = DOC.days[Core.addDays(todayStr(), -1)]; if (y) { y.sport = 0; y.rest = 0; } __app.nightAsk(); }, at('2026-12-20T01:30:00'));
    ok(await P.locator('.sheet-wrap.on').count() === 1, nm + ': ночной вопрос показан');
    await L(T, '25-night');
    await P.evaluate((t) => { closeSheet(); window.__now = t; }, NOW);
    await P.waitForTimeout(380);
    // календарь
    await T.tap('.tab[data-id="cal"]');
    await L(T, '30-cal');
    const todayVis = await P.evaluate(() => { const c = document.querySelector('.cd.now').getBoundingClientRect(), t = document.querySelector('#tabs').getBoundingClientRect(), hd = document.querySelector('.cal-head').getBoundingClientRect(); return c.top >= hd.bottom - 1 && c.bottom <= (window.innerWidth >= 900 ? window.innerHeight : t.top); });
    ok(todayVis, nm + ': календарь открывается на сегодняшнем дне, он виден целиком');
    await T.tap('[data-a="cal-fx"]');
    await L(T, '31-cal-pick');
    await T.tap('.sheet [data-a="cal-fx-pick"][data-id="fBadSleep"]');
    await L(T, '32-cal-factor');
    await T.tap('[data-a="cal-fx"]');
    await T.tap('.sheet [data-a="cal-fx-pick"][data-id="fStress01"]');
    await L(T, '33-cal-factor-lv');
    await T.tap('[data-a="cal-fx-x"]');
    await T.tap('[data-a="cal-mode"][data-id="y"]');
    await L(T, '34-cal-year');
    await T.tap('[data-a="cal-fx"]');
    await T.tap('.sheet [data-a="cal-fx-pick"][data-id="fPeriod01"]');
    await L(T, '35-cal-year-factor');
    await T.tap('[data-a="cal-fx-x"]');
    await P.evaluate(() => window.scrollTo(0, 0));
    await P.waitForTimeout(250);
    await L(T, '36-cal-year-back');
    await T.tap('[data-a="cal-mode"][data-id="m"]');
    // настройки и их окна
    await T.tap('.tab[data-id="set"]');
    await L(T, '40-settings');
    await bottomFree(T, nm + '-settings');
    await T.tap('[data-a="pet-name"]');
    await L(T, '41-pet-name');
    await P.evaluate(() => closeSheet());
    await P.waitForTimeout(380);
    await T.tap('[data-a="how"]');
    await L(T, '42-how');
    await P.evaluate(() => closeSheet());
    await P.waitForTimeout(380);
    // копия в облаке: не подключена, ошибка ключа, подключена, ключ перестал работать
    await T.tap('[data-a="cloud"]');
    await L(T, '45-cloud-off');
    await P.fill('.sheet .inp.key', 'ключ от копии');
    await T.tap('.sheet [data-a="cloud-connect"]');
    await L(T, '46-cloud-error');
    await P.fill('.sheet .inp.key', KEY('A'));
    await T.tap('.sheet [data-a="cloud-connect"]');
    await P.waitForFunction(() => window.__cloud.on && window.__cloud.at && !window.__cloud.busy);
    await L(T, '47-cloud-on', { wait: 700 });
    GH.good.clear();
    await P.evaluate(() => Cloud.save().catch(() => {}).then(() => sheetRender()));
    await L(T, '48-cloud-key', { wait: 3600 });
    await P.evaluate(() => closeSheet());
    await P.waitForTimeout(380);
    await P.evaluate(() => window.scrollTo(0, 0));
    await L(T, '49-settings-cloud');
    await bottomFree(T, nm + '-settings-cloud');
    const copy = demo(430, NOW);
    copy.days['2026-12-18'] = { food: 2, sport: 2, rest: 0, f: {}, note: '', u: Date.now() + 1e6 };
    copy.factors.fNew00001 = { id: 'fNew00001', name: 'Мало воды', emo: '💧', g: '', k: 'yn', o: 9, u: 1 };
    await P.evaluate((t) => importPreview(parseBackup(t)), JSON.stringify({ app: 'balance', v: 1, doc: copy }));
    await L(T, '43-import');
    await T.tap('.sheet [data-a="load-yes"]');
    await L(T, '44-toast-undo', { wait: 500 });
    await T.close();
  }
}

// ======================================================================================================
async function scenarios() {
  const PH = await browser.newContext().then(async (c) => { const p = await c.newPage(); await p.goto(URL0); const r = await p.evaluate(() => ({ PHRASES, MILE_TEXT })); await c.close(); return r; });
  const inSet = (text, kind) => PH.PHRASES[kind].map((t) => t.replace('{name}', 'Мелли')).includes(text);
  let T, P, doc, x, a, b, bad;
  const part = (id, title) => { const on = !ONLY.length || ONLY.includes('scenes') || ONLY.includes(id); if (on) console.log(title); return on; };

  if (part('day', 'Знакомство, оценки, факторы, заметка:')) {
  T = await open(PHONE, { tag: 'первый запуск' }); P = T.page;
  ok(await P.isVisible('.intro') && !(await P.isVisible('#tabs')), 'первый запуск: приветствие, меню ещё нет');
  await T.tap('[data-a="start"]');
  ok(await P.isVisible('#tabs') && await P.isVisible('#rate-food'), 'после «Начать» — экран «Сегодня»');
  eq(await T.text('h1.dh'), 'Сегодня', 'заголовок «Сегодня»');
  eq(await T.text('.eyebrow'), 'Воскресенье · 20 декабря', 'над заголовком — день недели и дата');
  eq(await T.say(), 'Привет! Как проходит день?', 'днём Мелли здоровается');
  eq(await P.locator('.fx-empty .chip.sug').count(), 7, 'семь готовых факторов предложены');
  await T.tap('.fx-empty .chip.sug', 0);
  eq(await P.locator('#tswipe .fx .chip[data-a="fx"]').count(), 1, 'готовый фактор добавился касанием');
  // первая оценка
  await T.rate('food', 9);
  eq((await T.day(TODAY)).food, 9, 'питание 9 сохранено');
  ok(inSet(await T.say(), 'foodHi'), 'после высокой оценки — поздравление', await T.say());
  eq(await T.text('#rate-food .rate-v b'), '9', 'оценка видна на карточке');
  eq(await P.locator('#rate-food .pl.on').count(), 9, 'шкала закрашена до 9');
  ok(await P.evaluate(() => !!document.querySelector('#week .wd.sel .disc i').style.background), 'левая половинка кружка недели закрасилась');
  await P.waitForSelector('.mile.on', { timeout: 2500 }).catch(() => {});
  ok(await P.isVisible('.mile.on'), 'первая оценка — окно «Первая отметка»');
  await look(T, 'sc-first-mile', { wait: 700 });
  await T.tap('.mile .btn[data-a="mile-ok"]');
  await P.waitForTimeout(400);
  eq(await P.locator('.mile').count(), 0, 'окно закрылось по «Ура!»');
  // движение пальца по шкале
  a = await T.box('#rate-sport .pl', 2); b = await T.box('#rate-sport .pl', 6);
  await T.swipe(a.x, a.y, b.x, b.y, 8);
  await P.waitForTimeout(150);
  eq((await T.day(TODAY)).sport, 7, 'провели пальцем от 3 до 7 — спорт 7');
  ok(await P.locator('#sparks .pt').count() > 0, 'из-под пальца летят искры');
  eq(await T.shown(), TODAY, 'движение по шкале не листает день');
  // палец ушёл в прокрутку: оценка не меняется
  a = await T.box('#rate-sport .pl', 1);
  await T.touch('touchStart', a.x, a.y);
  await P.waitForTimeout(30);
  await T.touch('touchCancel');
  await P.waitForTimeout(120);
  eq((await T.day(TODAY)).sport, 7, 'касание прервано — оценка прежняя');
  eq(await P.locator('#rate-sport .pl.on').count(), 7, 'и шкала вернулась');
  // повторное касание той же оценки
  await P.waitForTimeout(800);
  await T.rate('sport', 4);
  await T.rate('sport', 4);
  eq((await T.day(TODAY)).sport, 4, 'двойное касание подряд не снимает оценку');
  await P.waitForTimeout(800);
  await T.rate('sport', 4);
  eq((await T.day(TODAY)).sport, 0, 'повторное касание той же оценки снимает её');
  eq(await T.text('#rate-sport .rate-v'), 'нет оценки', 'на карточке — «нет оценки»');
  // день отдыха
  await T.tap('#rate-sport .chip.rest');
  x = await T.day(TODAY);
  ok(x.rest === 1 && x.sport === 0, 'день отдыха отмечен');
  eq(await T.text('#rate-sport .rate-v'), 'отдых', 'на карточке — «отдых»');
  ok(inSet(await T.say(), 'rest'), 'после дня отдыха — фраза про отдых', await T.say());
  eq(await P.evaluate(() => getComputedStyle(document.querySelectorAll('#week .wd.sel .disc i i, #week .wd.sel .disc > i')[1]).backgroundColor), 'rgb(164, 147, 242)', 'правая половинка — цвета отдыха');
  await P.waitForTimeout(800);
  await T.rate('sport', 6);
  x = await T.day(TODAY);
  ok(x.rest === 0 && x.sport === 6, 'оценка спорта снимает день отдыха');
  // факторы
  await T.tap('[data-a="fx-new"]');
  await T.tap('.sheet [data-a="fx-ready"]', 2);
  await P.waitForTimeout(400);
  eq(await P.locator('#tswipe .fx .chip[data-a="fx"]').count(), 2, 'второй готовый фактор — из окна «Новый фактор»');
  await T.tap('#tswipe .chip[data-a="fx"]', 0);
  const fid = await P.getAttribute('#tswipe .chip[data-a="fx"]', 'data-id');
  eq((await T.day(TODAY)).f[fid], 1, 'фактор отмечен касанием');
  ok(await P.evaluate(() => document.querySelector('#tswipe .chip[data-a="fx"]').classList.contains('on')), 'плашка фактора горит');
  await T.tap('#tswipe .chip[data-a="fx"]', 0);
  eq((await T.day(TODAY)).f[fid], undefined, 'второе касание снимает фактор');
  // свой фактор с силой и новой группой
  await T.tap('#tswipe .chip.add');
  await P.fill('.sheet #fx-name', 'Мало воды');
  await T.tap('.sheet [data-a="fx-emo"]', 3);
  await T.tap('.sheet [data-a="seg"][data-v="lv"]');
  eq(await P.inputValue('.sheet #fx-name'), 'Мало воды', 'перерисовка окна не стирает набранное');
  await T.tap('.sheet [data-a="fx-group"][data-v="+"]');
  await P.fill('.sheet [data-f="gname"]', 'Привычки');
  ok(await P.evaluate(() => { const t = document.querySelector('#toast'); if (!t.classList.contains('on')) return true; const b = document.querySelector('.sheet [data-a="fx-save"]').getBoundingClientRect(), r = t.getBoundingClientRect(); return r.bottom <= b.top + 1 && getComputedStyle(t).pointerEvents === 'none'; }), 'сообщение не закрывает кнопку окна');
  await T.tap('.sheet [data-a="fx-save"]');
  await P.waitForTimeout(400);
  doc = await T.doc();
  const water = Object.values(doc.factors).find((f) => f.name === 'Мало воды');
  ok(water && water.k === 'lv' && water.emo && doc.groups[water.g] && doc.groups[water.g].name === 'Привычки', 'свой фактор с силой 1–3 в новой группе создан');
  const wsel = '#tswipe .chip[data-id="' + water.id + '"]';
  const lv = [];
  for (let i = 0; i < 4; i++) { await T.tap(wsel); lv.push((await T.day(TODAY)).f[water.id] || 0); }
  eq(lv, [1, 2, 3, 0], 'сила фактора: 1 → 2 → 3 → снято');
  await T.tap(wsel); await T.tap(wsel);
  // тот же фактор второй раз не создаётся
  await T.tap('#tswipe .chip.add');
  await P.fill('.sheet #fx-name', '  мало ВОДЫ ');
  await T.tap('.sheet [data-a="fx-save"]');
  eq(await T.text('.sheet .err'), 'Такой фактор уже есть', 'такой же фактор второй раз не создаётся');
  await P.fill('.sheet #fx-name', '   ');
  await T.tap('.sheet [data-a="fx-save"]');
  eq(await T.text('.sheet .err'), 'Напиши название', 'пустое название не принимается');
  await P.keyboard.press('Escape');
  await P.waitForTimeout(400);
  eq(await P.locator('.sheet-wrap').count(), 0, 'Escape закрывает окно');
  // заметка
  await P.fill('#note', 'Гуляла час, ужин лёгкий.');
  await P.waitForTimeout(950);
  eq((await T.day(TODAY)).note, 'Гуляла час, ужин лёгкий.', 'заметка сохраняется сама');
  await P.evaluate(() => document.activeElement.blur());
  await look(T, 'sc-day-filled');
  // всё на месте после перезапуска
  await P.reload();
  await P.waitForTimeout(300);
  x = await T.day(TODAY);
  ok(x.food === 9 && x.sport === 6 && x.f[water.id] === 2 && x.note === 'Гуляла час, ужин лёгкий.', 'после перезапуска всё на месте', JSON.stringify(x));
  eq(await P.inputValue('#note'), 'Гуляла час, ужин лёгкий.', 'заметка видна после перезапуска');
  eq(await T.text('#rate-food .rate-v b'), '9', 'оценка видна после перезапуска');
  eq(await T.say(), 'День отмечен. Спасибо, что зашла!', 'день отмечен — Мелли благодарит');
  ok(await P.evaluate(() => document.querySelector('#tswipe .pet .zef').dataset.m === 'joy'), 'при высоких оценках Мелли улыбается');
  // касание Мелли
  await T.tap('#tswipe .pet');
  ok(inSet(await T.say(), 'tap'), 'касание Мелли — он отвечает', await T.say());
  // плашка сверху, когда Мелли не видно
  await P.evaluate(() => window.scrollTo(0, 500));
  await P.waitForTimeout(300);
  await P.evaluate(() => { Cheer.score('food', todayStr(), 3, false, null, false); });
  await P.waitForTimeout(300);
  ok(await P.evaluate(() => document.querySelector('#island').classList.contains('on')), 'Мелли не видно — фраза плашкой сверху');
  await T.close();
  }

  if (part('swipe', 'Листание дней и недель:')) {
  T = await open(PHONE, { doc: demo(60, NOW), tag: 'листание' }); P = T.page;
  await T.flick(-1);
  await P.waitForTimeout(600);
  eq(await T.shown(), YDAY, 'свайп вправо — вчерашний день');
  eq(await T.text('h1.dh'), 'Вчера', 'заголовок «Вчера»');
  eq(await P.locator('.pg-nb').count(), 0, 'после листания лишних копий экрана не осталось');
  ok(await P.isVisible('[data-a="t-today"]'), 'появилась кнопка «Сегодня»');
  await T.swipe(250, 300, 262, 520);
  await P.waitForTimeout(300);
  eq(await T.shown(), YDAY, 'движение вниз день не листает');
  await T.flick(1); await P.waitForTimeout(600);
  await T.flick(1); await P.waitForTimeout(600);
  eq(await T.shown(), '2026-12-21', 'два свайпа влево — завтра');
  eq(await T.text('h1.dh'), 'Завтра', 'заголовок «Завтра»');
  ok(!(await P.locator('#tswipe #rate-food').count()) && !(await P.locator('#tswipe #note').count()), 'на будущий день оценки не ставятся');
  eq(await T.say(), 'Этот день ещё впереди. Я пока посплю.', 'на будущем дне Мелли спит');
  ok(await P.evaluate(() => document.querySelector('#tswipe .pet .zef').dataset.m === 'sleep'), 'Мелли спит');
  await look(T, 'sc-future');
  await T.tap('[data-a="t-today"]'); await P.waitForTimeout(600);
  eq(await T.shown(), TODAY, 'кнопка «Сегодня» возвращает');
  let wb = await T.box('#week');
  await T.swipe(wb.x - 100, wb.y, wb.x + 110, wb.y + 3); await P.waitForTimeout(650);
  eq(await T.shown(), '2026-12-13', 'свайп по неделе — на неделю назад, тот же день недели');
  eq(await T.text('h1.dh'), '13 декабря', 'заголовок — дата');
  eq(await T.text('.eyebrow'), 'Воскресенье', 'над заголовком — день недели');
  await T.tap('#week .wd', 2); await P.waitForTimeout(600);
  eq(await T.shown(), '2026-12-09', 'касание дня в неделе открывает его');
  eq(await P.locator('.pg-nb').count(), 0, 'после листаний лишних копий нет');
  // прошлый день можно править, Мелли при этом молчит (день старше вчерашнего)
  const before = await T.say();
  await T.rate('food', 10);
  eq((await T.day('2026-12-09')).food, 10, 'прошлый день можно оценить');
  await P.waitForTimeout(1300);
  ok(!(await P.locator('.mile').count()) && !(await P.locator('#sparks .pt').count()), 'старые дни заполняются молча: ни искр, ни окон');
  ok(!inSet(await T.say(), 'foodHi'), 'и без фраз-поздравлений', before + ' → ' + await T.say());
  await T.tap('.tab[data-id="today"]'); await P.waitForTimeout(600);
  eq(await T.shown(), TODAY, 'вкладка «Сегодня» возвращает к сегодняшнему дню');
  // сразу после свайпа — касание: день уже на месте, и оценка (и кнопка) не пропадает
  for (const [ms, back] of [[60, 1], [160, 2], [260, 3]]) {
    const c = await T.box('#rate-food .pl', 6);
    await T.flick(-1); await P.waitForTimeout(ms);
    await T.touch('touchStart', c.x, c.y); await P.waitForTimeout(30); await T.touch('touchEnd'); await P.waitForTimeout(150);
    const d = await P.evaluate((n) => Core.addDays(todayStr(), -n), back);
    eq([await T.shown(), (await T.day(d)).food], [d, 7], 'касание через ' + ms + ' мс после свайпа — оценка на месте');
  }
  await T.tap('.tab[data-id="today"]'); await P.waitForTimeout(600);
  const rc = await T.box('#rate-sport .chip.rest'), rest0 = (await T.day(YDAY)).rest;
  await T.flick(-1); await P.waitForTimeout(90);
  await P.touchscreen.tap(rc.x, rc.y); await P.waitForTimeout(150);
  eq((await T.day(YDAY)).rest, 1 - rest0, 'и кнопка сразу после свайпа нажимается');
  await T.tap('.tab[data-id="today"]'); await P.waitForTimeout(600);
  // быстрые свайпы подряд ничего не ломают
  for (let i = 0; i < 6; i++) { await T.flick(-1, 3); await P.waitForTimeout(40); }
  await P.waitForTimeout(900);
  const dd = await T.shown();
  ok(dd === '2026-12-14' && (await P.locator('.pg-nb').count()) === 0 && (await P.locator('#tswipe').count()) === 1, 'шесть быстрых свайпов подряд — ровно шесть дней назад, ни один не потерялся', dd);
  await T.close();
  }

  if (part('night', 'После полуночи:')) {
  const night = at('2026-12-20T01:30:00');
  T = await open(PHONE, { doc: demo(0, NOW), started: true, now: night, tag: 'ночь' }); P = T.page;
  await P.waitForSelector('.sheet-wrap.on', { timeout: 2000 }).catch(() => {});
  eq(await T.text('.sheet h2').catch(() => ''), 'Это за 19 декабря (сб)?', 'ночью приложение спрашивает с датой и днём недели');
  eq((await P.locator('.sheet-f .btn').allTextContents()).map((t) => t.replace(/\u00A0/g, ' ')), ['Да, за 19 декабря', 'Нет, за 20 декабря (вс)'], 'два ответа с датами');
  await look(T, 'sc-night');
  await T.tap('.sheet [data-a="night-yes"]'); await P.waitForTimeout(450);
  eq(await T.shown(), YDAY, '«Да» открывает вчерашний день');
  eq(await T.text('h1.dh'), 'Вчера', 'и заголовок «Вчера»');
  await T.rate('food', 8);
  eq((await T.day(YDAY)).food, 8, 'оценка ушла во вчерашний день');
  await P.reload(); await P.waitForTimeout(900);
  eq(await P.locator('.sheet-wrap').count(), 0, 'второй раз за ночь не спрашивает');
  await T.close();
  T = await open(PHONE, { doc: demo(0, NOW), started: true, now: night, tag: 'ночь-нет' }); P = T.page;
  await P.waitForSelector('.sheet-wrap.on', { timeout: 2000 }).catch(() => {});
  await T.tap('.sheet [data-a="night-no"]'); await P.waitForTimeout(450);
  eq(await T.shown(), TODAY, '«Нет» оставляет сегодняшний день');
  await T.close();
  const full = demo(0, NOW); full.days[YDAY] = { food: 7, sport: 0, rest: 1, f: {}, note: '', u: 1 };
  T = await open(PHONE, { doc: full, started: true, now: night, tag: 'ночь-отмечено' }); P = T.page;
  await P.waitForTimeout(900);
  eq(await P.locator('.sheet-wrap').count(), 0, 'вчера уже отмечено — не спрашивает');
  await T.close();
  T = await open(PHONE, { doc: demo(0, NOW), started: true, now: at('2026-12-20T04:10:00'), tag: 'утро' }); P = T.page;
  await P.waitForTimeout(900);
  eq(await P.locator('.sheet-wrap').count(), 0, 'после 4 утра не спрашивает');
  eq(await T.say(), 'Уже поздно. Отметим день — и спать?', 'в 4 утра Мелли зовёт спать');
  await T.close();
  T = await open(PHONE, { now: night, tag: 'ночь-знакомство' }); P = T.page;
  await P.waitForTimeout(900);
  eq(await P.locator('.sheet-wrap').count(), 0, 'на приветствии ночью не спрашивает');
  await T.close();
  }

  if (part('cal', 'Календарь:')) {
  const big = demo(400, NOW);
  T = await open(PHONE, { doc: big, tag: 'календарь' }); P = T.page;
  await T.tap('.tab[data-id="cal"]'); await P.waitForTimeout(300);
  const months = await P.evaluate(() => { const a = [...document.querySelectorAll('.cal-m')]; return [a.length, a[0].dataset.m, a[a.length - 1].dataset.m]; });
  eq(months, [492, '2006-01', '2046-12'], 'лист календаря — сразу на 20 лет в обе стороны');
  const filled = () => P.evaluate(() => document.querySelectorAll('.cal-m.ok').length);
  ok(await filled() < 12, 'дни нарисованы только у месяцев возле экрана: ' + await filled());
  // пустые месяцы — точной высоты: дорисуются дни, и ничего не сдвинется
  const hs = await P.evaluate(async () => {
    const res = [];
    for (const m of ['2025-02', '2026-02', '2026-08', '2027-02', '2027-05', '2019-03']) {
      const sec = document.querySelector('.cal-m[data-m="' + m + '"]'), was = sec.classList.contains('ok') ? 0 : sec.getBoundingClientRect().height;
      calFillOne(sec); const h = sec.getBoundingClientRect().height;
      res.push(was ? Math.abs(h - was) : 0);
    }
    return Math.max(...res);
  });
  ok(hs < 0.6, 'место под месяц — точно по его высоте', String(hs));
  ok(await P.evaluate(() => window.scrollY > 500), 'календарь открыт на сегодняшнем месяце, прошлое выше');
  ok(!(await P.evaluate(() => document.querySelector('.cal-back').classList.contains('on'))), 'сегодня на экране — кнопки возврата нет');
  eq(await P.evaluate(() => document.querySelectorAll('.cd.now').length), 1, 'сегодняшний день отмечен один');
  // цвета половинок совпадают с оценками
  const d19 = big.days[YDAY];
  if (d19) {
    const col = await P.evaluate((d) => [...document.querySelectorAll('.cd[data-d="' + d + '"] .disc > i')].map((i) => i.style.background), YDAY);
    const exp = await P.evaluate((x) => { const h = Core.halves(x); const t = document.createElement('i'); return [h.l, h.r].map((c) => { t.style.background = c; return t.style.background; }); }, d19);
    eq(col, exp, 'кружок дня: слева цвет питания, справа — спорта или отдыха');
  }
  const headH = await P.evaluate(() => document.querySelector('.cal-head').offsetHeight);
  // прокрутка: куда сдвинули, там и стоим; пустых месяцев на экране нет
  const vis = () => P.evaluate((hh) => [...document.querySelectorAll('.cal-m')].filter((s) => { const r = s.getBoundingClientRect(); return r.bottom > hh && r.top < innerHeight; }).every((s) => s.classList.contains('ok') && s.querySelectorAll('.cd').length > 27), headH);
  let solid = true, still = true;
  for (let i = 0; i < 14; i++) {
    const y0 = await P.evaluate(() => window.scrollY);
    await P.mouse.wheel(0, -1400); await P.waitForTimeout(110);
    if (Math.abs(await P.evaluate(() => window.scrollY) - (y0 - 1400)) > 2) still = false;
    if (!(await vis())) solid = false;
  }
  ok(solid, 'прокрутка вверх: дни у месяцев на экране нарисованы всегда');
  ok(still, 'и лист не прыгает: сдвигается ровно на столько, на сколько прокрутили');
  ok(await P.evaluate(() => { const b = document.querySelector('.cal-back'); return b.classList.contains('on') && !b.classList.contains('up'); }), 'ушли в прошлое — появилась «К сегодняшнему дню»');
  await look(T, 'sc-cal-past');
  await T.tap('.cal-back'); await P.waitForTimeout(1300);
  ok(await P.evaluate(() => { const c = document.querySelector('.cd.now').getBoundingClientRect(); return c.top > 0 && c.bottom < window.innerHeight; }), '«К сегодняшнему дню» возвращает к сегодня');
  ok(!(await P.evaluate(() => document.querySelector('.cal-back').classList.contains('on'))), 'и кнопка прячется');
  // лента вниз
  for (let i = 0; i < 14; i++) { await P.mouse.wheel(0, 1600); await P.waitForTimeout(70); }
  await P.waitForTimeout(250);
  ok(await vis(), 'прокрутка вниз: дни тоже нарисованы');
  ok(await P.evaluate(() => { const b = document.querySelector('.cal-back'); return b.classList.contains('on') && b.classList.contains('up'); }), 'ушли в будущее — кнопка возврата со стрелкой вверх');
  eq(await P.locator('.cd.fut .disc i[style]').count(), 0, 'у будущих дней кружки пустые');
  // далеко в прошлое: предел есть, ничего не ломается
  await P.evaluate(() => window.scrollTo(0, 0)); await P.waitForTimeout(300);
  ok(await P.evaluate(() => document.querySelector('.cal-m[data-m="2006-01"]').classList.contains('ok')) && await vis(), 'прыжок в самое начало — январь 2006 на месте');
  await T.tap('.tab[data-id="cal"]'); await P.waitForTimeout(1500);
  ok(await P.evaluate(() => { const c = document.querySelector('.cd.now').getBoundingClientRect(); return c.top > 0 && c.bottom < window.innerHeight; }), 'вкладка «Календарь» из далёкого прошлого возвращает к сегодня');
  // касание дня
  await T.tap('.cd[data-d="2026-12-03"]'); await P.waitForTimeout(350);
  ok(await P.isVisible('#rate-food') && (await T.shown()) === '2026-12-03', 'касание дня открывает его в «Сегодня»');
  eq(await T.text('h1.dh'), '3 декабря', 'заголовок — дата дня');
  await T.tap('.tab[data-id="cal"]'); await P.waitForTimeout(300);
  ok(await P.evaluate(() => document.querySelector('.cd[data-d="2026-12-03"]').classList.contains('sel')), 'открытый день отмечен в календаре');
  // фактор
  await T.tap('[data-a="cal-fx"]'); await P.waitForTimeout(350);
  eq(await P.locator('.sheet [data-a="cal-fx-pick"]').count(), 7, 'в окне — все факторы');
  const y0 = await P.evaluate(() => window.scrollY);
  await T.tap('.sheet [data-a="cal-fx-pick"][data-id="fBadSleep"]'); await P.waitForTimeout(450);
  const total = Object.values(big.days).filter((v) => v.f.fBadSleep).length;
  eq(await T.text('.cal-tools .fxsel em'), String(total), 'у выбранного фактора — сколько дней с ним');
  const hit = await P.evaluate(() => { const hits = [...document.querySelectorAll('.cd.hit')].map((c) => c.dataset.d); const doc = JSON.parse(localStorage.getItem('bal:doc')); const all = [...document.querySelectorAll('.cd[data-d]')].map((c) => c.dataset.d); return { hits: hits.length, want: all.filter((d) => doc.days[d] && doc.days[d].f.fBadSleep).length, dim: +getComputedStyle(document.querySelector('.cd:not(.hit):not(.blank)')).opacity }; });
  ok(hit.hits === hit.want && hit.hits > 0, 'подсвечены ровно дни с фактором (' + hit.hits + ')');
  ok(hit.dim < 0.5, 'остальные дни погасли', String(hit.dim));
  ok(Math.abs((await P.evaluate(() => window.scrollY)) - y0) < 3, 'выбор фактора не сдвигает календарь');
  await look(T, 'sc-cal-factor');
  await T.tap('[data-a="cal-fx"]'); await P.waitForTimeout(350);
  await T.tap('.sheet [data-a="cal-fx-pick"][data-id="fStress01"]'); await P.waitForTimeout(450);
  ok(await P.locator('.cd.hit .lvd').count() > 0, 'у фактора с силой видна сила дня');
  // год
  await T.tap('[data-a="cal-mode"][data-id="y"]'); await P.waitForTimeout(450);
  ok(await P.locator('.cal-y').count() >= 2 && await P.evaluate(() => { const c = document.querySelector('.ym.cur').getBoundingClientRect(); return c.top > 0 && c.bottom <= window.innerHeight; }), 'вид «Год»: текущий месяц на экране');
  ok(await P.locator('.md.hit').count() > 0, 'фактор подсвечен и в виде «Год»');
  ok(await P.evaluate(() => [...document.querySelectorAll('.cal-y.ok .md')].every((m) => /gradient/.test(getComputedStyle(m).backgroundImage))), 'в виде «Год» видны и дни без оценок');
  if (d19) {
    const yc = await P.evaluate((n) => { const m = [...document.querySelectorAll('.ym[data-m="2026-12"] .md')][n]; return [m.style.getPropertyValue('--dl'), m.style.getPropertyValue('--dr')]; }, 18);
    eq(yc, await P.evaluate((x) => { const h = Core.halves(x); return [h.l || '', h.r || '']; }, d19), 'в виде «Год» половинки дня — тех же цветов');
  }
  await T.tap('.cal-tools .x'); await P.waitForTimeout(350);
  eq(await P.locator('.cal.hl').count(), 0, 'крестик у фактора показывает все дни');
  await T.tap('.ym[data-m="2026-03"]'); await P.waitForTimeout(450);
  ok(await P.evaluate((hh) => { const s = document.querySelector('.cal-m[data-m="2026-03"]'); if (!s) return false; const r = s.getBoundingClientRect(); return r.top >= hh - 6 && r.top < hh + 60; }, headH), 'касание месяца в году открывает его в виде «Месяц»');
  await T.tap('[data-a="cal-mode"][data-id="y"]'); await P.waitForTimeout(450);
  await P.reload(); await P.waitForTimeout(350);
  ok(await P.locator('.cal-y').count() > 0, 'приложение помнит вкладку и вид календаря');
  await T.close();
  }

  if (part('set', 'Настройки, факторы и группы:')) {
  T = await open(PHONE, { doc: demo(40, NOW), tag: 'настройки' }); P = T.page;
  await T.tap('.tab[data-id="set"]');
  ok((await T.text('.ver')) === 'Balance · версия 1', 'в настройках — «версия 1»');
  ok(!/dev|·[0-9a-f]{8}|undefined|null|NaN/.test(await P.evaluate(() => document.body.innerText)), 'технических надписей на экране нет');
  await T.tap('[data-a="pet-name"]'); await P.waitForTimeout(350);
  await P.fill('.sheet [data-f="name"]', 'Пушинка');
  await P.keyboard.press('Enter'); await P.waitForTimeout(400);
  eq(await T.text('.pet-t b'), 'Пушинка', 'имя Мелли меняется (Enter в поле)');
  await T.tap('[data-a="pet-name"]'); await P.waitForTimeout(350);
  await P.fill('.sheet [data-f="name"]', '   ');
  await T.tap('.sheet [data-a="pet-save"]'); await P.waitForTimeout(400);
  eq(await T.text('.pet-t b'), 'Мелли', 'пустое имя — снова «Мелли»');
  // поздравления выключаются
  await T.tap('.sw'); await P.waitForTimeout(100);
  eq((await T.doc()).set.cheer, 0, 'поздравления выключены');
  await T.tap('.tab[data-id="today"]');
  await T.rate('food', 10); await P.waitForTimeout(1300);
  ok(!(await P.locator('.mile').count()) && !(await P.locator('#sparks .pt').count()) && (await T.say()) === 'Питание отмечено. А как со спортом?', 'с выключенными поздравлениями — без фраз, искр и окон', await T.say());
  await T.tap('.tab[data-id="set"]');
  await T.tap('.sw');
  eq((await T.doc()).set.cheer, 1, 'поздравления включены обратно');
  // окно закрывается касанием фона и смахиванием вниз
  await T.tap('[data-a="how"]'); await P.waitForTimeout(400);
  await P.touchscreen.tap(214, 40); await P.waitForTimeout(450);
  eq(await P.locator('.sheet-wrap').count(), 0, 'касание фона закрывает окно');
  await T.tap('[data-a="how"]'); await P.waitForTimeout(400);
  let hb = await T.box('.sheet-h h2');
  await T.swipe(hb.x, hb.y, hb.x, hb.y + 320, 8); await P.waitForTimeout(500);
  eq(await P.locator('.sheet-wrap').count(), 0, 'окно смахивается вниз');
  // факторы
  await T.tap('[data-a="fx-manage"]'); await P.waitForTimeout(400);
  eq(await P.locator('.sheet [data-a="fx-edit"]').count(), 7, 'в списке — семь факторов');
  await T.tap('.sheet [data-a="fx-edit"][data-id="fSick0001"]'); await P.waitForTimeout(400);
  await P.fill('.sheet-wrap:last-of-type #fx-name', 'Простуда');
  await T.tap('.sheet-wrap:last-of-type [data-a="fx-save"]'); await P.waitForTimeout(400);
  eq((await T.doc()).factors.fSick0001.name, 'Простуда', 'фактор переименован');
  ok((await P.textContent('.sheet .sheet-b')).includes('Простуда'), 'список в окне обновился');
  await T.tap('.sheet [data-a="fx-edit"][data-id="fWork0001"]'); await P.waitForTimeout(400);
  await T.tap('.sheet-wrap:last-of-type [data-a="fx-del"]'); await P.waitForTimeout(400);
  ok((await T.doc()).factors.fWork0001.d === 1 && (await P.locator('.sheet [data-a="fx-edit"]').count()) === 6, 'фактор убран из списка');
  ok((await P.textContent('#toast')).includes('Отменить'), 'есть «Отменить»');
  await look(T, 'sc-factor-removed', { wait: 300 });
  await T.tap('#toast [data-a="undo"]'); await P.waitForTimeout(400);
  ok(!(await T.doc()).factors.fWork0001.d && (await P.locator('.sheet [data-a="fx-edit"]').count()) === 7, '«Отменить» возвращает фактор');
  // группа: переименовать, убрать, вернуть
  await T.tap('.sheet [data-a="group-edit"][data-id="gLife001"]'); await P.waitForTimeout(400);
  await P.fill('.sheet-wrap:last-of-type #g-name', 'сон');
  await T.tap('.sheet-wrap:last-of-type [data-a="group-save"]');
  eq(await T.text('.sheet-wrap:last-of-type .err'), 'Такая группа уже есть', 'две группы с одним названием не бывает');
  await P.fill('.sheet-wrap:last-of-type #g-name', 'Дела');
  await T.tap('.sheet-wrap:last-of-type [data-a="group-save"]'); await P.waitForTimeout(400);
  eq((await T.doc()).groups.gLife001.name, 'Дела', 'группа переименована');
  await T.tap('.sheet [data-a="group-edit"][data-id="gLife001"]'); await P.waitForTimeout(400);
  await T.tap('.sheet-wrap:last-of-type [data-a="group-del"]'); await P.waitForTimeout(400);
  doc = await T.doc();
  ok(doc.groups.gLife001.d === 1 && doc.factors.fStress01.g === '' && !doc.factors.fStress01.d, 'группа убрана, её факторы остались без группы');
  await T.tap('#toast [data-a="undo"]'); await P.waitForTimeout(400);
  doc = await T.doc();
  ok(!doc.groups.gLife001.d && doc.factors.fStress01.g === 'gLife001', '«Отменить» возвращает группу и её факторы');
  await P.evaluate(() => closeSheet()); await P.waitForTimeout(400);
  // отметки убранного фактора в прошлых днях сохраняются
  const hadStress = Object.keys(doc.days).filter((d) => doc.days[d].f.fStress01).length;
  await P.evaluate(() => { removeFactor('fStress01'); refresh(); });
  doc = await T.doc();
  eq(Object.keys(doc.days).filter((d) => doc.days[d].f.fStress01).length, hadStress, 'отметки убранного фактора в днях сохраняются');
  await T.tap('.tab[data-id="today"]');
  eq(await P.locator('#tswipe .chip[data-id="fStress01"]').count(), 0, 'убранного фактора на «Сегодня» нет');
  await T.close();
  }

  if (part('copy', 'Копия в файл и обратно:')) {
  T = await open([1470, 956], { doc: demo(30, NOW), mouse: true, tag: 'копия' }); P = T.page;
  await T.tap('.tab[data-id="set"]');
  const [dl] = await Promise.all([P.waitForEvent('download', { timeout: 5000 }), T.tap('[data-a="save"]')]);
  eq(dl.suggestedFilename(), 'balance-2026-12-20.json', 'копия сохраняется файлом с датой в названии');
  const file = path.join(WORK, 'copy.json');
  await dl.saveAs(file);
  const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  ok(saved.app === 'balance' && Object.keys(saved.doc.days).length === Object.keys((await T.doc()).days).length, 'в файле — все дни');
  // правим записи и восстанавливаем из копии с изменениями
  const copy = JSON.parse(JSON.stringify(saved));
  copy.doc.days['2026-10-01'] = { food: 9, sport: 9, rest: 0, f: {}, note: 'из копии', u: 5 };
  copy.doc.days[YDAY] = Object.assign({}, copy.doc.days[YDAY] || { rest: 0, f: {}, note: '' }, { food: 1, sport: 1, rest: 0, u: Date.now() + 1e7 });
  copy.doc.factors.fExtra001 = { id: 'fExtra001', name: 'Отпуск', emo: '🏖', g: '', k: 'yn', o: 20, u: 3 };
  fs.writeFileSync(file, JSON.stringify(copy));
  await T.tap('.tab[data-id="today"]');
  await T.rate('food', 6);
  await T.tap('.tab[data-id="set"]');
  await P.setInputFiles('#file', file); await P.waitForTimeout(450);
  eq(await P.locator('.sheet .stat .val').allTextContents(), ['1', '1', '1'], 'перед восстановлением показано, что изменится');
  await look(T, 'sc-import');
  const beforeDoc = await T.doc();
  await T.tap('.sheet [data-a="load-yes"]'); await P.waitForTimeout(450);
  doc = await T.doc();
  ok(doc.days['2026-10-01'] && doc.days['2026-10-01'].note === 'из копии' && doc.days[YDAY].food === 1 && doc.factors.fExtra001 && doc.days[TODAY].food === 6, 'копия объединена с записями: новое добавилось, сегодняшнее не пропало');
  ok(await P.evaluate(() => !!localStorage.getItem('bal:before-import')), 'прежние записи отложены отдельной копией');
  await T.tap('#toast [data-a="undo"]'); await P.waitForTimeout(400);
  eq(await T.doc(), beforeDoc, '«Отменить» возвращает записи как были');
  await P.setInputFiles('#file', file); await P.waitForTimeout(450);
  await T.tap('.sheet [data-a="load-yes"]'); await P.waitForTimeout(450);
  await P.setInputFiles('#file', file); await P.waitForTimeout(450);
  ok((await P.textContent('.sheet .hint')).includes('менять нечего') && !(await P.locator('.sheet [data-a="load-yes"]').count()), 'та же копия второй раз — менять нечего');
  await P.keyboard.press('Escape'); await P.waitForTimeout(400);
  fs.writeFileSync(file, '{"что-то": "другое"}');
  await P.setInputFiles('#file', file); await P.waitForTimeout(350);
  ok((await P.textContent('#toast')).includes('не похож') && !(await P.locator('.sheet-wrap').count()), 'чужой файл не принимается');
  fs.writeFileSync(file, 'совсем не json');
  await P.setInputFiles('#file', file); await P.waitForTimeout(350);
  ok((await P.textContent('#toast')).includes('не похож'), 'испорченный файл не принимается');
  await T.close();
  // часы телефона спешили, потом их поправили: прежняя копия не возвращает исправленное
  T = await open([1470, 956], { doc: demo(10, NOW), mouse: true, tag: 'часы спешили' }); P = T.page;
  await P.evaluate(() => { const real = Date.now; window.__ahead = (ms) => { Date.now = () => real() + ms; }; window.__ahead(2 * 86400000); });
  await T.rate('food', 3);
  await P.evaluate(() => { setFactor(todayStr(), 'fStress01', 3); renameGroup('gLife001', 'Дела'); setPetName('Зефирка'); });
  await T.tap('.tab[data-id="set"]');
  const [dl2] = await Promise.all([P.waitForEvent('download', { timeout: 5000 }), T.tap('[data-a="save"]')]);
  await dl2.saveAs(file);
  await P.evaluate(() => window.__ahead(0));
  await T.tap('.tab[data-id="today"]'); await P.waitForTimeout(800);
  await T.rate('food', 9);
  await P.evaluate(() => { Cheer.closeMile(); setFactor(todayStr(), 'fStress01', 1); renameGroup('gLife001', 'Жизнь'); setPetName('Мелли'); refresh(); });
  await P.waitForTimeout(1300); await P.evaluate(() => Cheer.closeMile()); await P.waitForTimeout(350);
  await T.tap('.tab[data-id="set"]');
  await P.setInputFiles('#file', file); await P.waitForTimeout(450);
  ok((await P.textContent('.sheet .hint')).includes('менять нечего'), 'прежняя копия: менять нечего');
  await P.evaluate((t) => { importDoc(parseBackup(t)); }, fs.readFileSync(file, 'utf8'));
  doc = await T.doc();
  eq([doc.days[TODAY].food, doc.days[TODAY].f.fStress01, doc.groups.gLife001.name, doc.pet.name], [9, 1, 'Жизнь', 'Мелли'], 'исправленные оценка, фактор, группа и имя остались');
  await T.close();
  // запасные копии на устройстве
  T = await open(PHONE, { doc: demo(10, NOW), tag: 'запасные копии' }); P = T.page;
  await T.rate('food', 7);
  ok(await P.evaluate(() => { const b = JSON.parse(localStorage.getItem('bal:baks') || '[]'); return b.length === 1 && !!localStorage.getItem('bal:bak:' + b[0]); }), 'перед первой правкой за день прежние записи откладываются на устройстве');
  await T.close();
  }

  if (part('streak', 'Круглые серии и тон:')) {
  const six = demo(6, NOW, { solid: true, flat: 6 });
  T = await open(PHONE, { doc: six, tag: 'серия' }); P = T.page;
  await T.rate('food', 3); await P.waitForTimeout(1500);
  ok(!(await P.locator('.mile').count()), 'после низкой оценки «Ура!» не выскакивает');
  ok(inSet(await T.say(), 'foodLo'), 'после низкой оценки — поддержка', await T.say());
  ok(await P.evaluate(() => ['love', 'care'].includes(document.querySelector('#tswipe .pet .zef').dataset.m)), 'Мелли сочувствует');
  await look(T, 'sc-support', { wait: 100 });
  const lo = await T.say();
  await P.waitForTimeout(800);
  await T.rate('food', 2); await P.waitForTimeout(300);
  eq(await T.say(), lo, 'оценку поправили на соседнюю — фраза не меняется');
  await T.rate('food', 8); await P.waitForTimeout(300);
  ok(inSet(await T.say(), 'foodHi'), 'исправили на высокую — новая фраза в тон', await T.say());
  await P.waitForSelector('.mile.on', { timeout: 2500 }).catch(() => {});
  ok((await T.text('.mile h2').catch(() => '')).includes('7 дней подряд'), 'неделя отметок подряд — окно «7 дней подряд»', await P.textContent('.mile h2').catch(() => 'нет окна'));
  ok(await P.evaluate(() => window.appBusy()), 'пока окно открыто, приложение «занято»');
  await look(T, 'sc-mile-7', { wait: 500 });
  await P.touchscreen.tap(30, 60); await P.waitForTimeout(450);
  eq(await P.locator('.mile').count(), 0, 'окно закрывается касанием фона');
  await P.waitForTimeout(700);
  await T.rate('food', 9); await P.waitForTimeout(1500);
  eq(await P.locator('.mile').count(), 0, 'за ту же серию второй раз не поздравляет');
  // фразы не повторяются подряд
  const seen = [];
  for (let i = 0; i < 12; i++) { await T.tap('#tswipe .pet'); seen.push(await T.say()); await P.waitForTimeout(40); }
  ok(seen.every((s, i) => i === 0 || s !== seen[i - 1]) && new Set(seen.slice(0, PH.PHRASES.tap.length)).size === Math.min(12, PH.PHRASES.tap.length), 'фразы не повторяются, пока не показаны все');
  await T.close();
  // серия тренировок: день отдыха её не рвёт
  const tr = demo(0, NOW, { bare: true });
  tr.days['2026-12-16'] = { food: 0, sport: 8, rest: 0, f: {}, note: '', u: 1 };
  tr.days['2026-12-17'] = { food: 0, sport: 0, rest: 1, f: {}, note: '', u: 1 };
  tr.days['2026-12-18'] = { food: 0, sport: 9, rest: 0, f: {}, note: '', u: 1 };
  tr.days[YDAY] = { food: 0, sport: 0, rest: 1, f: {}, note: '', u: 1 };
  T = await open(PHONE, { doc: tr, tag: 'серия-спорт' }); P = T.page;
  await T.rate('sport', 8);
  await P.waitForSelector('.mile.on', { timeout: 2500 }).catch(() => {});
  ok((await T.text('.mile h2').catch(() => '')).includes('3 тренировки подряд'), 'три тренировки с днями отдыха между ними — серия', await P.textContent('.mile h2').catch(() => 'нет окна'));
  await T.close();
  }

  if (part('reduced', '«Уменьшение движения»:')) {
  T = await open(PHONE, { doc: demo(20, NOW), reduced: true, tag: 'без движения' }); P = T.page;
  await T.rate('food', 9); await P.waitForTimeout(300);
  ok((await T.day(TODAY)).food === 9 && inSet(await T.say(), 'foodHi'), 'оценка и фраза работают');
  eq(await P.locator('#sparks .pt').count(), 0, 'искр нет');
  await P.waitForTimeout(500);
  if (await P.locator('.mile').count()) { await T.tap('.mile .btn[data-a="mile-ok"]'); await P.waitForTimeout(100); }
  eq(await P.locator('.mile').count(), 0, 'окно серии закрывается сразу, без анимации');
  ok(await P.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.effect && a.effect.getTiming().iterations === Infinity).length === 0), 'бесконечных анимаций нет');
  await T.flick(-1); await P.waitForTimeout(200);
  ok((await T.shown()) === YDAY && (await P.locator('.pg-nb').count()) === 0, 'день листается сразу');
  await P.waitForTimeout(400);
  await T.tap('.tab[data-id="cal"]'); await P.waitForTimeout(200);
  ok(await P.locator('.cd.now').count() === 1, 'календарь открывается');
  await T.close();
  }

  if (part('desk', 'Компьютер: клавиатура и мышь:')) {
  T = await open([1470, 956], { doc: demo(20, NOW), mouse: true, tag: 'компьютер' }); P = T.page;
  ok(await P.isVisible('.arrows .top-btn'), 'на компьютере есть стрелки дней');
  ok(await P.evaluate(() => { const a = document.querySelectorAll('#tswipe .t-col'); return a.length === 2 && a[1].getBoundingClientRect().left > a[0].getBoundingClientRect().right - 2 && Math.abs(a[0].getBoundingClientRect().top - a[1].getBoundingClientRect().top) < 4; }), '«Сегодня» — в две колонки');
  ok(await P.evaluate(() => { const t = document.querySelector('#tabs').getBoundingClientRect(); return t.left < 4 && t.height > window.innerHeight * 0.9 && t.width < 220; }), 'меню — слева столбиком');
  await T.tap('[data-a="t-prev"]'); await P.waitForTimeout(600);
  eq(await T.shown(), YDAY, 'стрелка «назад» — вчера');
  await P.keyboard.press('ArrowRight'); await P.waitForTimeout(600);
  eq(await T.shown(), TODAY, 'клавиша → — следующий день');
  await P.keyboard.press('ArrowLeft'); await P.waitForTimeout(600);
  await P.keyboard.press('ArrowRight'); await P.waitForTimeout(600);
  await P.focus('#rate-food .meter');
  for (let i = 0; i < 3; i++) await P.keyboard.press('ArrowRight');
  eq((await T.day(TODAY)).food, 3, 'стрелки на шкале ставят оценку');
  eq(await T.shown(), TODAY, 'и день при этом не листается');
  await P.keyboard.press('End');
  eq((await T.day(TODAY)).food, 10, 'End — 10');
  await P.keyboard.press('Backspace');
  eq((await T.day(TODAY)).food, 0, 'Backspace снимает оценку');
  // мышью: нажать и провести
  a = await T.box('#rate-sport .pl', 1); b = await T.box('#rate-sport .pl', 7);
  await P.mouse.move(a.x, a.y); await P.mouse.down(); await P.mouse.move((a.x + b.x) / 2, a.y, { steps: 4 }); await P.mouse.move(b.x, b.y, { steps: 4 }); await P.mouse.up();
  eq((await T.day(TODAY)).sport, 8, 'мышью: нажали на 2, довели до 8');
  await P.fill('#note', 'текст'); await P.keyboard.press('ArrowLeft'); await P.waitForTimeout(300);
  eq(await T.shown(), TODAY, 'стрелки в заметке день не листают');
  await T.tap('.tab[data-id="cal"]'); await P.waitForTimeout(300);
  ok(await P.evaluate(() => { const m = [...document.querySelectorAll('.cal-m')].filter((s) => { const r = s.getBoundingClientRect(); return r.top < window.innerHeight && r.bottom > 0; }); return m.length >= 2 && new Set(m.map((s) => Math.round(s.getBoundingClientRect().left))).size === 2; }), 'календарь на широком экране — месяцы в две колонки');
  ok(await P.evaluate(() => { const c = document.querySelector('.cal-m[data-m="2026-12"]').getBoundingClientRect(), p = document.querySelector('.cal-m[data-m="2026-11"]').getBoundingClientRect(); return Math.abs(c.top - p.top) < 3 && p.left < c.left; }), 'ноябрь и декабрь стоят рядом');
  await T.close();
  }

  if (part('rotate', 'Поворот экрана:')) {
  T = await open([744, 1133], { doc: demo(60, NOW), tag: 'поворот' }); P = T.page;
  await T.rate('food', 8); await P.waitForTimeout(200);
  await P.setViewportSize({ width: 1133, height: 744 }); await P.waitForTimeout(350);
  bad = await P.evaluate(layoutProbe, {});
  ok(!bad.length && (await T.day(TODAY)).food === 8, 'iPad повернули на «Сегодня» — экран перестроился', bad.join('; '));
  await T.tap('.tab[data-id="cal"]'); await P.waitForTimeout(300);
  await P.setViewportSize({ width: 744, height: 1133 }); await P.waitForTimeout(350);
  bad = await P.evaluate(layoutProbe, {});
  ok(!bad.length, 'iPad повернули в календаре — экран перестроился', bad.join('; '));
  ok(await P.evaluate(() => { const c = document.querySelector('.cd.now').getBoundingClientRect(), hd = document.querySelector('.cal-head').getBoundingClientRect(); return c.top > hd.bottom - 2 && c.bottom < innerHeight; }), 'и остался на том же месяце: сегодняшний день на экране');
  await P.evaluate(() => { document.querySelector('.cal-m[data-m="2025-04"]').scrollIntoView(); window.scrollBy(0, -150); }); await P.waitForTimeout(250);
  await P.setViewportSize({ width: 1133, height: 744 }); await P.waitForTimeout(400);
  ok(await P.evaluate(() => { const r = document.querySelector('.cal-m[data-m="2025-04"]').getBoundingClientRect(); return r.top < innerHeight * 0.8 && r.bottom > 100; }), 'поворот на прошлогоднем апреле — апрель и остаётся', await P.evaluate(() => VIEW.month));
  await T.shot('sc-rotate-cal');
  await T.close();
  }

  if (part('midnight', 'Смена дня:')) {
  T = await open(PHONE, { doc: demo(5, NOW), now: at('2026-12-20T23:59:30'), tag: 'полночь' }); P = T.page;
  eq(await T.text('.eyebrow'), 'Воскресенье · 20 декабря', 'до полуночи — 20 декабря');
  await P.evaluate((t) => { window.__now = t; document.dispatchEvent(new Event('visibilitychange')); }, at('2026-12-21T08:00:00'));
  await P.waitForTimeout(300);
  eq(await T.text('.eyebrow'), 'Понедельник · 21 декабря', 'вернулись в приложение на следующий день — экран уже про новый день');
  eq(await T.shown(), '2026-12-21', 'и открыт новый день');
  await T.close();
  // открыт календарь: Новый год, обычная полночь, смена месяца — на экране остаётся то же место
  const vis = (v, t) => P.evaluate(([v, t]) => { if (t) window.__now = t; Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')); }, [v, t]);
  // какой кусок листа под серединой экрана и на сколько он сдвинут
  const place = () => P.evaluate(() => { const y = innerHeight / 2, s = [...document.querySelectorAll('.cal-m, .cal-y')].find((x) => { const r = x.getBoundingClientRect(); return r.top <= y && r.bottom > y; }); return s ? [s.dataset.m, Math.round(s.getBoundingClientRect().top), s.classList.contains('ok')] : null; });
  const near = (a, b) => !!a && !!b && a[0] === b[0] && Math.abs(a[1] - b[1]) <= 1 && b[2];
  const NY = at('2027-01-01T08:00:00'), EVE = at('2026-12-31T23:58:00');
  for (const [size, dev] of [[PHONE, 'iPhone'], [[1133, 744], 'iPad лёжа']]) for (const mode of ['m', 'y']) for (const hide of [false, true]) for (const back of [false, true]) {
    const tag = 'Новый год: ' + dev + ', «' + (mode === 'm' ? 'Месяц' : 'Год') + '», ' + (hide ? 'свёрнуто' : 'открыто') + (back ? ', смотрит прошлое' : '');
    if (back && (hide || size !== PHONE)) continue;
    T = await open(size, { doc: demo(60, EVE), now: EVE, keys: { calmode: mode }, tag }); P = T.page;
    await T.tap('.tab[data-id="cal"]'); await P.waitForTimeout(300);
    if (back) { await P.evaluate(() => window.scrollBy(0, -2600)); await P.waitForTimeout(300); }
    const a = await place();
    if (hide) await vis('hidden');
    await vis('visible', NY); await P.waitForTimeout(400);
    const b = await place();
    ok(near(a, b), tag + ' — на экране то же место', JSON.stringify([a, b]));
    ok(await P.evaluate(() => { const y = innerHeight / 2; return [...document.querySelectorAll('.cal-m, .cal-y')].filter((s) => { const r = s.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }).every((s) => s.classList.contains('ok')); }), tag + ' — все видимые дни нарисованы');
    await P.evaluate(() => ACT['cal-today']()); await P.waitForTimeout(900);
    ok(await P.evaluate(() => { const r = (document.querySelector('.cd.now') || document.querySelector('.ym.cur')).getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight; }), tag + ' — «К сегодняшнему дню» ведёт в январь');
    if (dev === 'iPhone' && !hide && !back) { // открыли заново 1 января
      await P.addInitScript((t) => { window.__now = t; }, NY);
      await P.reload(); await P.waitForTimeout(300);
      ok(await P.evaluate((m) => { const r = document.querySelector(m === 'y' ? '.ym.cur' : '.cd.now').getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight; }, mode), tag + ', запуск заново — в календаре виден новый год');
      await T.tap('.tab[data-id="today"]');
      eq([await T.shown(), await T.text('.eyebrow')], ['2027-01-01', 'Пятница · 1 января'], tag + ', запуск заново — открыто 1 января');
    }
    await T.close();
  }
  // Новый год наступил, пока было открыто окно выбора фактора
  T = await open(PHONE, { doc: demo(60, EVE), now: EVE, tag: 'Новый год, фактор' }); P = T.page;
  await T.tap('.tab[data-id="cal"]'); await P.waitForTimeout(300);
  const f0 = await place();
  await T.tap('[data-a="cal-fx"]'); await P.waitForTimeout(400);
  await P.evaluate((t) => { window.__now = t; }, NY);
  await T.tap('[data-a="cal-fx-pick"]'); await P.waitForTimeout(500);
  const f1 = await place();
  ok(near(f0, f1), 'Новый год, выбрали фактор — на экране то же место', JSON.stringify([f0, f1]));
  await T.close();
  for (const [from, to, what] of [['2026-12-20T23:58:00', '2026-12-21T08:00:00', 'обычная полночь'], ['2026-11-30T23:58:00', '2026-12-01T08:00:00', 'смена месяца']]) for (const mode of ['m', 'y']) {
    T = await open(PHONE, { doc: demo(60, at(from)), now: at(from), keys: { calmode: mode }, tag: what }); P = T.page;
    await T.tap('.tab[data-id="cal"]'); await P.waitForTimeout(300);
    const a = await place();
    await vis('visible', at(to)); await P.waitForTimeout(300);
    const b = await place();
    ok(near(a, b), what + ' в календаре (' + mode + ') — лист не сдвинулся', JSON.stringify([a, b]));
    await T.close();
  }
  }

  if (part('many', 'Много записей (4 года):')) {
  T = await open(PHONE, { doc: demo(1500, NOW), tag: 'скорость' }); P = T.page;
  const perf = await P.evaluate(async () => {
    const t = (fn) => { const a = performance.now(); fn(); return Math.round(performance.now() - a); };
    const r = {};
    r.today = t(() => __app.render());
    r.cal = t(() => go('cal'));
    await new Promise((x) => setTimeout(x, 200));
    r.calNodes = document.querySelectorAll('#cal *').length;
    r.year = t(() => calSwitch('y'));
    await new Promise((x) => setTimeout(x, 200));
    r.yearNodes = document.querySelectorAll('#cal *').length;
    r.fx = t(() => calSetFactor('fBadSleep'));
    r.back = t(() => { calSetFactor(''); calSwitch('m'); go('today'); });
    r.rate = t(() => { applyScore('food', todayStr(), 7, null); });
    r.size = Math.round(localStorage.getItem('bal:doc').length / 1024);
    return r;
  });
  console.log('    ' + JSON.stringify(perf));
  ok(perf.today < 60 && perf.cal < 120 && perf.year < 120 && perf.fx < 120 && perf.rate < 40, 'экраны рисуются быстро и с записями за 4 года', JSON.stringify(perf));
  ok(perf.size < 400, 'записи за 4 года занимают ' + perf.size + ' КБ из 5000');
  await T.tap('.tab[data-id="cal"]'); await P.waitForTimeout(300);
  eq(await P.evaluate(() => document.querySelector('.cal-m').dataset.m <= '2022-11'), true, 'календарь показывает все годы с записями');
  await T.close();
  }
}

// ======================================================================================================
async function updates() {
  console.log('Обновление в фоне:');
  const vis = (P, v) => P.evaluate((v) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')); }, v).catch(() => {});
  const build = (P) => P.evaluate(() => window.__upd && window.__upd.build).catch(() => '');
  const got = (P, b) => P.waitForFunction((b) => window.__upd && window.__upd.found === b, b, { timeout: 8000 }).then(() => true, () => false);
  const got2 = (P, b) => P.waitForFunction((b) => window.__upd && window.__upd.build === b, b, { timeout: 8000 }).then(() => true, () => false);
  const caches = (P) => P.evaluate(async () => (await window.caches.keys()).filter((k) => k.startsWith('bal-')).sort());
  const quiet = (P) => P.evaluate(() => !document.querySelector('#toast.on') && !document.querySelector('#updbar') && !document.querySelector('.sheet-wrap'));
  const V = (n) => '2026-01-0' + n + '·' + String.fromCharCode(96 + n).repeat(8);
  put(V(1), 1);
  let T = await open(PHONE, { doc: demo(10, NOW), sw: true, tag: 'обновление' }), P = T.page;
  await P.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 8000 }).catch(() => {});
  await P.waitForTimeout(300);
  eq(await P.evaluate(() => [window.__upd.on, window.__upd.found]), [true, ''], 'та же версия — ничего не происходит');
  eq(await caches(P), ['bal-' + V(1)], 'на устройстве — копия этой версии');

  // вышла версия 2, приложением пользуются: скачалась молча, под пальцами ничего не меняется
  await T.tap('#week .wd', 4); await P.waitForTimeout(600);
  await P.evaluate(() => window.scrollTo(0, 240)); await P.waitForTimeout(150);
  await P.evaluate(() => { window.__same = 1; });
  put(V(2), 2);
  await P.evaluate(() => window.__upd.check());
  ok(await got(P, V(2)), 'новая версия скачалась в фоне');
  await P.waitForTimeout(500);
  ok(await P.evaluate(() => window.__same === 1) && await quiet(P), 'пока приложением пользуются: ни перезагрузки, ни сообщений');
  await T.rate('food', 8);
  // свернули — включилась; вернулись — всё на том же месте
  await P.evaluate(() => window.scrollTo(0, 240));
  await vis(P, 'hidden');
  ok(await got2(P, V(2)), 'приложение свернули — новая версия включилась');
  await P.waitForTimeout(400);
  eq([await T.shown(), await P.evaluate(() => Math.round(scrollY))], ['2026-12-18', 240], 'тот же день и то же место на экране');
  ok(!/[?&]v=/.test(P.url()) && await quiet(P), 'адрес чистый, сообщений нет');
  eq((await T.day('2026-12-18')).food, 8, 'оценка на месте');
  eq(await caches(P), ['bal-' + V(2)], 'прежняя копия убрана');
  await T.tap('.tab[data-id="set"]');
  ok((await T.text('.ver')) === 'Balance · версия 2', 'в настройках — «версия 2»');

  // открыто окно или пишут — не включаем, даже если свернули
  put(V(3), 3);
  await T.tap('[data-a="how"]'); await P.waitForTimeout(400);
  await P.evaluate(() => window.__upd.check()); await got(P, V(3));
  await vis(P, 'hidden'); await P.waitForTimeout(500); await vis(P, 'visible');
  eq(await build(P), V(2), 'открыто окно — версия не меняется');
  await P.evaluate(() => closeSheet()); await P.waitForTimeout(400);
  await T.tap('.tab[data-id="today"]');
  await T.tap('#note'); await P.keyboard.type('пишу заметку');
  await vis(P, 'hidden'); await P.waitForTimeout(500);
  eq(await build(P), V(2), 'пишет заметку — тоже');
  await P.evaluate(() => document.activeElement.blur()); await vis(P, 'visible');
  if (await build(P) === V(2)) await vis(P, 'hidden');
  ok(await got2(P, V(3)), 'дописала — включилась');
  await P.waitForTimeout(300);
  eq((await T.day(TODAY)).note, 'пишу заметку', 'заметка на месте');
  await vis(P, 'visible');

  // сразу после выкладки: sw.js уже новый, а страницу сервер отдаёт прежнюю
  putSw(V(4)); // index.html ещё третьей версии
  await P.evaluate(() => window.__upd.check()); await P.waitForTimeout(1500);
  eq([await P.evaluate(() => window.__upd.found), await caches(P)], ['', ['bal-' + V(3)]], 'файлы из разных версий — не принимаются, работает прежняя');
  put(V(4), 4);
  await P.evaluate(() => window.__upd.check());
  ok(await got(P, V(4)), 'сервер обновился целиком — скачалась');
  // не сворачивали, а закрыли: включится при следующем запуске
  await P.reload(); await P.waitForTimeout(400);
  eq(await build(P), V(4), 'открыли заново — сразу новая версия');

  // метка в файле не та (не должно случиться) — по кругу не перезагружается
  await P.evaluate(() => { sessionStorage.setItem('bal:upd', JSON.stringify({ to: 'x', at: Date.now() })); updNew = 'x'; window.__same = 2; });
  await vis(P, 'hidden'); await P.waitForTimeout(400);
  ok(await P.evaluate(() => window.__same === 2), 'только что пробовали эту версию — второй раз подряд не перезагружается');
  await P.evaluate(() => { updNew = ''; }); await vis(P, 'visible');

  // запуск — с устройства, сервер страницу даже не отдаёт
  const h0 = hits.filter((u) => /^\/(\?|$)/.test(u)).length;
  await P.reload(); await P.waitForTimeout(500);
  eq(hits.filter((u) => /^\/(\?|$)/.test(u)).length, h0, 'страница открывается с устройства, без ожидания сети');
  // приложение версии 6 ищет обновление так: ?upd= — должно доходить до сайта
  eq(await P.evaluate(async (b) => (await (await fetch('./?upd=1')).text()).includes(b), V(4)) && hits.some((u) => /\?upd=1/.test(u)), true, 'проверка из прежних версий (?upd=) идёт на сайт, а не в копию');
  await T.close();

  console.log('Без интернета:');
  put(V(5), 5);
  T = await open(PHONE, { doc: demo(10, NOW), sw: true, tag: 'офлайн' }); P = T.page;
  await P.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 8000 }).catch(() => {});
  await T.ctx.setOffline(true);
  await P.reload().catch(() => {});
  await P.waitForTimeout(600);
  ok(await P.isVisible('#rate-food').catch(() => false), 'без интернета приложение открывается');
  await T.rate('food', 8);
  eq((await T.day(TODAY)).food, 8, 'и оценки сохраняются');
  ok(await P.evaluate(async () => { const r = await fetch('icon-192.png'); return r.ok; }).catch(() => false), 'значки — из сохранённой копии');
  await P.evaluate(() => window.__upd.check());
  await T.ctx.setOffline(false);
  await T.close();
  // копию на устройстве стёрли — докачивается сама
  console.log('Стёртая копия:');
  put(V(6), 6);
  T = await open(PHONE, { doc: demo(10, NOW), sw: true, tag: 'стёртая копия' }); P = T.page;
  await P.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 8000 }).catch(() => {});
  const files = () => P.evaluate(async (k) => (await (await window.caches.open(k)).keys()).map((r) => new URL(r.url).pathname.split('/').pop() || './').sort(), 'bal-' + V(6));
  const wipe = (names) => P.evaluate(async ([k, names]) => { if (!names) { for (const x of await window.caches.keys()) await window.caches.delete(x); return; } const c = await window.caches.open(k); for (const n of names) await c.delete(n); }, ['bal-' + V(6), names || null]);
  const full = async (n) => { for (let i = 0; i < 25; i++) { if ((await files()).length === n) return true; await P.waitForTimeout(120); } return false; };
  const all = await files(), days = Object.keys((await T.doc()).days).length;
  eq(all.length, 6, 'в копии — все файлы сайта');
  await wipe(); await P.reload();
  ok(await full(6), 'копию стёрли целиком — при открытии с интернетом докачалась', JSON.stringify(await files()));
  await T.ctx.setOffline(true);
  await P.reload().catch(() => {}); await P.waitForTimeout(500);
  ok(await P.isVisible('#rate-food').catch(() => false), 'и без интернета приложение снова открывается');
  await T.ctx.setOffline(false);
  await P.goto(URL0).catch(() => {}); await P.waitForTimeout(300);
  await wipe(['icon-192.png']); await P.reload();
  ok(await full(6), 'стёрли один файл — докачался');
  // нет связи: открывается как есть, докачивается в следующий раз
  await wipe(['icon-192.png']);
  await T.ctx.setOffline(true);
  await P.reload(); await P.waitForTimeout(500);
  ok(await P.isVisible('#rate-food') && (await files()).length === 5, 'нет связи — приложение открылось, копия не тронута');
  await T.ctx.setOffline(false);
  await P.reload();
  ok(await full(6), 'связь появилась — докачалось');
  // на сайте уже другая страница, а sw.js ещё прежний: чужую версию в копию не берём
  await wipe(['icon-192.png', './']);
  putPage(V(7), 7);
  await P.reload(); await P.waitForTimeout(900);
  eq((await files()).length, 4, 'на сайте страница другой версии — в копию ничего не попало');
  putPage(V(6), 6);
  await P.reload();
  ok(await full(6), 'версии снова совпали — докачалось');
  eq([Object.keys((await T.doc()).days).length, await quiet(P)], [days, true], 'записи на месте, сообщений нет');
  await T.close();
  // хранилище недоступно (частный режим старых браузеров): приложение всё равно открывается
  T = await open(PHONE, { tag: 'без хранилища' }); P = T.page;
  await P.addInitScript(() => { Storage.prototype.setItem = () => { throw new Error('quota'); }; });
  await P.reload(); await P.waitForTimeout(300);
  ok(await P.isVisible('.intro'), 'если устройство не даёт сохранять, приложение не падает');
  await T.close();
}

// ======================================================================================================
// Заставка: все двенадцать сцен на всех экранах (последний кадр), ход по секундам, касание, «уменьшение движения».
function splashProbe() {
  const W = window.innerWidth, H = window.innerHeight, bad = [];
  const sp = document.querySelector('#splash'), stage = sp.querySelector('.sp-stage');
  const R = (el) => el.getBoundingClientRect();
  const name = (el) => (typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).join('.') : el.tagName.toLowerCase()) + (el.textContent && el.children.length === 0 ? '«' + el.textContent.trim().slice(0, 14) + '»' : '');
  const u = parseFloat(getComputedStyle(sp).getPropertyValue('--u'));
  // 1. всё на экране
  for (const el of [...sp.querySelectorAll('.sp-stage *, .sp-foot *, .sp-hint')]) {
    const r = R(el);
    if (!r.width || !r.height || el.closest('.sp-touch') || el.matches('.sp-touch')) continue;
    if (el.closest('.sp-ice')) continue; // лёд Мелли — во всю ширину экрана; она сама проверяется ниже
    if (r.left < -0.5 || r.top < -0.5 || r.right > W + 0.5 || r.bottom > H + 0.5) bad.push('за краем: ' + name(el));
  }
  // 2. текст не мельче 12 px и не обрезан, название и подпись — в одну строку
  for (const el of [...sp.querySelectorAll('.sp-chip, .sp-wd, .sp-say, .sp-word, .sp-txt, .sp-rh span, .sp-rv i, .sp-rv b, .sp-pl, .sp-title, .sp-sub, .sp-hint')]) {
    const cs = getComputedStyle(el), fs = parseFloat(cs.fontSize);
    if (fs < 12) bad.push('мелко (' + fs.toFixed(1) + '): ' + name(el));
    if (el.scrollWidth > el.clientWidth + 1) bad.push('текст обрезан: ' + name(el));
  }
  for (const s of ['.sp-title', '.sp-sub', '.sp-hint', '.sp-chip', '.sp-wd']) {
    for (const el of sp.querySelectorAll(s)) { const r = R(el), fs = parseFloat(getComputedStyle(el).fontSize); if (r.height > fs * 2.7) bad.push('не в одну строку: ' + name(el)); }
  }
  if (parseFloat(getComputedStyle(sp.querySelector('.sp-sub')).fontSize) < 13) bad.push('подпись мельче 13 px');
  // 3. последний кадр: всё, что появляется по шагам, видно
  for (const el of stage.querySelectorAll('[data-p], [data-f], [data-rise], [data-say], [data-cur], [data-w], [data-h]')) {
    if (parseFloat(getComputedStyle(el).opacity) < 0.99) bad.push('в последнем кадре не видно: ' + name(el));
  }
  // 4. блок по центру, сцена, подписи и «Коснитесь» не наезжают друг на друга
  const inn = R(sp.querySelector('.sp-in')), st = R(stage), foot = R(sp.querySelector('.sp-foot')), hint = R(sp.querySelector('.sp-hint')), ttl = R(sp.querySelector('.sp-title'));
  if (Math.abs((inn.top + inn.bottom) / 2 - H / 2) > 3 || Math.abs((inn.left + inn.right) / 2 - W / 2) > 3) bad.push('блок не по центру: ' + Math.round((inn.top + inn.bottom) / 2 - H / 2) + ', ' + Math.round((inn.left + inn.right) / 2 - W / 2));
  const land = sp.classList.contains('land');
  if (land ? foot.left < st.right + 8 : foot.top < st.bottom + 8) bad.push('подписи наезжают на сцену');
  // «Коснитесь» стоит по центру экрана: строка может проходить под сценой, но сам текст не задевает ни её, ни подписи
  const hr = document.createRange(); hr.selectNodeContents(sp.querySelector('.sp-hint'));
  const ht = hr.getBoundingClientRect();
  if (ht.top < inn.bottom + 10) bad.push('«Коснитесь» наезжает на блок: ' + Math.round(ht.top - inn.bottom));
  if (hint.bottom > H - 8) bad.push('«Коснитесь» прижато к краю');
  if (ttl.width > W - 24) bad.push('название шире экрана');
  // 5. предметы сцены не наезжают друг на друга
  const body = (el) => { // у Мелли — она сама без полей рамки (руки в стороны, конёк касается карточки)
    const r = R(el);
    if (!el.matches('.sp-mel')) return r;
    const m = { left: r.left + r.width * 0.2, right: r.right - r.width * 0.2, top: r.top + r.height * 0.02, bottom: r.bottom - r.height * 0.14 };
    if (m.left < 0 || m.right > W || m.top < 0 || m.bottom > H) bad.push('Мелли за краем');
    return m;
  };
  const things = [...stage.querySelectorAll('.sp-chip, .sp-day, .sp-mel, .sp-say, .sp-card, .sp-wd, .sp-gem, .sp-stage > .sp-moon, .sp-win, .sp-sill, .sp-note, .sp-word, .sp-lamp')].filter((el) => parseFloat(getComputedStyle(el).opacity) > 0.05);
  for (let i = 0; i < things.length; i++) for (let j = i + 1; j < things.length; j++) {
    const a = body(things[i]), b = body(things[j]);
    const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left), oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    if (ox > 1 && oy > 1) bad.push('наезжают: ' + name(things[i]) + ' и ' + name(things[j]));
  }
  const card = stage.querySelector('.sp-card');
  if (card) { // шкала: всё внутри карточки, плашки не наезжают, оценка не задевает заголовок
    const c = R(card), pls = [...stage.querySelectorAll('.sp-pl:not(.cur)')].map(R);
    for (const el of stage.querySelectorAll('.sp-pl:not(.cur), .sp-rh, .sp-rv')) { const r = R(el); if (r.left < c.left + 2 || r.right > c.right - 2 || r.top < c.top + 2 || r.bottom > c.bottom - 2) bad.push('вне карточки: ' + name(el)); }
    for (let i = 1; i < pls.length; i++) if (pls[i].left < pls[i - 1].right + 1) bad.push('плашки шкалы наезжают');
    if (pls.length !== 10) bad.push('плашек шкалы не десять');
    if (R(stage.querySelector('.sp-rv')).left < R(stage.querySelector('.sp-rh')).right + 6) bad.push('оценка наезжает на заголовок');
  }
  // 6. стрелки: сплошные, не перечёркивают подписи и не пересекаются; кончаются у кружка дня
  const boxes = [...stage.querySelectorAll('.sp-chip, .sp-say, .sp-wd, .sp-gem, .sp-moon')].map(R);
  const lines = [...stage.querySelectorAll('.sp-arr path[data-w]')];
  const pts = lines.map((p) => {
    const L = p.getTotalLength(), m = p.getScreenCTM(), out = [];
    for (let i = 0; i <= 24; i++) { const q = p.getPointAtLength(L * i / 24); out.push({ x: q.x * m.a + m.e, y: q.y * m.d + m.f, k: i / 24 }); }
    return out;
  });
  lines.forEach((p, n) => {
    const cs = getComputedStyle(p);
    if (cs.strokeDasharray !== 'none') { const d = cs.strokeDasharray.split(/[ ,]+/).map(parseFloat); if (!(d[1] > d[0])) bad.push('стрелка: промежуток штриха не длиннее линии'); }
    if (cs.strokeLinecap !== 'round') bad.push('стрелка: концы не круглые');
    for (const q of pts[n]) if (q.k > 0.14 && q.k < 0.9) for (const b of boxes) if (q.x > b.left && q.x < b.right && q.y > b.top && q.y < b.bottom) { bad.push('стрелка ' + (n + 1) + ' перечёркивает подпись'); break; }
    const end = pts[n][24], days = [...stage.querySelectorAll('.sp-day')].map(R);
    const near = days.some((d) => { const cx = (d.left + d.right) / 2, cy = (d.top + d.bottom) / 2, dist = Math.hypot(end.x - cx, end.y - cy) - d.width / 2; return dist > -2 && dist < 12 * u; });
    if (!near) bad.push('стрелка ' + (n + 1) + ' кончается не у кружка');
    for (let k = n + 1; k < lines.length; k++) for (const a of pts[n]) for (const b of pts[k]) if (Math.hypot(a.x - b.x, a.y - b.y) < 6 * u) { bad.push('стрелки ' + (n + 1) + ' и ' + (k + 1) + ' сходятся'); return; }
  });
  return { bad: [...new Set(bad)].slice(0, 10), u, scene: +sp.dataset.scene, land };
}
const SCENES = ['Две половинки', 'Шкала', 'Неделя', 'День отдыха', 'Что влияло', 'Один день не решает', 'Каток', 'Заметка', 'Месяц', 'Какао вечером', 'Дышим вместе', 'Круглый год'];
async function splashView() {
  console.log('Заставка на всех экранах:');
  // --- последний кадр каждой сцены на каждом экране ---
  for (const [sz, w, h, mouse] of SIZES) {
    for (let n = 1; n <= SCENES.length; n++) {
      const T = await open([w, h], { doc: demo(10, NOW), splash: true, mouse: !!mouse, url: URL0 + '?scene=' + n, tag: 'заставка ' + sz });
      await T.page.evaluate(() => { window.__splash.seek(9600); document.querySelector('#splash').classList.add('can'); });
      await T.page.waitForTimeout(750);
      const r = await T.page.evaluate(splashProbe);
      ok(r.scene === n && !r.bad.length, 'заставка ' + sz + ', сцена ' + n + ' «' + SCENES[n - 1] + '»: всё на экране, по центру, ничего не наезжает', r.bad.join('; '));
      await T.shot('splash-' + sz + '-' + n);
      await T.close();
    }
  }
  if (QUICK) { // в быстрой проверке — ещё экраны из задания владельца, по одной сцене
    for (const [sz, w, h, n] of [['i15', 393, 852, 5], ['small', 320, 568, 2], ['android', 360, 640, 6], ['mini', 744, 1133, 4]]) {
      const T = await open([w, h], { doc: demo(10, NOW), splash: true, url: URL0 + '?scene=' + n, tag: 'заставка ' + sz });
      await T.page.evaluate(() => { window.__splash.seek(9600); document.querySelector('#splash').classList.add('can'); });
      await T.page.waitForTimeout(750);
      const r = await T.page.evaluate(splashProbe);
      ok(r.scene === n && !r.bad.length, 'заставка ' + sz + ', сцена ' + n + ': всё на экране', r.bad.join('; '));
      await T.shot('splash-' + sz + '-' + n);
      await T.close();
    }
  }
}
async function splash() {
  console.log('Заставка по времени:');
  const pnow = (P) => P.evaluate(() => performance.now());
  const until = async (P, ms) => { const t = await pnow(P); if (t < ms) await P.waitForTimeout(ms - t); };
  const on = (P) => P.evaluate(() => !!document.querySelector('#splash:not(.out)') && window.__splash.on);
  // --- сцена строится по шагам; анимируются только transform и opacity (у стрелок — ещё штрих) ---
  for (let n = 1; n <= SCENES.length; n++) {
    const T = await open([393, 852], { doc: demo(10, NOW), splash: true, url: URL0 + '?scene=' + n, tag: 'заставка шаги' }), P = T.page;
    const seen = [];
    for (const ms of [250, 1500, 2700, 3900, 5100, 6600]) {
      await P.evaluate((ms) => window.__splash.seek(ms), ms);
      await P.waitForTimeout(60);
      seen.push(await P.evaluate(() => [...document.querySelectorAll('.sp-stage [data-p], .sp-stage [data-f], .sp-stage [data-rise], .sp-stage [data-say], .sp-stage [data-cur], .sp-stage [data-w]')]
        .filter((e) => parseFloat(getComputedStyle(e).opacity) > 0.5).length));
      if (n === 1 || ms === 3900) await T.shot('splash-step-' + n + '-' + ms);
    }
    const total = await P.evaluate(() => document.querySelectorAll('.sp-stage [data-p], .sp-stage [data-f], .sp-stage [data-rise], .sp-stage [data-say], .sp-stage [data-cur], .sp-stage [data-w]').length);
    ok(seen[0] <= 1 && seen.every((x, i) => !i || x >= seen[i - 1]) && new Set(seen).size >= 4 && seen[5] === total, 'сцена ' + n + ' строится по шагам (' + seen.join(' → ') + ' из ' + total + ')');
    const st = await P.evaluate(() => {
      const sp = document.querySelector('#splash'), props = new Set();
      for (const a of sp.getAnimations({ subtree: true })) if (a.effect && a.effect.getKeyframes) for (const k of a.effect.getKeyframes()) for (const p of Object.keys(k)) if (!['offset', 'computedOffset', 'easing', 'composite'].includes(p)) props.add(p);
      window.__splash.seek(100);
      const dots = [...sp.querySelectorAll('.sp-arr path, .sp-wire path')].filter((p) => parseFloat(getComputedStyle(p).opacity) > 0).length; // до своей секунды стрелки не видно совсем
      return { props: [...props].sort(), dots };
    });
    ok(st.props.every((p) => ['opacity', 'transform', 'strokeDashoffset'].includes(p)), 'сцена ' + n + ': анимируются только transform и opacity (у стрелок — штрих)', st.props.join(', '));
    ok(st.dots === 0, 'сцена ' + n + ': до начала стрелки скрыты совсем (нет точек)');
    await T.close();
  }

  // --- по времени: касание до 5-й секунды не действует, потом закрывает; без касания — сама через 10 с ---
  let T = await open([393, 852], { doc: demo(10, NOW), splash: true, url: URL0 + '?scene=1', tag: 'заставка время', dpr: 2 }), P = T.page;
  ok(await on(P), 'при запуске — заставка');
  await until(P, 1200);
  await P.touchscreen.tap(196, 400);
  await P.waitForTimeout(200);
  ok(await on(P), 'касание на 1-й секунде заставку не закрывает');
  await until(P, 2600); await T.shot('splash-run-2600');
  await until(P, 4500);
  ok(await P.evaluate(() => !window.__splash.can && getComputedStyle(document.querySelector('.sp-hint')).opacity === '0'), 'до 5-й секунды «Коснитесь, чтобы начать» не видно');
  await P.touchscreen.tap(196, 780);
  await P.waitForTimeout(150);
  ok(await on(P), 'касание на 4,5 секунде заставку не закрывает');
  await until(P, 5900);
  ok(await P.evaluate(() => window.__splash.can && parseFloat(getComputedStyle(document.querySelector('.sp-hint')).opacity) > 0.9), 'после 5-й секунды появилось «Коснитесь, чтобы начать»');
  eq(await T.text('.sp-hint'), 'Коснитесь, чтобы начать', 'на сенсорном экране подсказка — «Коснитесь, чтобы начать»');
  await T.shot('splash-run-hint');
  await P.touchscreen.tap(196, 400);
  ok(await P.evaluate(() => !window.__splash.on), 'касание после подсказки сразу открывает приложение');
  await P.waitForTimeout(650);
  ok(await P.locator('#splash').count() === 0 && await P.isVisible('#rate-food'), 'заставка ушла, под ней — «Сегодня»');
  await T.rate('food', 7);
  eq((await T.day(TODAY)).food, 7, 'после заставки приложение работает');
  await T.close();

  T = await open([393, 852], { doc: demo(10, NOW), splash: true, tag: 'заставка сама' }); P = T.page;
  await until(P, 9500);
  ok(await on(P), 'на 9,5 секунде заставка ещё на экране');
  await P.waitForFunction(() => !document.querySelector('#splash'), null, { timeout: 4000 }).catch(() => {});
  const gone = await pnow(P);
  ok(await P.locator('#splash').count() === 0 && gone > 9900 && gone < 11400, 'без касания заставка закрылась сама через 10 с (' + (gone / 1000).toFixed(1) + ')');
  await T.close();

  // --- сцены вперемешку и без повторов, пока не показаны все; ?scene= — нужная ---
  T = await open([393, 852], { doc: demo(10, NOW), splash: true, tag: 'заставка сцены' }); P = T.page;
  const N = SCENES.length, seq = [await P.evaluate(() => window.__splash.scene)];
  eq(await P.evaluate(() => window.__splash.names), SCENES, 'сцен двенадцать, прежние шесть — на своих местах');
  for (let i = 1; i < N * 2; i++) { await P.reload(); await P.waitForTimeout(60); seq.push(await P.evaluate(() => window.__splash.scene)); }
  ok(new Set(seq.slice(0, N)).size === N && new Set(seq.slice(N)).size === N && seq.every((x, i) => !i || x !== seq[i - 1]), 'сцены не повторяются, пока не показаны все (' + seq.join(' ') + ')');
  await P.goto(URL0 + '?scene=12'); await P.waitForTimeout(80);
  eq(await P.evaluate(() => window.__splash.scene), 12, '?scene=12 — двенадцатая сцена');
  // до версии 12 на устройстве лежал номер прошлой сцены; испорченная запись тоже не мешает
  for (const old of ['3', '{"left":"x"}', 'null', '99']) {
    await P.goto(URL0 + '?splash=0'); await P.evaluate((v) => localStorage.setItem('bal:splash', v), old);
    await P.goto(URL0); await P.waitForTimeout(80);
    const r = await P.evaluate(() => [window.__splash.on, window.__splash.scene]);
    ok(r[0] && r[1] >= 1 && r[1] <= N && r[1] !== (old === '3' ? 3 : 0), 'прежняя запись о заставке «' + old + '» — сцена выбрана (' + r[1] + ')');
  }
  await T.close();

  // --- «уменьшение движения»: сразу последний кадр ---
  for (const n of [3, 4]) {
    T = await open([393, 852], { doc: demo(10, NOW), splash: true, reduced: true, url: URL0 + '?scene=' + n, tag: 'заставка без движения' }); P = T.page;
    const r = await P.evaluate(splashProbe);
    const rm = await P.evaluate(() => {
      const sp = document.querySelector('#splash');
      return { still: sp.classList.contains('still'), run: sp.getAnimations({ subtree: true }).length, pic: !!sp.querySelector('.sp-ice.fb .zef-i'), mood: sp.querySelector('.zef').dataset.m, hint: getComputedStyle(sp.querySelector('.sp-hint')).opacity, bar: getComputedStyle(sp.querySelector('.sp-bar i')).transform };
    });
    ok(rm.still && rm.run === 0 && !r.bad.filter((b) => !/Коснитесь/.test(b)).length && rm.pic && rm.mood === (n === 3 ? 'joy' : 'sleep') && rm.hint === '0',
      '«уменьшение движения», сцена ' + n + ': сразу последний кадр, без анимаций', JSON.stringify(rm) + ' ' + r.bad.join('; '));
    await T.shot('splash-reduced-' + n);
    if (n === 3) {
      await P.touchscreen.tap(196, 400); await P.waitForTimeout(100);
      ok(await on(P), '«уменьшение движения»: касание до 5-й секунды не действует');
      await until(P, 5400);
      await P.touchscreen.tap(196, 400); await P.waitForTimeout(80);
      ok(await P.locator('#splash').count() === 0, '«уменьшение движения»: после 5-й секунды касание открывает приложение');
    }
    await T.close();
  }

  for (const n of [7, 8, 9, 10, 11, 12]) {
    T = await open([393, 852], { doc: demo(10, NOW), splash: true, reduced: true, url: URL0 + '?scene=' + n, tag: 'заставка без движения ' + n }); P = T.page;
    const r = await P.evaluate(splashProbe), run = await P.evaluate(() => document.querySelector('#splash').getAnimations({ subtree: true }).length);
    ok(!run && !r.bad.filter((b) => !/Коснитесь/.test(b)).length, '«уменьшение движения», сцена ' + n + ': сразу последний кадр', run + ' ' + r.bad.join('; '));
    await T.shot('splash-reduced-' + n);
    await T.close();
  }

  // --- заставки нет после самообновления и по ?splash=0 ---
  T = await open([393, 852], { doc: demo(10, NOW), splash: true, url: URL0 + '?v=2026-01-01%C2%B7aaaaaaaa', tag: 'заставка v' }); P = T.page;
  ok(await P.locator('#splash').count() === 0 && await P.evaluate(() => !window.__splash.on) && await P.isVisible('#rate-food'), 'после самообновления (?v=) заставки нет');
  await P.goto(URL0 + '?splash=0'); await P.waitForTimeout(150);
  ok(await P.locator('#splash').count() === 0, '?splash=0 — без заставки');
  await T.close();

  // --- приложение ещё грузится: подсказки нет, касание не действует ---
  T = await open([393, 852], { doc: demo(10, NOW), splash: true, tag: 'заставка загрузка' }); P = T.page;
  await P.addInitScript(() => { window.__holdSplash = true; });
  await P.reload();
  await P.waitForFunction(() => window.__splash.t0 && performance.now() - window.__splash.t0 > 5600); // секунды — от начала движения
  ok(await P.evaluate(() => window.__splash.t0 < 3500), 'приложение грузится долго — сцена всё равно началась', String(await P.evaluate(() => Math.round(window.__splash.t0))));
  await P.touchscreen.tap(196, 400); await P.waitForTimeout(120);
  ok(await on(P) && await P.evaluate(() => !window.__splash.can), 'пока приложение не загрузилось, «Коснитесь» нет и касание не действует');
  await P.evaluate(() => window.__splash.ready());
  await P.waitForTimeout(300);
  ok(await P.evaluate(() => window.__splash.can), 'загрузилось — подсказка появилась');
  await P.touchscreen.tap(196, 400);
  ok(await P.evaluate(() => !window.__splash.on), 'и касание открывает приложение');
  await T.close();

  // --- клавиатура: под заставкой клавиши до приложения не доходят, Enter после подсказки открывает ---
  T = await open([1470, 956], { doc: demo(10, NOW), splash: true, mouse: true, tag: 'заставка клавиши' }); P = T.page;
  await P.keyboard.press('ArrowLeft'); await P.keyboard.press('Enter');
  await P.waitForTimeout(150);
  ok(await on(P) && (await T.shown()) === TODAY, 'клавиши под заставкой день не листают, Enter раньше времени не закрывает');
  await P.mouse.click(700, 400); await P.waitForTimeout(100);
  ok(await on(P), 'щелчок мышью до 5-й секунды не закрывает');
  await until(P, 5400);
  eq(await T.text('.sp-hint'), 'Нажмите, чтобы начать', 'с мышью подсказка — «Нажмите, чтобы начать»');
  await P.keyboard.press('Enter');
  ok(await P.evaluate(() => !window.__splash.on), 'Enter после подсказки открывает приложение');
  await P.waitForTimeout(600);
  await P.keyboard.press('ArrowLeft'); await P.waitForTimeout(500);
  eq(await T.shown(), YDAY, 'после заставки клавиши снова работают');
  await T.close();

  // --- вопрос после полуночи ждёт, пока заставка уйдёт ---
  const dn = demo(10, NOW); delete dn.days[TODAY];
  T = await open([393, 852], { doc: dn, splash: true, now: at('2026-12-21T01:30:00'), tag: 'заставка ночь' }); P = T.page;
  await P.waitForTimeout(1200);
  ok(await on(P) && await P.locator('.sheet').count() === 0, 'пока заставка на экране, вопроса «Это за…?» нет');
  await P.evaluate(() => window.__splash.finish());
  await P.waitForTimeout(1300);
  ok(await P.locator('.sheet').count() === 1 && /Это за 20 декабря/.test(await T.text('.sheet')), 'заставка ушла — вопрос после полуночи появился');
  await T.close();

  // --- поворот экрана во время заставки: сцена подстраивается ---
  T = await open([428, 926], { doc: demo(10, NOW), splash: true, url: URL0 + '?scene=5', tag: 'заставка поворот' }); P = T.page;
  await P.evaluate(() => window.__splash.seek(9600));
  await P.setViewportSize({ width: 926, height: 428 }); await P.waitForTimeout(250);
  let rr = await P.evaluate(splashProbe);
  ok(rr.land && !rr.bad.filter((b) => !/Коснитесь/.test(b)).length, 'поворот боком во время заставки: сцена слева, подписи справа, всё на экране', rr.bad.join('; '));
  await P.setViewportSize({ width: 428, height: 926 }); await P.waitForTimeout(250);
  rr = await P.evaluate(splashProbe);
  ok(!rr.land && !rr.bad.filter((b) => !/Коснитесь/.test(b)).length, 'и обратно', rr.bad.join('; '));
  await T.close();
}

// ======================================================================================================
// Копия в облаке: GitHub подменён (ghMock), ключи вымышленные.
async function cloud() {
  console.log('Копия в облаке:');
  const DAY = 86400000, A = KEY('A'), C = KEY('C');
  const GH = ghMock();
  let T = await open(PHONE, { doc: demo(30, NOW), gh: GH, ua: IPHONE_UA, tag: 'облако' }), P = T.page;
  const idle = (p) => (p || P).waitForFunction(() => !window.__cloud.busy);
  const top = '.sheet-wrap.on:last-of-type ';
  const wakeAt = async (t, p) => {
    p = p || P;
    await p.evaluate((x) => { window.__now = x; document.dispatchEvent(new Event('visibilitychange')); }, t);
    await p.waitForTimeout(300); await idle(p); await p.waitForTimeout(120);
  };
  const st = (p) => (p || P).evaluate(() => ({ on: window.__cloud.on, at: window.__cloud.at, err: window.__cloud.err, fresh: window.__cloud.fresh, gh: !!localStorage.getItem('bal:gh'), cloud: JSON.parse(localStorage.getItem('bal:cloud') || 'null') }));
  const tryKey = async (key, re, what) => {
    await P.fill(top + '.inp.key', key);
    await T.tap(top + '[data-a="cloud-connect"]');
    await P.waitForFunction(() => { const s = document.querySelector('.sheet-wrap.on:last-of-type'); return s && s.querySelector('.err') && !s.querySelector('[data-a="cloud-connect"][disabled]'); });
    ok(re.test(await T.text(top + '.err')) && !(await st()).gh, what, await T.text(top + '.err'));
  };

  // --- не подключено ---
  await T.tap('.tab[data-id="set"]');
  eq(await T.text('[data-a="cloud"] .val'), 'нет', 'в настройках: «Копия в облаке — нет»');
  await T.tap('[data-a="cloud"]');
  ok(/Раз в неделю/.test(await T.text(top + '.sheet')) && await P.locator(top + '.inp.key').count() === 1, 'окно: что это и поле для ключа');
  await tryKey('', /не похоже на ключ/, 'пустое поле — «не похоже на ключ»');
  await tryKey('мой ключ 12345', /не похоже на ключ/, 'не ключ — «не похоже на ключ»');
  eq(GH.log.length, 0, 'пока ключ не похож на ключ, в сеть приложение не ходит');
  await tryKey(KEY('B'), /не подошёл/, 'чужой ключ — «Ключ не подошёл»');
  await tryKey(KEY('N'), /не видит хранилище/, 'ключ без доступа к хранилищу — «не видит хранилище»');
  GH.net = false;
  await tryKey(A, /Нет связи/, 'нет связи — «Нет связи», ключ не запомнен');
  GH.net = true; GH.down = true;
  await tryKey(A, /не отвечает/, 'хранилище не отвечает — так и сказано');
  GH.down = false;
  await look(T, 'cl-01-error');

  // --- верный ключ: первая копия сразу ---
  const local0 = await T.doc();
  await P.fill(top + '.inp.key', '  ' + A.slice(0, 30) + ' \n' + A.slice(30) + '  ');
  await T.tap(top + '[data-a="cloud-connect"]');
  await P.waitForFunction(() => window.__cloud.on && window.__cloud.at && !window.__cloud.busy);
  await P.waitForTimeout(300);
  const names = GH.names();
  ok(names.length === 1 && /^iphone-[A-Za-z0-9]{6}\.json$/.test(names[0]), 'верный ключ (вставлен с пробелами): первая копия сохранена сразу, файл — по устройству', names.join());
  const mine = names[0];
  let copy = GH.json(mine);
  ok(copy.app === 'balance' && copy.v === 1 && copy.device === 'iPhone' && /^\d{4}-\d\d-\d\dT/.test(copy.saved), 'копия в облаке — того же вида, что копия в файл');
  eq(copy.doc, local0, 'в копии — те же записи, что на устройстве');
  eq(GH.messages[0], 'Копия 2026-12-20 · iPhone', 'подпись копии: день и устройство');
  ok(!/github_pat|ghp_/.test(GH.files[mine].text) && !/github_pat/.test(GH.messages.join()), 'ключа в копии и в её подписи нет');
  ok(!(await P.content()).includes(A) && !JSON.stringify(await T.doc()).includes('github_pat'), 'ключа нет ни на странице, ни в записях');
  ok(await P.evaluate((k) => Object.keys(localStorage).filter((x) => localStorage.getItem(x).includes(k)).join() === 'bal:gh', A), 'ключ хранится только в одном месте на устройстве');
  ok(!('token' in (await P.evaluate(() => window.__cloud))) && !JSON.stringify(await P.evaluate(() => Object.assign({}, window.__cloud))).includes('github_pat'), 'снаружи ключ не виден');
  eq(GH.stray, [], 'запросы идут только в хранилище копий');
  ok([...GH.auths].every((a) => /^github_pat_/.test(a)), 'каждый запрос — с ключом');
  ok(/Облако подключено/.test(await T.text('#toast')), 'сообщение «Облако подключено»');
  let txt = await T.text(top + '.sheet');
  ok(/Последняя копия\s*20 декабря, 14:00/.test(txt) && /когда записи изменятся/.test(txt) && /iPhone/.test(txt), 'окно: когда последняя копия и когда следующая', txt);
  ok(await P.locator(top + '[data-a="cloud-save"]').count() === 1 && await P.locator(top + '[data-a="cloud-load"]').count() === 1 && await P.locator(top + '[data-a="cloud-off"]').count() === 1, 'кнопки: сохранить сейчас, восстановить, отключить');
  await look(T, 'cl-02-on', { wait: 3400 });
  await P.keyboard.press('Escape'); await P.waitForTimeout(400);
  eq(await T.text('[data-a="cloud"] .val'), '20 декабря', 'в настройках — день последней копии');
  ok(/раз в неделю копия сама сохраняется в облако/.test(await T.text('.set-wrap > .hint')), 'подпись в настройках — про облако');
  await T.tap('[data-a="how"]');
  ok(/Раз в неделю копия сама сохраняется в облако/.test(await T.text(top + '.sheet')), '«Как это устроено» — тоже');
  await P.keyboard.press('Escape'); await P.waitForTimeout(400);

  // --- раз в неделю и только если записи менялись ---
  let n = GH.puts();
  await P.reload(); await P.waitForTimeout(2300); await idle();
  ok((await st()).on && GH.puts() === n, 'после перезапуска облако подключено, лишней копии нет');
  await wakeAt(NOW + 3600000);
  eq(GH.puts(), n, 'вернулась через час, ничего не меняла — копии нет');
  await T.tap('.tab[data-id="today"]');
  await T.rate('food', 3); await P.waitForTimeout(1500);
  if (await P.locator('.mile').count()) await T.tap('.mile [data-a="mile-ok"].btn');
  await wakeAt(NOW + 2 * 3600000);
  ok(GH.puts() === n && !(await st()).fresh, 'поставила оценку в тот же день — копия подождёт недели');
  await T.tap('.tab[data-id="set"]'); await T.tap('[data-a="cloud"]');
  ok(/Следующая\s*после 27 декабря/.test(await T.text(top + '.sheet')), 'окно: следующая копия — после 27 декабря', await T.text(top + '.sheet'));
  await P.keyboard.press('Escape'); await P.waitForTimeout(400);
  await wakeAt(NOW + 6 * DAY);
  eq(GH.puts(), n, 'через 6 дней — ещё рано');
  await wakeAt(NOW + 7 * DAY + 60000);
  ok(GH.puts() === n + 1 && GH.names().length === 1 && GH.json(mine).doc.days[TODAY].food === 3 && (await st()).fresh, 'через неделю копия обновилась сама: тот же файл, в нём новая оценка');
  eq(GH.messages[GH.messages.length - 1], 'Копия 2026-12-27 · iPhone', 'подпись новой копии');
  await wakeAt(NOW + 30 * DAY);
  eq(GH.puts(), n + 1, 'записи не менялись — новой копии нет и через месяц');

  // --- копию только что меняли с другого места: повтор со свежим номером ---
  const edit = (v) => P.evaluate((x) => { setScore(todayStr(), 'food', x); }, v);
  await edit(5); GH.conflict = 1; n = GH.puts();
  await wakeAt(NOW + 40 * DAY);
  ok(GH.puts() === n + 2 && (await st()).fresh, 'конфликт записи — приложение повторило и сохранило');

  // --- нет связи: копия не теряется, уходит, когда связь вернулась ---
  await edit(6); GH.net = false;
  let was = (await st()).at, len = GH.log.length;
  await wakeAt(NOW + 50 * DAY);
  let s = await st();
  ok(GH.log.length > len && s.at === was && !s.err && !s.fresh, 'без связи копия не сохранилась, ошибки на экране нет');
  len = GH.log.length;
  await wakeAt(NOW + 50 * DAY + 600000);
  eq(GH.log.length, len, 'через 10 минут повторной попытки нет (не чаще раза в час)');
  GH.net = true;
  await P.evaluate(() => window.dispatchEvent(new Event('online'))); await P.waitForTimeout(300); await idle();
  ok((await st()).fresh, 'связь вернулась — копия ушла сама');
  await edit(7); await T.ctx.setOffline(true); len = GH.log.length;
  await wakeAt(NOW + 60 * DAY);
  eq(GH.log.length, len, 'устройство знает, что сети нет, — запросов нет');
  await T.ctx.setOffline(false);
  await P.evaluate(() => window.dispatchEvent(new Event('online'))); await P.waitForTimeout(300); await idle();
  ok((await st()).fresh, 'сеть появилась — копия ушла');

  // --- ключ перестал работать ---
  GH.good.clear(); GH.good.add(C);
  await edit(8);
  await wakeAt(NOW + 70 * DAY);
  s = await st();
  ok(s.err === 'auth' && !s.fresh, 'ключ отозван — копия не сохранилась, это запомнено');
  eq(await T.text('[data-a="cloud"] .val'), 'нужен ключ', 'в настройках тихо: «нужен ключ»');
  ok(!(await P.locator('#toast.on').count()) && !(await P.locator('.sheet-wrap.on').count()), 'никаких окон и сообщений об ошибке сами не появляются');
  len = GH.log.length;
  await wakeAt(NOW + 71 * DAY);
  eq(GH.log.length, len, 'с негодным ключом приложение в сеть больше не ходит');
  await T.tap('[data-a="cloud"]');
  ok(/Ключ перестал работать/.test(await T.text(top + '.sheet')) && await P.locator(top + '.inp.key').count() === 1, 'окно: ключ перестал работать, поле для нового');
  await look(T, 'cl-03-key');
  await P.fill(top + '.inp.key', C);
  await T.tap(top + '[data-a="cloud-connect"]');
  await P.waitForFunction(() => window.__cloud.on && !window.__cloud.err && window.__cloud.fresh && !window.__cloud.busy);
  ok(GH.names().length === 1 && GH.names()[0] === mine && GH.json(mine).doc.days['2027-02-18'].food === 8, 'новый ключ — копия сохранена в тот же файл', GH.names().join());

  // --- «Сохранить сейчас» ---
  await edit(9); n = GH.puts();
  await P.waitForTimeout(3300);
  await T.tap(top + '[data-a="cloud-save"]');
  await P.waitForFunction(() => window.__cloud.fresh && !window.__cloud.busy);
  ok(GH.puts() === n + 1 && /Копия сохранена/.test(await T.text('#toast')), '«Сохранить сейчас» сохраняет сразу, не дожидаясь недели');

  // --- восстановить из облака: копии всех устройств складываются, чужие файлы не мешают ---
  const other = demo(6, at('2026-09-10T12:00:00'), { solid: true });
  other.factors.fTravel01 = { id: 'fTravel01', name: 'В дороге', emo: '🚗', g: '', k: 'yn', o: 30, u: 5 };
  GH.put('mac-abc123.json', { app: 'balance', v: 1, saved: '2026-09-10T04:00:00.000Z', device: 'Mac', doc: other });
  GH.files['README.md'] = { text: '# копии', sha: 'r1' };
  GH.files['pc-zzz999.json'] = { text: 'это не копия', sha: 'r2' };
  n = GH.puts();
  await T.tap(top + '[data-a="cloud-load"]');
  await P.waitForSelector('.sheet-wrap.on:last-of-type [data-a="load-yes"]');
  ok(/Восстановить из облака/.test(await T.text(top + '.sheet')), 'перед восстановлением — окно «Восстановить из облака»');
  eq(await P.locator(top + '.stat .val').allTextContents(), ['6', '0', '1'], 'показано, что изменится: 6 новых дней и фактор с другого устройства');
  await look(T, 'cl-04-restore');
  await T.tap(top + '[data-a="load-yes"]'); await P.waitForTimeout(500);
  let doc = await T.doc();
  ok(doc.days['2026-09-09'] && doc.factors.fTravel01 && doc.days['2027-03-01'].food === 9, 'записи другого устройства добавились, свои не пропали');
  ok(/добавлены/.test(await T.text('#toast')) && await P.locator('#toast [data-a="undo"]').count() === 1, 'восстановление можно отменить');
  await idle();
  eq(GH.puts(), n, 'сразу после восстановления лишней копии нет — уйдёт через неделю');
  const mac = GH.files['mac-abc123.json'].sha;

  // --- новое устройство: записи возвращаются из облака ---
  let T2 = await open([744, 1133], { started: true, gh: GH, ua: IPAD_UA.replace('Macintosh; Intel Mac OS X 10_15_7', 'iPad; CPU OS 18_1 like Mac OS X'), tag: 'облако: новое устройство' }), P2 = T2.page;
  await T2.tap('.tab[data-id="set"]'); await T2.tap('[data-a="cloud"]');
  await P2.fill(top + '.inp.key', C);
  await T2.tap(top + '[data-a="cloud-connect"]');
  await P2.waitForSelector('.sheet-wrap.on:last-of-type [data-a="load-yes"]');
  ok(/Восстановить из облака/.test(await T2.text(top + '.sheet')) && GH.puts() === n, 'новое устройство: после ключа сразу предложено вернуть записи; пустая копия в облако не ушла');
  const total = new Set(Object.keys(GH.json(mine).doc.days).concat(Object.keys(other.days))).size;
  eq((await P2.locator(top + '.stat .val').allTextContents())[0], String(total), 'в окне — все дни со всех устройств');
  await look(T2, 'cl-05-new-device');
  await T2.tap(top + '[data-a="load-yes"]');
  await P2.waitForFunction(() => window.__cloud.at && !window.__cloud.busy);
  doc = await T2.doc();
  ok(Object.keys(doc.days).length === total && doc.days['2026-09-09'] && doc.days[TODAY].food === 3, 'записи на новом устройстве восстановлены');
  ok(GH.names().some((x) => /^ipad-[A-Za-z0-9]{6}\.json$/.test(x)) && GH.files[mine] && GH.files['mac-abc123.json'].sha === mac, 'у нового устройства своя копия, чужие копии не тронуты', GH.names().join());
  await T2.close();

  // --- облако пустое, записей нет: первая копия — когда появится первая запись ---
  const GH2 = ghMock();
  T2 = await open(PHONE, { started: true, gh: GH2, ua: IPHONE_UA, tag: 'облако: пусто' }); P2 = T2.page;
  await T2.tap('.tab[data-id="set"]'); await T2.tap('[data-a="cloud"]');
  await P2.fill(top + '.inp.key', A);
  await T2.tap(top + '[data-a="cloud-connect"]');
  await P2.waitForFunction(() => window.__cloud.on && !document.querySelector('.sheet [data-a="cloud-connect"]'));
  await P2.waitForTimeout(500);
  ok(GH2.puts() === 0 && await P2.locator('.sheet-wrap.on').count() === 1 && /когда появятся записи/.test(await T2.text(top + '.sheet')), 'записей нет и облако пустое: копии нет, «следующая — когда появятся записи»');
  await P2.keyboard.press('Escape'); await P2.waitForTimeout(400);
  await T2.tap('.tab[data-id="today"]'); await T2.rate('food', 8); await P2.waitForTimeout(1300);
  await wakeAt(NOW + 60000, P2);
  ok(GH2.puts() === 1 && GH2.json(GH2.names()[0]).doc.days[TODAY].food === 8, 'появилась первая запись — первая копия ушла при следующем открытии');
  await T2.close();

  // --- отключить ---
  await P.waitForTimeout(3300);
  await T.tap(top + '[data-a="cloud-off"]');
  await look(T, 'cl-06-off-ask');
  await T.tap(top + '[data-a="ask-no"]'); await P.waitForTimeout(400);
  ok((await st()).on, '«Отмена» — облако осталось подключено');
  await T.tap(top + '[data-a="cloud-off"]');
  await T.tap(top + '[data-a="ask-yes"]'); await P.waitForTimeout(500);
  s = await st();
  ok(!s.on && !s.gh && !s.cloud, 'отключили: ключ с устройства стёрт');
  ok(/Раз в неделю/.test(await T.text(top + '.sheet')) && await P.locator(top + '.inp.key').count() === 1, 'окно снова предлагает подключить');
  await P.keyboard.press('Escape'); await P.waitForTimeout(400);
  eq(await T.text('[data-a="cloud"] .val'), 'нет', 'в настройках снова «нет»');
  ok(GH.files[mine] && Object.keys(await T.doc().then((d) => d.days)).length > 30, 'копии в облаке и записи на устройстве остались');
  await edit(4); len = GH.log.length;
  await wakeAt(NOW + 120 * DAY);
  eq(GH.log.length, len, 'после отключения приложение в хранилище не ходит');
  await T.close();

  // --- заставка: копия ждёт, пока она уйдёт ---
  const GH3 = ghMock();
  T = await open(PHONE, { doc: demo(12, NOW), gh: GH3, ua: IPHONE_UA, splash: true, keys: { gh: { token: A, dev: 'abc123', kind: 'iPhone' } }, tag: 'облако и заставка' }); P = T.page;
  await P.waitForTimeout(2600);
  eq(GH3.log.length, 0, 'пока на экране заставка, копия ждёт');
  await P.evaluate(() => window.__splash.finish());
  await P.waitForFunction(() => window.__cloud.at && !window.__cloud.busy);
  eq(GH3.names(), ['iphone-abc123.json'], 'заставка ушла — копия сохранилась');
  await T.close();

  // --- компьютер: мышь и клавиатура, Enter в поле подключает ---
  const GH4 = ghMock();
  T = await open([1470, 956], { doc: demo(12, NOW), gh: GH4, mouse: true, ua: IPAD_UA, tag: 'облако: компьютер' }); P = T.page;
  await T.tap('.tab[data-id="set"]'); await T.tap('[data-a="cloud"]');
  await T.tap(top + '.inp.key');
  await P.keyboard.type(A); await P.keyboard.press('Enter');
  await P.waitForFunction(() => window.__cloud.at && !window.__cloud.busy);
  ok(/^mac-[A-Za-z0-9]{6}\.json$/.test(GH4.names()[0]) && GH4.json(GH4.names()[0]).device === 'Mac', 'на компьютере: Enter в поле подключает, копия — «Mac»', GH4.names().join());
  ok(await P.evaluate(() => getComputedStyle(document.querySelector('.set-wrap')).display !== 'none'), 'экран настроек на месте');
  await look(T, 'cl-07-mac', { wait: 3400 });
  await T.close();
}

// ======================================================================================================
// Мелли в 3D: WebGL настоящий (SwiftShader) — живая везде, где должна, все движения, палец, окна, заставка, запасная картинка.
async function zef() {
  console.log('Мелли в 3D:');
  const S = (P) => P.evaluate(() => Object.assign(Zef.stats(), { live: Zef.live, act: Zef.act, mood: Zef.moodName }));
  const live = (P) => P.waitForFunction(() => Zef.live, null, { timeout: 8000 }).then(() => true, () => false);
  const home = (P, sel) => P.evaluate((s) => { const c = document.querySelector('.zef-cv'); return !!c && !!c.closest(s) && getComputedStyle(c.closest('[data-zefbox]').querySelector('.zef-i')).opacity === '0'; }, sel);
  const free = (P) => P.waitForFunction(() => !Zef.act, null, { timeout: 9000 }).catch(() => {});

  // приветствие: приезжает и машет; касание — ещё
  let T = await open(PHONE, { started: false, gl: true, dpr: 2, tag: '3D приветствие' }), P = T.page;
  ok(await live(P), 'приветствие: Мелли живая', await P.evaluate(() => String(Zef.err)));
  ok(await home(P, '.intro'), 'она на приветствии, картинка под ней убрана');
  ok(['enter', 'wave'].includes((await S(P)).act), 'приезжает и машет', (await S(P)).act);
  await P.waitForTimeout(2300);
  await look(T, 'zef-intro', { wait: 0 });
  await P.waitForTimeout(2500); await free(P);
  await P.tap('.intro-pet'); await P.waitForTimeout(120);
  ok(['boop', 'tickle', 'scarf', 'pat'].includes((await S(P)).act), 'касание — отвечает на него', (await S(P)).act);
  await T.tap('[data-a="start"]');
  ok(await live(P) && await home(P, '#tswipe .scene'), '«Начать» — она уже на льду «Сегодня»');
  await T.close();

  // «Сегодня»: реакция на каждую оценку своя, палец проминает, окна и поздравления
  T = await open(PHONE, { doc: demo(3, NOW, { bare: true }), gl: true, dpr: 2, keys: { miles: [] }, tag: '3D сегодня' }); P = T.page;
  ok(await live(P) && await home(P, '#tswipe .scene'), '«Сегодня»: Мелли живая');
  await free(P);
  const got = {};
  for (const v of [10, 9, 5, 3, 1]) {
    await P.evaluate((v) => { Zef.play('look'); applyScore('food', todayStr(), v, null); }, v);
    await P.waitForTimeout(60);
    got[v] = (await S(P)).act;
    await P.evaluate(() => Cheer.closeMile());
  }
  await P.evaluate(() => { Zef.play('axel'); }); await P.waitForTimeout(1300); // прервали прыжок — плавно, без рывка
  const jump = await P.evaluate(async () => { let was = Zef.stats(), m = 0; Zef.play('nod'); for (let i = 0; i < 14; i++) { await new Promise((r) => requestAnimationFrame(r)); const s = Zef.stats(); if (s.T > was.T) m = Math.max(m, Math.abs(s.y - was.y) / Math.max(0.016, s.T - was.T)); was = s; } return m; });
  ok(jump < 6, 'новое движение посреди прыжка — без рывка', String(jump));
  ok(new Set(Object.values(got)).size === 5 && ['axel', 'leap'].includes(got[10]) && ['hug', 'bighug'].includes(got[1]), 'на разные оценки — разные движения: ' + JSON.stringify(got));
  await P.waitForTimeout(1500); await P.evaluate(() => Cheer.closeMile()); await P.waitForTimeout(500); await free(P);
  const pb = await P.locator('#tswipe .pet').boundingBox();
  await T.touch('touchStart', pb.x + pb.width / 2, pb.y + pb.height * 0.45); await P.waitForTimeout(220);
  const dent = (await S(P)).dent;
  await T.shot('zef-press');
  await T.touch('touchEnd'); await P.waitForTimeout(1300);
  ok(dent > 0.08 && Math.abs((await S(P)).dent) < 0.03, 'под пальцем проминается, отпустили — расправляется', dent + ' → ' + (await S(P)).dent);
  await free(P);
  // частота: пока на неё смотрят — полная, потом вдвое реже
  await P.evaluate(() => { Zef.wake(); Zef.temper({ calm: true }); }); await P.waitForTimeout(1600);
  let slow = 0; for (let i = 0; i < 8; i++) { if ((await S(P)).calm) slow++; await P.waitForTimeout(120); }
  ok(!slow, 'после касания — полная частота, даже когда стоит спокойно', String(slow));
  await P.evaluate(() => { window.__seen = 300; });
  ok(await P.waitForFunction(() => Zef.stats().calm, null, { timeout: 12000 }).then(() => true, () => false), 'давно не трогали и стоит спокойно — вдвое реже');
  await P.evaluate(() => { delete window.__seen; Zef.wake(); }); await P.waitForTimeout(100);
  ok(!(await S(P)).calm, 'тронули — снова полная');
  // окно поверх — не рисуется; закрыли — ожила
  await P.evaluate(() => ACT.how()); await P.waitForTimeout(700);
  ok(!(await S(P)).raf, 'под открытым окном кадры не считаются');
  await P.evaluate(() => closeSheet()); await P.waitForTimeout(600);
  ok((await S(P)).raf, 'окно закрыли — снова движется');
  await P.evaluate(() => { TOUCHED = Date.now() - 200000; }); await P.waitForTimeout(400);
  ok(!(await S(P)).raf, 'экран две минуты не трогали — замерла, батарея не тратится');
  await T.tap('h1.dh'); await P.waitForTimeout(150);
  ok((await S(P)).raf, 'тронули — ожила');
  // окно серии: переезжает туда и возвращается
  await P.evaluate(() => Cheer.mileShow({ kind: 'log', n: 30 }));
  await P.waitForFunction(() => Zef.act === 'axel', null, { timeout: 3000 }).catch(() => {}); // здесь 3D рисует процессор: ждём сам прыжок, а не полсекунды
  ok(await live(P) && await home(P, '.mile-card') && (await S(P)).act === 'axel', 'окно серии: Мелли там и прыгает', (await S(P)).act);
  await P.waitForTimeout(700); await T.shot('zef-mile');
  await P.evaluate(() => Cheer.closeMile()); await P.waitForTimeout(700);
  ok(await live(P) && await home(P, '#tswipe .scene'), 'окно закрылось — она снова на «Сегодня»');
  // день листают: остаётся живой, на будущем дне спит
  await T.flick(1); await P.waitForTimeout(900);
  ok(await live(P) && (await S(P)).mood === 'sleep' && await home(P, '#tswipe .scene'), 'завтра: спит, живая');
  await T.shot('zef-sleep');
  await T.flick(-1); await P.waitForTimeout(900);
  ok(await live(P) && (await S(P)).mood !== 'sleep', 'вернулись — проснулась');
  // настройки, окно имени
  await T.tap('.tab[data-id="set"]'); await P.waitForTimeout(400);
  ok(await live(P) && await home(P, '.pet-card'), 'в настройках — живая');
  await T.tap('[data-a="pet-name"]'); await P.waitForTimeout(800);
  ok(await live(P) && await home(P, '.sheet'), 'в окне имени — живая');
  await P.evaluate(() => closeSheet()); await P.waitForTimeout(700);
  ok(await live(P) && await home(P, '.pet-card'), 'и обратно в карточку');
  await T.tap('.tab[data-id="cal"]'); await P.waitForTimeout(300);
  ok(!(await S(P)).raf && !(await S(P)).live, 'в календаре её нет — ничего не считается');
  // видеокарта забрала память (так бывает на телефоне): картинка, потом снова живая
  await T.tap('.tab[data-id="today"]'); await live(P);
  await P.evaluate(() => { window.__lose = document.querySelector('.zef-cv').getContext('webgl2').getExtension('WEBGL_lose_context'); window.__lose.loseContext(); });
  await P.waitForTimeout(300);
  ok(!(await S(P)).live && await P.evaluate(() => getComputedStyle(document.querySelector('#tswipe .zef-i')).opacity === '1'), 'видеопамять отобрали — на экране картинка');
  await P.evaluate(() => window.__lose.restoreContext());
  ok(await live(P) && await home(P, '#tswipe .scene'), 'вернули — снова живая');
  await T.close();

  // первый кадр живой совпадает с картинкой
  T = await open(PHONE, { doc: demo(3, NOW, { bare: true }), gl: true, dpr: 2, tag: '3D место' }); P = T.page;
  await live(P);
  const both = await P.evaluate(async () => { // живая и картинка — одна и та же поза на том же месте
    const el = document.querySelector('#tswipe .pet .zef'), im = el.querySelector('.zef-i');
    Zef.run(); Zef.mount(el, { mood: 'idle', idle: false }); Zef.seek(0.02);
    const cv = document.querySelector('.zef-cv'), A = cv.getBoundingClientRect(), B = im.getBoundingClientRect(), k = cv.width / A.width;
    const g = (draw) => { const c = document.createElement('canvas'); c.width = 159; c.height = 180; const x = c.getContext('2d'); x.fillStyle = '#251d40'; x.fillRect(0, 0, 159, 180); draw(x); return x.getImageData(0, 0, 159, 160).data; };
    const a = g((x) => x.drawImage(cv, (B.left - A.left) * k, (B.top - A.top) * k, B.width * k, B.height * k, 0, 0, 159, 180)), b = g((x) => x.drawImage(im, 0, 0, 159, 180));
    let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]);
    return s / a.length;
  });
  ok(both < 6, 'живая Мелли встаёт точно на место картинки', both.toFixed(2) + ' из 255');
  await T.close();

  // заставка: сцены с Мелли; после неё — «Сегодня», машет
  for (const n of [2, 3, 4, 6, 7, 8, 10, 11, 12]) {
    T = await open([393, 852], { doc: demo(10, NOW), splash: true, gl: true, dpr: 2, url: URL0 + '?scene=' + n, tag: '3D заставка ' + n }); P = T.page;
    ok(await live(P) && await home(P, '#splash'), 'заставка, сцена ' + n + ': Мелли живая');
    await P.evaluate(() => window.__splash.seek(9900)); await P.waitForTimeout(150);
    const inside = await P.evaluate(() => { // ничего не обрезано краем экрана
      const cv = document.querySelector('.zef-cv'), gl = cv.getContext('webgl2'), px = new Uint8Array(4 * cv.height);
      let bad = 0;
      for (const x of [0, cv.width - 1]) { gl.readPixels(x, 0, 1, cv.height, gl.RGBA, gl.UNSIGNED_BYTE, px); for (let i = 3; i < px.length; i += 4) if (px[i] > 90) { bad++; break; } }
      return bad;
    });
    ok(!inside, 'сцена ' + n + ': в конце она вся на экране');
    await T.shot('zef-splash-' + n);
    await P.evaluate(() => { Zef.run(); window.__splash.finish(); }); await P.waitForTimeout(1000);
    ok(await live(P) && await home(P, '#tswipe .scene'), 'сцена ' + n + ': заставка ушла — Мелли на «Сегодня»');
    ok((await S(P)).act === 'wave', 'и машет', (await S(P)).act);
    await T.close();
  }
  T = await open([393, 852], { doc: demo(10, NOW), splash: true, gl: true, url: URL0 + '?scene=1', tag: '3D заставка без неё' }); P = T.page;
  await P.waitForTimeout(700);
  ok(!(await S(P)).raf, 'сцена без Мелли: под заставкой ничего не считается');
  await P.evaluate(() => window.__splash.finish()); await P.waitForTimeout(500);
  ok(await live(P) && ['enter', 'wave'].includes((await S(P)).act), 'заставка ушла — Мелли приезжает', (await S(P)).act);
  await T.close();

  // «уменьшение движения» и устройство без 3D: картинка, без ошибок
  for (const [o, what] of [[{ reduced: true, gl: true }, '«уменьшение движения»'], [{}, 'устройство без 3D']]) {
    T = await open(PHONE, Object.assign({ doc: demo(3, NOW, { bare: true }), tag: '3D нет: ' + what }, o)); P = T.page;
    await T.rate('food', 9); await P.waitForTimeout(1300);
    await P.evaluate(() => Cheer.closeMile()); await P.waitForTimeout(300);
    await T.tap('#tswipe .pet');
    ok(!(await S(P)).live && await P.locator('.zef-cv').count() === 0 && await P.evaluate(() => { const i = document.querySelector('#tswipe .zef-i'); return i.naturalWidth > 100 && getComputedStyle(i).opacity === '1'; }), what + ': вместо живой — картинка');
    await T.close();
  }
}

// ---------- все движения: ничего не обрезано краем поля, фигура не ломается, в конце стоит на своём месте ----------
async function moves() {
  console.log('Движения Мелли:');
  const one = async (part) => {
    const T = await open(PHONE, { doc: demo(3, NOW, { bare: true }), gl: true, tag: 'движения ' + part }), P = T.page;
    await P.waitForFunction(() => Zef.live, null, { timeout: 8000 });
    const r = await P.evaluate(async (part) => {
      const cv = document.querySelector('.zef-cv'), gl = cv.getContext('webgl2'), bad = [], el = document.querySelector('#tswipe .pet .zef');
      const top = new Uint8Array(cv.width * 4 * 2), side = new Uint8Array(cv.height * 4 * 2);
      const solid = (px) => { let n = 0; for (let i = 3; i < px.length; i += 4) if (px[i] > 200) n++; return n; }; // искры и сердечки у края не в счёт
      const list = Zef.acts.filter((k, i) => k !== 'ride' && i % 2 === part); // ride — только для заставки: едет вдоль шкалы
      for (const k of list) {
        Zef.run(); Zef.mount(el, { mood: 'idle', idle: false });
        Zef.seek(0.05); Zef.play(k);
        let cut = 0, left = 0, bang = 0, fast = 0, sunk = 0, deep = 0, fly = 0, zoom = 0, t = 0.05, was = Zef.stats();
        while (Zef.act && t < 12) {
          t += 0.1; Zef.seek(t);
          gl.readPixels(0, cv.height - 2, cv.width, 2, gl.RGBA, gl.UNSIGNED_BYTE, top); if (solid(top) > 10) cut++;
          gl.readPixels(0, 0, 2, cv.height, gl.RGBA, gl.UNSIGNED_BYTE, side); if (solid(side) > 10) left++;
          const s = Zef.stats(); if (![s.x, s.y, s.ry, s.sq, s.bx].every(Number.isFinite)) bang++;
          if (k !== 'enter' && Math.abs(s.x - was.x) > 0.45) fast++;
          if (Math.abs(s.zoom - was.zoom) > 0.09) zoom++; // камера отъезжает и возвращается плавно, а не скачком
          if (s.ice < -0.012) sunk++; if (s.deep > 0.02) deep++; if (s.ice > 0.03 && s.y < 0.01) fly++; // коньки не тонут и не висят, варежки не в теле
          was = s;
        }
        Zef.seek(t + 0.8);
        const s = Zef.stats();
        if (cut) bad.push(k + ': голова за краем'); if (bang) bad.push(k + ': числа сломались'); if (fast) bad.push(k + ': рывок вбок'); if (zoom) bad.push(k + ': камера дёргается');
        if (sunk) bad.push(k + ': конёк подо льдом'); if (deep) bad.push(k + ': варежка в теле'); if (fly) bad.push(k + ': висит надо льдом');
        if (left > 1 && !['enter', 'lap'].includes(k)) bad.push(k + ': слева обрезано краем (' + left + ')'); // один кадр краешком варежки — не считается
        if (Math.abs(s.x) > 0.02 || Math.abs(s.y) > 0.02) bad.push(k + ': не вернулась на место (' + s.x.toFixed(2) + ', ' + s.y.toFixed(2) + ')');
        if (Math.abs(Math.sin(s.ry / 2)) > 0.03) bad.push(k + ': осталась повёрнутой');
        if (t >= 12) bad.push(k + ': не кончается');
        await new Promise((r) => setTimeout(r));
      }
      Zef.run();
      const known = [...Object.values(React.topics).flatMap((x) => x[0]), ...Object.values(React.days).flat(), ...Object.values(React.zones).map((x) => x[0])].filter((k) => !Zef.acts.includes(k));
      return { n: list.length, bad, known, lost: Topics.keys.filter((k) => !React.topics[k]) };
    }, part);
    await T.close();
    return r;
  };
  const all = await Promise.all([0, 1].map(one)), n = all.reduce((a, x) => a + x.n, 0), bad = all.flatMap((x) => x.bad);
  ok(n >= 60 && !bad.length, 'все движения (' + n + '): целиком в поле, без рывков, камера плавная, коньки на льду, варежки не в теле, в конце — на своём месте', bad.join('; '));
  ok(!all[0].known.length && !all[0].lost.length, 'у каждой темы заметки, касания и дня есть настоящее движение', JSON.stringify([all[0].known, all[0].lost]));
}

// ---------- реакции: заметка, факторы, касания, время суток ----------
async function react() {
  console.log('Реакции Мелли:');
  const PH = require('../tests/load.js').PHRASES;
  const from = (text, kind) => PH[kind].map((t) => t.replace('{name}', 'Мелли')).includes(text);
  const S = (P) => P.evaluate(() => ({ act: Zef.act, live: Zef.live, mood: Zef.moodName, at: Zef.at ? (Zef.at.closest('#island') ? 'плашка' : Zef.at.closest('#tswipe') ? 'сцена' : 'другое') : '', plate: document.querySelector('#island').classList.contains('on') }));
  const act = (P, list, ms) => P.waitForFunction((l) => l.includes(Zef.act), list, { timeout: ms || 4000 }).then(() => true, () => false);
  const free = (P) => P.waitForFunction(() => !Zef.act, null, { timeout: 12000 }).catch(() => {});
  const live = (P) => P.waitForFunction(() => Zef.live, null, { timeout: 8000 }).then(() => true, () => false);
  const write = async (T, text) => { await T.tap('#note'); await T.page.fill('#note', text); };
  const done = (P) => P.evaluate(() => document.activeElement.blur());
  // плашка появилась и ушла
  const gone = async (P) => { const on = (v) => P.waitForFunction((v) => document.querySelector('#island').classList.contains('on') === v, v, { timeout: 9000 }); await on(true).catch(() => {}); await on(false); };
  const jobs = [];

  // заметка: пишет — смотрит, дописала — отвечает по словам; Мелли не видно — плашкой, живая
  jobs.push(async () => {
    const T = await open(PHONE, { doc: demo(3, NOW, { bare: true }), gl: true, tag: 'заметка' }), P = T.page;
    await live(P); await free(P);
    await write(T, 'Сегодня день рождения подруги');
    ok((await S(P)).mood === 'watch', 'пишет заметку — Мелли смотрит на текст', (await S(P)).mood);
    await done(P);
    ok(await act(P, ['party']), 'в заметке день рождения — праздник', JSON.stringify(await S(P)));
    ok(from(await T.say(), 'n_party'), 'и фраза о празднике', await T.say());
    await P.waitForFunction(() => document.querySelector('#island').classList.contains('on'), null, { timeout: 3000 }).catch(() => {});
    let s = await S(P);
    ok(s.plate && s.at === 'плашка' && s.live, 'Мелли на экране не видно — отвечает плашкой, живая', JSON.stringify(s));
    await P.waitForTimeout(900); await T.shot('react-plate');
    await gone(P); await P.waitForTimeout(600);
    s = await S(P);
    ok(s.at === 'сцена' && s.live, 'плашка ушла — Мелли снова на катке', JSON.stringify(s));
    // дописала другое — отвечает на новое; ничего не поменяла — молчит
    await write(T, 'Сегодня день рождения подруги. Устала страшно'); await done(P);
    ok(await act(P, ['droop', 'comfort']), 'дописала «устала» — жалеет', JSON.stringify(await S(P)));
    await gone(P); await P.waitForTimeout(500);
    const was = await T.say();
    await T.tap('#note'); await done(P); await P.waitForTimeout(700);
    ok(await T.say() === was && !(await S(P)).plate, 'заметку только открыли и закрыли — молчит', await T.say());
    await write(T, 'Сегодня день рождения подруги. Устала страшно. Овсянка'); await done(P);
    ok(await act(P, ['jot']) && from(await T.say(), 'jot'), 'слова незнакомые — «Записала»', await T.say());
    await T.close();
  });
  // задумалась посреди заметки: знакомые слова — отвечает, незнакомые — не мешает
  jobs.push(async () => {
    const T = await open([834, 1194], { doc: demo(3, NOW, { bare: true }), gl: true, tag: 'заметка на планшете' }), P = T.page;
    await live(P); await free(P);
    await write(T, 'Овсянка'); await P.waitForTimeout(3700);
    ok((await S(P)).act !== 'jot', 'пишет незнакомое и думает — Мелли не перебивает', JSON.stringify(await S(P)));
    await P.fill('#note', 'Овсянка, потом была пробежка');
    ok(await act(P, ['run'], 6000), 'дописала «пробежка» — бежит рядом', JSON.stringify(await S(P)));
    const s = await S(P);
    ok(s.at === 'сцена' && !s.plate, 'Мелли видно — отвечает на месте, без плашки', JSON.stringify(s));
    await P.waitForTimeout(700); await T.shot('react-run');
    // дописала и сразу поставила оценку — отвечает на оценку
    await P.fill('#note', 'Овсянка, потом была пробежка. Болит голова');
    await T.rate('sport', 10); await P.waitForTimeout(700);
    ok(['axel', 'leap', 'party'].includes((await S(P)).act) || (await S(P)).at === 'другое', 'сразу после заметки поставила 10 — радуется оценке', JSON.stringify(await S(P)));
    ok((await T.day(TODAY)).note === 'Овсянка, потом была пробежка. Болит голова', 'заметка при этом сохранилась');
    await T.close();
  });
  // факторы: свои движения, снятый — молча, свой фактор узнаётся по названию
  jobs.push(async () => {
    const T = await open([1133, 744], { doc: demo(3, NOW), gl: true, tag: 'факторы' }), P = T.page;
    await live(P); await free(P);
    const fx = async (name, was) => P.evaluate(([n, w]) => { const f = Object.values(DOC.factors).find((x) => x.name === n && !x.d); const id = f ? f.id : addFactor({ name: n, emo: '', group: 'Жизнь', k: 'yn' }); setFactor(shownDay(), id, w); refresh(); return id; }, [name, was]);
    for (const [name, list] of [['Плохо спала', ['rubeyes', 'yawn']], ['Болею', ['wrap', 'sneeze']], ['Стресс', ['breathe']], ['Много работы', ['wipe']], ['Прогулка с собакой', ['snow', 'aww']]]) {
      const id = await fx(name, 0);
      await P.evaluate((id) => document.querySelector('#tswipe [data-a="fx"][data-id="' + id + '"]').click(), id);
      ok(await act(P, list, 1500), 'фактор «' + name + '» — ' + list.join(' или '), JSON.stringify(await S(P)));
    }
    const say = await T.say(), id = await fx('Болею', 1);
    await P.evaluate(() => Zef.play('look'));
    await P.evaluate((id) => document.querySelector('#tswipe [data-a="fx"][data-id="' + id + '"]').click(), id); await P.waitForTimeout(150);
    ok((await S(P)).act === 'look' && await T.say() === say, 'фактор сняли — молчит', JSON.stringify(await S(P)));
    const odd = await fx('Кварц', 0);
    await P.evaluate((id) => document.querySelector('#tswipe [data-a="fx"][data-id="' + id + '"]').click(), odd);
    ok(await act(P, ['nod'], 1500) && await T.say() === say, 'незнакомый фактор — просто кивает', JSON.stringify(await S(P)));
    await T.shot('react-factor');
    await T.close();
  });
  // касания: куда попал палец — тем и отвечает
  jobs.push(async () => {
    const T = await open(PHONE, { doc: demo(3, NOW, { bare: true }), gl: true, tag: 'касания' }), P = T.page;
    await live(P); await free(P);
    const b = await P.locator('#tswipe .pet .zef').boundingBox(), px = b.height / 2.15, cx = b.x + b.width / 2, ice = b.y + b.height - 0.27 * px;
    const spots = { pat: [0, 1.64], muff: [-0.46, 1.31], boop: [0.02, 1.26], scarf: [-0.1, 0.99], tickle: [-0.1, 0.72], kick: [0.12, 0.2], five: [0.76, 0.62] };
    for (const [k, [x, y]] of Object.entries(spots)) {
      await P.evaluate(() => Zef.mount(document.querySelector('#tswipe .pet .zef'), { mood: 'idle', idle: false })); await P.waitForTimeout(120);
      await P.touchscreen.tap(cx + x * px, ice - y * px); await P.waitForTimeout(90);
      ok((await S(P)).act === k, 'касание (' + x + '; ' + y + ') — ' + k, JSON.stringify(await S(P)));
      await P.waitForTimeout(700);
    }
    await P.waitForTimeout(5200);
    for (let i = 0; i < 7; i++) { await P.touchscreen.tap(cx, ice - 1.2 * px); await P.waitForTimeout(140); }
    ok((await S(P)).act === 'dizzy' && from(await T.say(), 'tapDizzy'), 'много касаний подряд — закружилась голова', JSON.stringify(await S(P)) + ' ' + await T.say());
    await P.waitForTimeout(800); await T.shot('react-dizzy');
    // сама себя занимает: через несколько секунд — новое движение, без повторов подряд
    const seen = await P.evaluate(() => { const el = document.querySelector('#tswipe .pet .zef'); Zef.mount(el, { mood: 'idle' }); const out = []; let was = '', t = 0; const gl = document.querySelector('.zef-cv').getContext('webgl2'), px = new Uint8Array(4); while (t < 150) { t += 0.5; Zef.seek(t); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); /* дождаться рисунка, иначе очередь видеокарты копится */ const a = Zef.act; if (a && a !== was) out.push([a, Math.round(t * 10) / 10]); was = a; } Zef.run(); return out; });
    const gaps = seen.slice(1).map((x, i) => x[1] - seen[i][1]);
    ok(seen.length >= 14 && Math.max(...gaps) < 13.5 && seen.every((x, i) => !i || x[0] !== seen[i - 1][0]), 'без касаний: за 2,5 минуты ' + seen.length + ' занятий, подряд не повторяются', JSON.stringify(seen));
    ok(new Set(seen.map((x) => x[0])).size >= 10 && seen.some((x) => ['spin', 'hop', 'turn', 'swan', 'dance', 'glide', 'leap', 'lap'].includes(x[0])), 'занятия разные, среди них трюки', String(new Set(seen.map((x) => x[0])).size));
    await T.close();
  });
  // время: утром потягивается, поздно клюёт носом; давно не было — соскучилась (один раз); небо над катком — по часам
  jobs.push(async () => {
    for (const [t, sky, list, what] of [['08:10', 't-morn', ['stretch'], 'утро: потягивается'], ['14:00', 't-day', null, 'день'], ['19:30', 't-eve', null, 'вечер'], ['22:40', 't-night', ['doze'], 'поздно: клюёт носом']]) {
      const T = await open(PHONE, { doc: demo(5, NOW), gl: true, now: at('2026-12-20T' + t + ':00'), tag: 'время ' + t }), P = T.page;
      ok(await P.evaluate((c) => document.querySelector('#tswipe .scene').classList.contains(c), sky), what + ' — небо ' + sky);
      if (list) ok(await act(P, list, 9000), what, JSON.stringify(await S(P)));
      await T.shot('react-' + sky);
      await T.close();
    }
  });
  jobs.push(async () => {
    const T = await open(PHONE, { doc: demo(5, at('2026-12-13T14:00:00')), gl: true, tag: 'разлука' }), P = T.page;
    ok(await act(P, ['missed'], 9000) && from(await T.say(), 'missed'), 'неделю не было отметок — рада встрече', await T.say());
    await T.shot('react-missed');
    await P.reload(); await P.waitForTimeout(600);
    ok(!from(await T.say(), 'missed'), 'второй раз за день об этом не говорит', await T.say());
    await T.close();
    // выключено в настройках — молчит обо всём, кроме касаний
    const doc = demo(3, NOW, { bare: true }); doc.set = { cheer: 0, u: 5 };
    const Q = await open(PHONE, { doc, gl: true, tag: 'без поздравлений' }), q = Q.page;
    await live(q); await free(q);
    const was = await Q.say();
    await write(Q, 'День рождения!'); await done(q); await q.waitForTimeout(900);
    ok(await Q.say() === was && !(await S(q)).plate && (await S(q)).act !== 'party', 'поздравления выключены — на заметку не отвечает', await Q.say());
    await Q.close();
  });
  const pick = ONLY.map((x) => /^react([1-3])$/.exec(x)).filter(Boolean).map((m) => +m[1]); // react1…react3 — по две проверки: можно запускать одновременно
  for (let i = 0; i < jobs.length; i += 2) if (!pick.length || pick.includes(i / 2 + 1)) await Promise.all(jobs.slice(i, i + 2).map((f) => f().catch((e) => ok(false, 'реакции оборвались', String(e && e.stack || e).split('\n').slice(0, 4).join(' | ')))));
}

// ---------- редкие случаи: полночь, отмена после других правок, две вкладки, заметка, вырез экрана ----------
async function edges() {
  console.log('Редкие случаи');
  const vis = (P, v, t) => P.evaluate(([v, t]) => { if (t) window.__now = t; Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')); }, [v, t]);
  // полночь прошла, а экран ещё не перерисован: отметка — в тот день, который на экране
  let T = await open(PHONE, { started: true, now: at('2026-12-20T23:59:30'), tag: 'полночь' });
  let P = T.page;
  await P.waitForTimeout(600); // стартовый вопрос про ночь уже позади
  await P.evaluate((t) => { window.__now = t; }, at('2026-12-21T00:00:20'));
  await T.rate('food', 8);
  eq((await T.day('2026-12-20')).food, 8, 'сразу после полуночи оценка идёт в день, который на экране');
  eq((await T.day('2026-12-21')).food, 0, 'в новый день, которого на экране нет, ничего не попало');
  await vis(P, 'visible');
  await P.waitForTimeout(500);
  eq(await T.shown(), '2026-12-21', 'потом экран переходит на новый день');
  ok(await P.isVisible('.sheet-wrap.on [data-a="night-yes"]'), 'и спрашивает, за какой день');
  await T.close();
  // пишет заметку в полночь — не перебиваем
  T = await open(PHONE, { started: true, now: at('2026-12-20T23:59:30'), tag: 'полночь, заметка' }); P = T.page;
  await T.tap('#note');
  await P.keyboard.type('дописываю');
  await vis(P, 'visible', at('2026-12-21T00:00:40'));
  await P.keyboard.type(' мысль');
  await P.evaluate(() => document.activeElement && document.activeElement.blur());
  eq((await T.day('2026-12-20')).note, 'дописываю мысль', 'заметку, которую пишут в полночь, не обрывает');
  await vis(P, 'visible');
  await P.waitForTimeout(400);
  eq(await T.shown(), '2026-12-21', 'заметка дописана — открылся новый день');
  await T.close();
  // телефон погас с курсором в заметке, утром открыла снова — уже новый день, вчерашняя заметка цела
  T = await open(PHONE, { started: true, now: at('2026-12-20T22:00:00'), tag: 'заметка на ночь' }); P = T.page;
  await T.tap('#note');
  await P.keyboard.type('спать');
  await vis(P, 'hidden'); await vis(P, 'visible', at('2026-12-21T09:00:00'));
  eq([await T.shown(), await P.inputValue('#note')], ['2026-12-21', ''], 'утром открыт новый день, хотя курсор оставался в заметке');
  eq((await T.day('2026-12-20')).note, 'спать', 'вчерашняя заметка на месте');
  // наступил новый день, пока было открыто окно
  await P.evaluate((t) => { ACT.how(); window.__now = t; }, at('2026-12-22T09:00:00'));
  await vis(P, 'visible');
  ok(await P.isVisible('.sheet-wrap.on'), 'открытое окно новый день не закрывает');
  await P.evaluate(() => closeSheet());
  await P.waitForTimeout(100);
  eq([await T.shown(), await T.text('.eyebrow')], ['2026-12-22', 'Вторник · 22 декабря'], 'окно закрыли — на экране новый день');
  await T.close();
  // открыла вчерашний день, вернулась через полдня — на экране сегодняшний
  T = await open(PHONE, { doc: demo(5, NOW), now: at('2026-12-20T08:00:00'), tag: 'возврат' }); P = T.page;
  await T.tap('.wd', 4);
  await P.waitForTimeout(600);
  eq(await T.shown(), '2026-12-18', 'открыт прошлый день');
  await vis(P, 'hidden'); await vis(P, 'visible', at('2026-12-20T08:20:00'));
  eq(await T.shown(), '2026-12-18', 'вернулась через 20 минут — день тот же');
  await vis(P, 'hidden'); await vis(P, 'visible', at('2026-12-20T20:00:00'));
  eq(await T.shown(), TODAY, 'вернулась вечером — открыт сегодняшний день');
  eq(await T.text('.dh'), 'Сегодня', 'и заголовок — «Сегодня»');
  await T.close();

  // место на устройстве кончилось: запасные копии уступают место записям, последняя остаётся
  T = await open(PHONE, { doc: demo(30, NOW), tag: 'нет места' }); P = T.page;
  const BAKS = ['2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', TODAY];
  // забить хранилище до отказа
  const fill = () => P.evaluate(() => { let n = 1 << 20, i = Object.keys(localStorage).length; while (n >= 1) { try { localStorage.setItem('чужое:' + i, 'x'.repeat(n)); i++; } catch (e) { n >>= 1; } } });
  const baks = () => P.evaluate(() => [JSON.parse(localStorage.getItem('bal:baks')), Object.keys(localStorage).filter((k) => k.startsWith('bal:bak:')).map((k) => k.slice(8)).sort()]);
  await P.evaluate((l) => { for (const d of l) localStorage.setItem('bal:bak:' + d, localStorage.getItem('bal:doc')); localStorage.setItem('bal:baks', JSON.stringify(l)); }, BAKS);
  await fill();
  await T.rate('food', 9);
  eq((await T.day(TODAY)).food, 9, 'места нет — оценка всё равно сохранилась');
  eq(await baks(), [BAKS.slice(1), BAKS.slice(1)], 'убрана только самая старая запасная копия');
  ok(!(await P.evaluate(() => document.querySelector('#toast').classList.contains('on'))), 'сообщения о нехватке места нет');
  // записи больше, чем освобождают все копии: последняя копия остаётся, сообщение появляется, прежние записи целы
  await fill();
  await P.evaluate(() => { for (let i = 0; i < 12; i++) DOC.days[Core.addDays('2026-10-01', i)] = Object.assign(Core.emptyDay(), { food: 5, note: 'а'.repeat(2000), u: 1 }); });
  await T.rate('sport', 7);
  eq(await baks(), [[TODAY], [TODAY]], 'последняя запасная копия не удаляется');
  ok((await T.text('#toast')).includes('не хватает места') && await P.evaluate(() => document.querySelector('#toast').classList.contains('on')), 'не помогло — появляется сообщение');
  eq((await T.day(TODAY)).food, 9, 'то, что было сохранено раньше, цело');
  await P.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('чужое:')) localStorage.removeItem(k); });
  await T.rate('sport', 8);
  eq([(await T.day(TODAY)).sport, (await T.day('2026-10-05')).food], [8, 5], 'место появилось — следующая правка сохраняет всё');
  await T.close();

  // «Отменить» возвращает только то, что убрали: оценка, поставленная после, остаётся
  T = await open(PHONE, { doc: demo(5, NOW), tag: 'отмена' }); P = T.page;
  await P.evaluate(() => { removeFactor('fStress01'); refresh(); });
  await T.rate('food', 9);
  await T.tap('#toast [data-a="undo"]');
  let doc = await T.doc();
  ok(!doc.factors.fStress01.d, 'фактор вернулся');
  eq((doc.days[TODAY] || {}).food, 9, 'оценка, поставленная после удаления, не пропала');
  await P.evaluate(() => { removeGroup('gLife001'); refresh(); });
  await T.rate('sport', 6);
  await T.tap('#toast [data-a="undo"]');
  doc = await T.doc();
  ok(!doc.groups.gLife001.d && doc.factors.fStress01.g === 'gLife001' && doc.factors.fWork0001.g === 'gLife001', 'группа вернулась вместе с факторами');
  eq((doc.days[TODAY] || {}).sport, 6, 'оценка, поставленная после удаления группы, не пропала');
  // отмена восстановления из копии возвращает всё целиком, поэтому после новой правки её не предлагаем
  await P.evaluate(() => { importDoc(Core.clean({ days: { '2026-11-01': { food: 5, u: 9 } } })); refresh(); toast('Записи из копии добавлены', { undo: true }); });
  await T.rate('food', 7);
  await P.waitForTimeout(300);
  ok(!(await P.evaluate(() => document.querySelector('#toast').classList.contains('on'))), 'после новой правки отмена восстановления не предлагается');
  await P.evaluate(() => undoLast());
  eq((await T.day(TODAY)).food, 7, 'и новая правка не теряется');

  // убранный фактор добавили снова — прошлые отметки с ним вернулись
  await P.evaluate(() => { for (const f of ['fBadSleep', 'fTired001']) removeFactor(f); DOC.days['2026-12-18'] = Object.assign(Core.emptyDay(), { food: 5, f: { fBadSleep: 1, fTired001: 3 }, u: 5 }); });
  await P.evaluate(() => { addPreset(0); addPreset(3); refresh(); });
  doc = await T.doc();
  ok(!doc.factors.fBadSleep.d && !doc.factors.fTired001.d, 'готовый фактор, который убирали, вернулся тот же');
  eq(Object.values(doc.factors).filter((f) => f.name === 'Плохо спала').length, 1, 'двойника не появилось');
  eq(doc.days['2026-12-18'].f, { fBadSleep: 1, fTired001: 3 }, 'прошлые отметки и сила на месте');

  // оценку сняли — похвала за неё не остаётся
  await P.evaluate(() => Cheer.closeMile()); // окно серии после прежних оценок
  await P.waitForTimeout(400);
  await T.rate('sport', 9);
  await P.waitForTimeout(1300);
  await P.evaluate(() => Cheer.closeMile());
  await P.waitForTimeout(400);
  const praise = await T.say();
  await T.rate('sport', 9);
  await P.waitForTimeout(200);
  eq((await T.day(TODAY)).sport, 0, 'повторное касание сняло оценку');
  ok((await T.say()) !== praise, 'оценку сняли — похвала за неё ушла', praise);
  await T.close();

  // заметка: текст не меняется сам, если показать его снова
  const NOTE = '\nСъела 3 г соли — и 2–3 печенья, 10 минут шла';
  T = await open(PHONE, { doc: { v: 1, days: { [TODAY]: { food: 6, note: NOTE, u: 1 } } }, tag: 'заметка' }); P = T.page;
  eq(await P.evaluate(() => document.querySelector('#note').value), NOTE, 'в поле заметки — ровно то, что написано');
  await T.tap('#note');
  await P.keyboard.press('End');
  await P.keyboard.type('!');
  await P.evaluate(() => { document.activeElement.blur(); });
  ok(!/[\u00A0\u2060]/.test((await T.day(TODAY)).note), 'невидимых знаков в заметке не прибавляется');
  // набрала и сразу что-то нажала (на iPhone поле при этом не теряет фокус)
  await T.tap('#note');
  await P.keyboard.type('ХВОСТ');
  await P.evaluate(() => refresh());
  await P.waitForTimeout(900);
  ok(/ХВОСТ/.test((await T.day(TODAY)).note), 'последние слова заметки не теряются при перерисовке');
  await T.close();

  // две вкладки: правка в одной видна в другой и не затирается
  T = await open([1470, 956], { mouse: true, doc: demo(5, NOW), tag: 'две вкладки' }); P = T.page;
  const P2 = await T.ctx.newPage();
  await P2.addInitScript((n) => { window.__now = n; window.__noSw = true; window.__noSplash = true; }, NOW);
  await P2.goto(URL0);
  await P2.waitForTimeout(300);
  const press = async (Q, sel, n) => { const b = await Q.locator(sel).nth(n).boundingBox(); await Q.mouse.click(b.x + b.width / 2, b.y + b.height / 2); }; // у плашек нет своих касаний: их ловит шкала
  await press(P2, '#rate-food .pl', 8);
  await P2.waitForTimeout(400);
  eq(await P.evaluate(() => document.querySelectorAll('#rate-food .pl.on').length), 9, 'оценка из соседней вкладки видна');
  await press(P, '#rate-sport .pl', 5);
  await P.waitForTimeout(200);
  doc = await T.doc();
  eq([doc.days[TODAY].food, doc.days[TODAY].sport], [9, 6], 'правки из двух вкладок не затирают друг друга');
  await P2.close();
  // окно серии: Escape закрывает, стрелки под ним дни не листают
  await P.evaluate(() => { document.activeElement.blur(); Cheer.closeMile(); });
  await P.waitForTimeout(1300);
  await P.evaluate(() => { Cheer.closeMile(); });
  await P.waitForTimeout(400);
  await P.evaluate(() => Cheer.mileShow({ kind: 'log', n: 7 }));
  await P.waitForTimeout(300);
  await P.keyboard.press('ArrowLeft');
  await P.waitForTimeout(600);
  eq(await T.shown(), TODAY, 'под окном серии стрелки дни не листают');
  await P.keyboard.press('Escape');
  await P.waitForTimeout(500);
  eq(await P.locator('.mile').count(), 0, 'Escape закрывает окно серии');
  await T.close();

  // страница ещё катится, палец остановил её на шкале — это не оценка
  T = await open(PHONE, { doc: demo(5, NOW), tag: 'остановка прокрутки' }); P = T.page;
  let mb = await T.box('#rate-sport .pl', 2);
  await P.evaluate(() => { window.scrollBy(0, 40); return new Promise((r) => requestAnimationFrame(() => r())); });
  await P.touchscreen.tap(mb.x, mb.y - 40);
  eq((await T.day(TODAY)).sport, 0, 'касание, которое остановило прокрутку, оценку не ставит');
  await P.waitForTimeout(250);
  await P.touchscreen.tap(mb.x, mb.y - 40); await P.waitForTimeout(100);
  eq((await T.day(TODAY)).sport, 3, 'а следующее — ставит');
  await P.evaluate(() => { Cheer.closeMile(); window.scrollTo(0, 0); }); await P.waitForTimeout(900);
  await P.evaluate(() => Cheer.closeMile()); await P.waitForTimeout(400);
  // второй палец посреди листания: день возвращается на место, а не застревает
  const c2 = await T.ctx.newCDPSession(P), sb = await P.locator('#tswipe .scene').boundingBox(), sy = sb.y + 90, left0 = await P.evaluate(() => document.querySelector('#tswipe').getBoundingClientRect().left);
  const pt = (type, pts) => c2.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i + 1 })) });
  await pt('touchStart', [[300, sy]]);
  for (let i = 1; i <= 6; i++) { await pt('touchMove', [[300 - i * 20, sy]]); await P.waitForTimeout(16); }
  await pt('touchStart', [[180, sy], [320, sy + 60]]); await P.waitForTimeout(40);
  await pt('touchMove', [[150, sy], [330, sy + 60]]); await pt('touchEnd', []);
  await P.waitForTimeout(600);
  eq([await T.shown(), await P.evaluate(() => document.querySelector('#tswipe').getBoundingClientRect().left), await P.locator('.pg-nb').count()], [TODAY, left0, 0], 'второй палец посреди листания — день вернулся на место');
  // окно открыли — страница под ним стоит, где стояла
  await T.tap('.tab[data-id="cal"]'); await P.waitForTimeout(300);
  await P.evaluate(() => window.scrollBy(0, -700)); await P.waitForTimeout(200);
  const y1 = await P.evaluate(() => scrollY);
  await T.tap('[data-a="cal-fx"]'); await P.waitForTimeout(400);
  eq(await P.evaluate(() => [scrollY, Math.round(document.querySelector('.cal-head').getBoundingClientRect().top)]), [y1, 0], 'открыли окно — календарь под ним не сдвинулся, шапка на месте');
  await P.evaluate(() => closeSheet()); await P.waitForTimeout(400);
  eq(await P.evaluate(() => scrollY), y1, 'закрыли — тоже');
  await T.close();
  // утреннее приветствие вечером меняется; фраза, оставшаяся с утра, уходит
  T = await open(PHONE, { doc: demo(5, NOW), now: at('2026-12-20T08:00:00'), tag: 'приветствие' }); P = T.page;
  const hi = await T.say();
  await vis(P, 'hidden'); await vis(P, 'visible', at('2026-12-20T10:30:00'));
  await P.evaluate((t) => { window.__now = t; }, at('2026-12-20T21:00:00')); await vis(P, 'visible');
  await P.waitForTimeout(300);
  ok((await T.say()) !== hi, 'утреннее «доброе утро» к вечеру сменилось', hi + ' → ' + await T.say());
  await T.rate('food', 9); await P.waitForTimeout(200);
  const said = await T.say();
  await vis(P, 'hidden'); await vis(P, 'visible', at('2026-12-20T21:45:00')); await P.waitForTimeout(300);
  ok((await T.say()) !== said, 'через 45 минут прежняя похвала не висит', said);
  await T.close();
  // оценка за вчера: без «сегодня» и «завтра» в фразе
  T = await open(PHONE, { doc: demo(0, NOW), tag: 'фразы за вчера' }); P = T.page;
  const wrong = await P.evaluate(() => { const bad = []; for (const k of ['foodHi', 'foodMid', 'foodLo', 'sportHi', 'sportMid', 'sportLo', 'rest']) for (let i = 0; i < 40; i++) { const t = phrase(k, true); if (!t || /сегодня|завтра/i.test(t)) bad.push(k + ': ' + t); } return bad; });
  eq(wrong, [], 'фразы за вчерашний день — без «сегодня» и «завтра»');
  // сила фактора: переключили на «было / не было» и обратно — отметки те же
  await P.evaluate(() => { DOC.days['2026-12-18'] = Object.assign(Core.emptyDay(), { food: 5, f: { fStress01: 3 }, u: 5 }); const f = DOC.factors.fStress01, o = (k) => ({ name: f.name, emo: f.emo, group: 'Жизнь', k }); saveFactor('fStress01', o('yn')); DOC = Core.clean(JSON.parse(JSON.stringify(DOC))); saveFactor('fStress01', o('lv')); });
  eq((await T.doc()).days['2026-12-18'].f, { fStress01: 3 }, 'силу фактора выключили и включили — прошлые отметки не потерялись');
  await T.close();
  // клавиши: под открытым окном шкала не меняется
  T = await open([1470, 956], { doc: demo(3, NOW), mouse: true, tag: 'клавиши под окном' }); P = T.page;
  await P.focus('#rate-food .meter');
  await P.evaluate(() => ACT.how()); await P.waitForTimeout(300);
  await P.evaluate(() => document.querySelector('#rate-food .meter').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })));
  eq((await T.day(TODAY)).food, 0, 'под открытым окном стрелки оценку не меняют');
  await T.close();

  // iPhone 12 Pro Max боком: вырез экрана слева не закрывает меню и записи
  T = await open([926, 428], { doc: demo(20, NOW), tag: 'вырез' }); P = T.page;
  const cdp = await T.ctx.newCDPSession(P);
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { left: 47, right: 47, bottom: 21 } });
  await P.waitForTimeout(300);
  for (const tab of ['today', 'cal', 'set']) {
    await P.evaluate((t) => go(t), tab);
    await P.waitForTimeout(250);
    const r = await P.evaluate(() => {
      const xs = (s) => [...document.querySelectorAll(s)].map((e) => e.getBoundingClientRect()).filter((r) => r.width);
      return { menu: Math.min(...xs('.tab .ic, .tab span').map((r) => r.left)), tabs: Math.max(...xs('.tab').map((r) => r.right)), left: Math.min(...xs('#app .card, #app .week, #app .cal-m, #app h1').map((r) => r.left)), right: Math.max(...xs('#app .card, #app .week, #app .cal-m').map((r) => r.right)) };
    });
    ok(r.menu >= 47, 'боком, ' + tab + ': меню не под вырезом', JSON.stringify(r));
    ok(r.left > r.tabs && r.right <= 926 - 47, 'боком, ' + tab + ': записи между меню и краем', JSON.stringify(r));
    await T.shot('edges-notch-' + tab);
  }
  await T.close();

  // хранилище просит подождать (слишком много запросов) — это не «нужен ключ»
  const gh = ghMock();
  gh.good.add(KEY('L')); gh.limit = true;
  T = await open(PHONE, { doc: demo(3, NOW), gh, keys: { gh: { token: KEY('L'), dev: 'abc123', kind: 'iPhone' } }, tag: 'лимит запросов' }); P = T.page;
  await P.evaluate(() => Cloud.save().catch(() => {}));
  eq(await P.evaluate(() => Cloud.err), '', 'лимит запросов к хранилищу не выдаётся за плохой ключ');
  await T.close();
  // ключ перестал работать, а она нажала «Восстановить»: окно просит новый ключ, а не «попробуй позже»
  const gh2 = ghMock();
  T = await open(PHONE, { doc: demo(3, NOW), gh: gh2, keys: { gh: { token: KEY('Z'), dev: 'abc123', kind: 'iphone' }, cloud: { at: NOW - 1000, hash: 'x' } }, tag: 'ключ при восстановлении' }); P = T.page;
  await T.tap('.tab[data-id="set"]'); await T.tap('[data-a="cloud"]'); await P.waitForTimeout(400);
  await T.tap('.sheet [data-a="cloud-load"]'); await P.waitForTimeout(600);
  ok(await P.evaluate(() => Cloud.err) === 'auth' && await P.isVisible('.sheet .inp.key'), 'ключ не подошёл при восстановлении — окно просит новый');
  await T.close();

  // открыли напрямую картинку сайта — сохранённая для работы без интернета страница не испортилась
  T = await open(PHONE, { doc: demo(3, NOW), sw: true, tag: 'офлайн-копия' }); P = T.page;
  await P.evaluate(() => navigator.serviceWorker.ready);
  await P.waitForTimeout(500);
  await P.goto(URL0 + 'icon-512.png');
  await P.waitForTimeout(400);
  await T.ctx.setOffline(true);
  await P.goto(URL0).catch(() => {});
  await P.waitForTimeout(400);
  ok(await P.locator('#week').count() === 1, 'после прямого открытия картинки приложение без интернета открывается');
  await T.close();
}

// ======================================================================================================
// Первые кадры: пока телефон собирает 3D и рисует приложение, ничего не движется; потом всё начинается вместе, без скачков.
// Секунды здесь не меряются (машина может быть занята) — только порядок и шаг времени от кадра к кадру.
async function firstFrames() {
  console.log('Первые кадры:');
  // каждый кадр: когда, время Мелли, время сцены, открыта ли сцена
  const probe = () => {
    window.__fr = [];
    const f = () => {
      const z = window.Zef0 && window.Zef0(), a = document.querySelector('#splash [data-f], #splash [data-p]'), x = a && a.getAnimations()[0], bar = document.querySelector('.sp-bar i'), y = bar && bar.getAnimations()[0];
      window.__fr.push([performance.now(), z ? z.T : 0, x ? +x.currentTime || 0 : 0, y ? +y.currentTime || 0 : 0, window.__splash ? window.__splash.t0 : 0]);
      requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
    window.Zef0 = () => { try { return Zef.stats(); } catch (e) { return null; } };
  };
  const PHONE_GL = { link: 45, first: 35, draw: 2 };
  for (let n = 1; n <= SCENES.length; n++) {
    const T = await open(PHONE, { doc: demo(30, NOW), splash: true, fake: PHONE_GL, probe, url: URL0 + '?scene=' + n, tag: 'первые кадры ' + n }), P = T.page;
    await P.waitForFunction(() => window.__splash.t0 && performance.now() - window.__splash.t0 > 1500);
    const r = await P.evaluate(() => {
      const t0 = window.__splash.t0, F = window.__fr, step = [];
      for (let i = 1; i < F.length; i++) if (F[i][0] > t0 + 1) step.push((F[i][1] - F[i - 1][1]) * 1000 - (F[i][0] - F[i - 1][0]) * 1.7);
      return { t0: Math.round(t0), early: F.filter((x) => x[0] < t0 && (x[1] > 0 && !window.__splash.pet ? 0 : x[1] > 0 || x[2] > 0 || x[3] > 0)).length, late: window.__gl.first.filter((t) => t > t0).length, first: window.__gl.first.length, jump: Math.round(Math.max(...step)),
        run: F[F.length - 1][2] > 500 && F[F.length - 1][3] > 500, pet: window.__splash.pet, T: F[F.length - 1][1], behind: Math.round((F[F.length - 1][0] - t0) - F[F.length - 1][1] * 1000) };
    });
    ok(r.early === 0 && r.run, 'сцена ' + n + ': до начала ничего не движется, потом всё идёт', JSON.stringify(r));
    ok(r.first >= 3 && r.late === 0, 'сцена ' + n + ': 3D собрано до начала — в движении ничего не рисуется впервые', JSON.stringify(r));
    if (r.pet) ok(r.jump < 25 && Math.abs(r.behind) < 250, 'сцена ' + n + ': время Мелли идёт без скачков и вместе со сценой', JSON.stringify(r));
    await T.close();
  }
  // режим энергосбережения iPhone: 30 кадров в секунду — это тоже ровно, и спокойная Мелли не становится вдвое реже
  const slowRaf = () => {
    const raf = window.requestAnimationFrame.bind(window);
    let q = [], odd = false;
    const beat = (t) => { odd = !odd; if (odd) { const l = q; q = []; for (const [, f] of l) f(t); } raf(beat); };
    raf(beat);
    let id = 1;
    window.requestAnimationFrame = (f) => { q.push([++id, f]); return id; };
    window.cancelAnimationFrame = (i) => { q = q.filter((x) => x[0] !== i); };
    window.__ticks = 0; const c = () => { window.__ticks++; window.requestAnimationFrame(c); }; window.requestAnimationFrame(c);
  };
  let T = await open(PHONE, { doc: demo(30, NOW), fake: PHONE_GL, probe: slowRaf, tag: 'энергосбережение' }), P = T.page;
  await P.waitForFunction(() => Zef.live && Zef.steady && !Zef.act && Zef.stats().T > 0.2 && Zef.stats().parts === 0);
  const lp = await P.evaluate(async () => { const c0 = window.__gl.clears, k0 = window.__ticks; await new Promise((r) => setTimeout(r, 1000)); return [(window.__gl.clears - c0), window.__ticks - k0]; });
  const per = await P.evaluate(() => { const c = window.__gl.clears; Zef.seek(1); const n = window.__gl.clears - c; Zef.run(); return n; }); // сколько очисток в одном кадре
  ok(lp[0] / per > lp[1] * 0.8, 'энергосбережение: спокойная Мелли рисуется каждый кадр, а не через один', JSON.stringify([lp, per]));
  await T.close();
  // слабый телефон: кадр рисуется долго — точек меньше, рывков нет
  const px = async (draw) => { const Q = await open(PHONE, { doc: demo(30, NOW), splash: true, fake: { draw }, url: URL0 + '?scene=3', tag: 'слабый телефон' }); const s = await Q.page.evaluate(() => { const z = Zef.stats(); return z.w * z.h; }); await Q.close(); return s; };
  const [fast, slow] = [await px(1), await px(24)];
  ok(fast > 100000 && slow <= Math.max(460000, fast * 0.5), 'телефон не успевает — точек меньше', fast + ' → ' + slow);
  // «Год» и «Месяц»: проявляется только то, что на экране, а не весь лист на 40 лет
  T = await open(PHONE, { doc: demo(400, NOW), tag: 'вид календаря' }); P = T.page;
  await T.tap('.tab[data-id="cal"]'); await P.waitForTimeout(300);
  for (const m of ['y', 'm']) {
    const a = await P.evaluate((m) => { ACT['cal-mode'](document.querySelector('.seg [data-id="' + m + '"]')); return { all: document.querySelector('#cal').getAnimations().length, n: [...document.querySelectorAll('#cal section')].filter((s) => s.getAnimations().length).length, blank: [...document.querySelectorAll('#cal section')].filter((s) => { const r = s.getBoundingClientRect(); return r.bottom > 160 && r.top < innerHeight && !s.classList.contains('ok'); }).length }; }, m);
    ok(!a.all && a.n >= 1 && a.n <= 5 && !a.blank, 'вид «' + (m === 'y' ? 'Год' : 'Месяц') + '»: движется только видимое (' + a.n + ')', JSON.stringify(a));
    await P.waitForTimeout(350);
  }
  await T.close();
}

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  URL0 = 'http://127.0.0.1:' + server.address().port + '/';
  put('dev', 1);
  browser = await chromium.launch();
  const t0 = Date.now();
  const only = ONLY;
  const SC = ['scenes', 'day', 'swipe', 'night', 'cal', 'set', 'copy', 'streak', 'reduced', 'desk', 'rotate', 'midnight', 'many'];
  const run = async (name, fn) => { if (only.length && !only.includes(name) && !(name === 'scenes' && only.some((x) => SC.includes(x))) && !(name === 'react' && only.some((x) => /^react\d$/.test(x)))) return; try { await fn(); } catch (e) { ok(false, 'проверка «' + name + '» оборвалась', String(e && e.stack || e).split('\n').slice(0, 4).join(' | ')); } };
  await run('view', viewAll);
  put('dev', 1);
  await run('scenes', scenarios);
  await run('edges', edges);
  await run('zef', zef);
  await run('moves', moves);
  await run('react', react);
  await run('first', firstFrames);
  await run('sview', splashView);
  await run('splash', splash);
  await run('cloud', cloud);
  put('dev', 1);
  await run('upd', updates);
  const uniq = [...new Set(allErrs)];
  ok(uniq.length === 0, 'нет ошибок в консоли', uniq.slice(0, 6).join(' || '));
  await browser.close();
  if (browserGl) await browserGl.close();
  server.close();
  console.log('\n' + (fails ? 'НЕ ПРОШЛО: ' + fails + ' из ' + (fails + passed) + '\n  — ' + failed.join('\n  — ') : 'Всё прошло: ' + passed + ' проверок') + ' (' + Math.round((Date.now() - t0) / 1000) + ' с). Скриншоты — в .work/check' + PART + '/');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
