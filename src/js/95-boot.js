// Запуск: первый экран, смена дня, работа без интернета и обновление в фоне.
let awayAt = 0; // когда приложение свернули
// после обновления — на то же место: та же вкладка, тот же день, та же прокрутка
const BACK = (() => { try { const b = JSON.parse(sessionStorage.getItem('bal:back') || 'null'); sessionStorage.removeItem('bal:back'); return /[?&]v=/.test(location.search) && b && Date.now() - b.at < 86400000 ? b : null; } catch (e) { return null; } })();
if (BACK && started()) {
  if (BACK.tab) TAB = BACK.tab;
  if (Core.isDate(BACK.day)) VIEW.tday = BACK.day;
  if (/^\d{4}-\d{2}$/.test(BACK.month)) VIEW.month = BACK.month;
  awayAt = BACK.away || 0;
}
render();
if (BACK && started()) window.scrollTo(0, BACK.y || 0);
if (started()) keepStorage();
// приложение нарисовано — заставка может показать «Коснитесь, чтобы начать»; вопрос после полуночи — когда она уйдёт
if (!window.__holdSplash) Splash.ready(); // __holdSplash — для проверок: «приложение ещё грузится»
Splash.after(() => setTimeout(nightAsk, 450));
// Мелли: пока её не видно (заставка или окно поверх, экран давно не трогали) — не рисуем
Zef.hold = (el) => (Splash.on && !el.closest('#splash')) || (SHEETS.length > 0 && !el.closest('.sheet-wrap, .mile')) || (!Splash.on && !el.closest('.mile, #splash') && Date.now() - TOUCHED > 120000);
Splash.after(() => {
  TOUCHED = Date.now();
  const onSplash = Splash.pet; // она ещё на уходящей заставке — переедет, когда та погаснет
  const hello = () => {
    if (onSplash) { if (started()) petMount(); else introMounted(); }
    Zef.wake();
    if (BACK) return; // обновились в фоне — всё как было, без приветствий
    if (!started()) introHello();
    else if (Zef.at && Zef.at === $('#tswipe .pet .zef') && Zef.moodName !== 'sleep') React.hello(onSplash ? 'wave' : 'enter');
  };
  if (onSplash) setTimeout(hello, 500); else hello();
});
// копия в облаке (если подключена): раз в неделю, когда приложение открыли, вернулись в него или появилась связь
Splash.after(() => setTimeout(() => Cloud.tick(), 1500));

// ---------- смена дня ----------
const AWAY_MS = 3 * 3600000; // не было дольше — открываем сегодняшний день, а не тот, который смотрели в прошлый раз
function wake() {
  syncDoc();
  if (noteBusy()) return; // пишет заметку — не перебиваем; новый день откроем, когда допишет
  const back = awayAt && now().getTime() - awayAt > AWAY_MS && VIEW.tday;
  if (started() && !SHEETS.length && (todayStr() !== DRAWN || back)) {
    if (back) { setDay(todayStr()); if (TAB === 'today') window.scrollTo(0, 0); }
    render();
  }
  const long = awayAt && now().getTime() - awayAt > 1800000;
  // то же утро уже вечер: приветствие и прежняя фраза больше не к месту
  if (SAY && long) SAY = null;
  if (started() && TAB === 'today' && !SAY) sayText(sayOf(shownDay(), Core.dayOf(DOC, shownDay())));
  awayAt = 0;
  if (long && !Splash.on && started() && !SHEETS.length && Zef.at && Zef.at === $('#tswipe .pet .zef') && Zef.moodName !== 'sleep') React.hello('wave'); // давно не виделись — помашет
  if (!Splash.on) { nightAsk(); Cloud.tick(); }
}
window.addEventListener('online', () => { if (!Splash.on) Cloud.tick(true); });
setInterval(() => { if (document.visibilityState === 'visible') wake(); }, 60000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') wake(); else awayAt = now().getTime(); });
window.addEventListener('pageshow', (e) => { if (e.persisted) wake(); });
// экран повернули или окно растянули — «Сегодня» перестраивается в одну или две колонки стилями, рисовать заново не нужно

// ---------- обновление в фоне ----------
// Новую версию скачивает служебный файл sw.js, пока приложением пользуются: ничего не показываем и не перезагружаем
// под пальцами. Скачалась — включается, когда приложение свернули; не успела — когда в него вернулись и ещё не тронули;
// или сама, при следующем запуске. Открытая вкладка, день и место на экране сохраняются (bal:back).
const BUILD = (document.querySelector('meta[name="app-build"]') || {}).content || '';
const SW_ON = 'serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !window.__noSw;
let updNew = '';  // метка скачанной версии, которая ждёт включения
const sess = {
  get(k) { try { return JSON.parse(sessionStorage.getItem('bal:' + k) || 'null'); } catch (e) { return null; } },
  set(k, v) { try { if (v) sessionStorage.setItem('bal:' + k, JSON.stringify(v)); else sessionStorage.removeItem('bal:' + k); return true; } catch (e) { return false; } },
};
// нельзя включать сейчас: пишут в поле, открыто окно или поздравление, на экране заставка, уходит копия в облако
function isBusy() {
  const a = document.activeElement;
  if (a && (a.matches('input, textarea, select') || a.isContentEditable) && !(a.id === 'note' && !noteBusy())) return true;
  return Splash.on || Cloud.busy || window.appBusy();
}
// какая версия лежит на устройстве — отвечает служебный файл
function updAsk() {
  const c = SW_ON && navigator.serviceWorker.controller;
  if (!c) return;
  const ch = new MessageChannel();
  ch.port1.onmessage = (e) => { updNew = typeof e.data === 'string' && e.data !== BUILD ? e.data : ''; if (document.visibilityState !== 'visible') updGo(); };
  c.postMessage('build', [ch.port2]);
}
function updCheck() { // есть ли на сайте версия новее: браузер сверяет короткий sw.js, остальное скачивается, только если она есть
  if (!SW_ON || navigator.onLine === false) return Promise.resolve();
  return navigator.serviceWorker.getRegistration().then((r) => r && r.update()).catch(() => {});
}
function updGo() {
  if (!updNew || isBusy()) return false;
  const was = sess.get('upd');
  if (was && was.to === updNew && Date.now() - was.at < 600000) return false; // только что пробовали, а версия прежняя: по кругу не ходим
  noteFlush();
  const y = Math.round(window.scrollY);
  if (!sess.set('upd', { to: updNew, at: Date.now() })) return false; // хранилища нет — включится при следующем запуске
  sess.set('back', { tab: TAB, day: VIEW.tday, month: VIEW.month, y, away: awayAt, at: Date.now() });
  location.replace(location.pathname + '?v=' + encodeURIComponent(updNew) + location.hash);
  return true;
}
if (SW_ON) {
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(updAsk).catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', updAsk);
  // со значка приложение часто не открывается заново, а продолжается с прошлого раза — само за новой версией не сходит
  document.addEventListener('visibilitychange', () => { if (!updGo() && document.visibilityState === 'visible') updCheck(); });
  window.addEventListener('pageshow', (e) => { if (e.persisted && !updGo()) updCheck(); });
  window.addEventListener('online', updCheck);
  setInterval(() => { if (document.visibilityState === 'visible') updCheck(); }, 600000);
}
// убираем ?v=… из адреса после обновления
if (/[?&]v=/.test(location.search) && history.replaceState) { try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) { /* не страшно */ } }

// для проверок (tools/check.js)
window.__upd = { get build() { return BUILD; }, get on() { return SW_ON; }, get found() { return updNew; }, check: updCheck, busy: isBusy };
window.__app = { get doc() { return DOC; }, get tab() { return TAB; }, day: shownDay, render, nightAsk, Core, Cheer };
window.__cloud = { get on() { return Cloud.on; }, get busy() { return Cloud.busy; }, get at() { return Cloud.at; }, get err() { return Cloud.err; }, get fresh() { return Cloud.fresh; }, tick: (f) => Cloud.tick(f) }; // ключа здесь нет
