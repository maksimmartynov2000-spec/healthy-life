// Запуск: первый экран, смена дня, служебный файл (работа без интернета), самообновление.
render();
if (started()) keepStorage();
// приложение нарисовано — заставка может показать «Коснитесь, чтобы начать»; вопрос после полуночи — когда она уйдёт
if (!window.__holdSplash) Splash.ready(); // __holdSplash — для проверок: «приложение ещё грузится»
Splash.after(() => setTimeout(nightAsk, 450));
// копия в облаке (если подключена): раз в неделю, когда приложение открыли, вернулись в него или появилась связь
Splash.after(() => setTimeout(() => Cloud.tick(), 1500));

// ---------- смена дня ----------
const AWAY_MS = 3 * 3600000; // не было дольше — открываем сегодняшний день, а не тот, который смотрели в прошлый раз
let awayAt = 0;
function wake() {
  syncDoc();
  if (noteBusy()) return; // пишет заметку — не перебиваем; новый день откроем, когда допишет
  const back = awayAt && now().getTime() - awayAt > AWAY_MS && VIEW.tday;
  if (started() && !SHEETS.length && (todayStr() !== DRAWN || back)) {
    if (back) { setDay(todayStr()); if (TAB === 'today') window.scrollTo(0, 0); }
    render();
  }
  awayAt = 0;
  if (!Splash.on) { nightAsk(); Cloud.tick(); }
}
window.addEventListener('online', () => { if (!Splash.on) Cloud.tick(true); });
setInterval(() => { if (document.visibilityState === 'visible') wake(); }, 60000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') wake(); else awayAt = now().getTime(); });
window.addEventListener('pageshow', (e) => { if (e.persisted) wake(); });
// экран повернули или окно растянули — «Сегодня» перестраивается в одну или две колонки стилями, рисовать заново не нужно

if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !window.__noSw) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// ---------- самообновление ----------
// В начале index.html лежит метка сборки <meta name="app-build">, её ставит tools/stamp.py.
// При открытии, при возврате в приложение и раз в 10 минут скачиваем начало свежего index.html (несколько КБ)
// и сравниваем метки. Нашлась новая сборка: человек ничем не занят — перезагружаемся сразу,
// занят (открыто окно, курсор в поле, только что касался экрана) — показываем плашку «Обновить».
// Пока на экране заставка, обновление ждёт; после перезагрузки с ?v= заставки нет (src/page.html).
const BUILD = (document.querySelector('meta[name="app-build"]') || {}).content || '';
const UPD_ON = !!BUILD && BUILD !== 'dev' && /^https?:$/.test(location.protocol);
let updNew = null, updVer = '', updAt = 0, updBusy = false, updGoing = false;

function isBusy() {
  const a = document.activeElement;
  if (a && (a.matches('input, textarea, select') || a.isContentEditable)) return true;
  try { return !!window.appBusy(); } catch (e) { return false; }
}
const updGet = () => { try { return JSON.parse(sessionStorage.getItem('bal:upd') || 'null'); } catch (e) { return null; } };
const updPut = (v) => { try { if (v) sessionStorage.setItem('bal:upd', JSON.stringify(v)); else sessionStorage.removeItem('bal:upd'); } catch (e) { /* нет хранилища */ } };

async function updCheck(force) {
  if (!UPD_ON || updBusy || updGoing || (!force && Date.now() - updAt < 60000) || navigator.onLine === false) return null;
  updBusy = true; updAt = Date.now();
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  const tm = setTimeout(() => ctl && ctl.abort(), 9000);
  let found = null;
  try {
    // ?upd=время — чтобы не получить старую копию из кэша браузера или GitHub Pages
    const r = await fetch(location.pathname + '?upd=' + Date.now(), { cache: 'no-store', headers: { Range: 'bytes=0-4095' }, signal: ctl ? ctl.signal : undefined });
    let txt = '';
    if (r.body && r.body.getReader && typeof TextDecoder === 'function') {
      const rd = r.body.getReader(), dec = new TextDecoder();
      while (txt.length < 16384) {
        const x = await rd.read();
        if (x.done) break;
        txt += dec.decode(x.value, { stream: true });
        if (/name="app-version" content="[^"]*"/.test(txt)) break;
      }
      try { rd.cancel(); } catch (e) { /* уже закрыт */ }
    } else txt = (await r.text()).slice(0, 16384);
    const m = (r.ok || r.status === 206) && txt.match(/name="app-build" content="([^"]+)"/);
    if (m && m[1] !== BUILD && m[1] !== 'dev') {
      const v = txt.match(/name="app-version" content="([^"]+)"/);
      updVer = v ? v[1] : '';
      found = updNew = m[1];
      updTick();
    }
  } catch (e) { /* нет связи — проверим в следующий раз */ }
  clearTimeout(tm); updBusy = false;
  return found;
}
function updTick() {
  if (!updNew || updGoing) return;
  if (Splash.on) { Splash.after(updTick); return; } // пока на экране заставка, обновление ждёт
  const tried = updGet();
  // защита от петли: если уже дважды за 10 минут пытались обновиться до этой сборки — только плашка
  const looping = tried && tried.to === updNew && tried.n >= 2 && Date.now() - tried.at < 600000;
  if (isBusy() || looping) updBar(true); else updGo();
}
function updGo() {
  if (!updNew || updGoing) return;
  updGoing = true;
  noteFlush();
  const tried = updGet();
  updPut({ to: updNew, ver: updVer, from: VERSION, at: Date.now(), n: tried && tried.to === updNew ? (tried.n || 0) + 1 : 1 });
  toast('Обновляю приложение…', { ms: 2000 });
  setTimeout(() => location.replace(location.pathname + '?v=' + encodeURIComponent(updNew) + location.hash), 600);
}
function updBar(on) {
  let el = document.getElementById('updbar');
  if (!on) { if (el) el.remove(); return; }
  if (el) return;
  el = document.createElement('div');
  el.id = 'updbar';
  el.setAttribute('role', 'status');
  el.innerHTML = '<span>' + (updVer && updVer !== VERSION ? 'Вышла версия ' + esc(updVer) : 'Вышло обновление') + '<small>Займёт пару секунд, записи сохранятся</small></span>'
    + '<button type="button" class="btn" data-upd="go">Обновить</button>'
    + '<button type="button" class="x" data-upd="x" aria-label="Позже">' + icon('close') + '</button>';
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-upd]');
    if (!b) return;
    if (b.dataset.upd === 'go') updGo(); else { el.remove(); updNew = null; }
  });
  document.body.appendChild(el);
}
if (UPD_ON) {
  const was = updGet();
  if (was && was.to === BUILD) {
    updPut(null);
    setTimeout(() => toast(was.from && was.from !== VERSION ? 'Обновлено до версии ' + VERSION : 'Приложение обновлено'), 500);
  }
  // убираем ?v=… из адреса после обновления
  if (/[?&]v=/.test(location.search) && history.replaceState) { try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) { /* не страшно */ } }
  setTimeout(() => updCheck(true), 1500);
  setInterval(() => { if (document.visibilityState === 'visible') updCheck(); }, 600000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') updCheck(true); });
  window.addEventListener('pageshow', (e) => { if (e.persisted) updCheck(true); });
  window.addEventListener('online', () => updCheck(true));
}
// для проверок (tools/check.js)
window.__upd = { get build() { return BUILD; }, get on() { return UPD_ON; }, get found() { return updNew; }, check: () => updCheck(true), busy: isBusy };
window.__app = { get doc() { return DOC; }, get tab() { return TAB; }, day: shownDay, render, nightAsk, Core, Cheer };
window.__cloud = { get on() { return Cloud.on; }, get busy() { return Cloud.busy; }, get at() { return Cloud.at; }, get err() { return Cloud.err; }, get fresh() { return Cloud.fresh; }, tick: (f) => Cloud.tick(f) }; // ключа здесь нет
