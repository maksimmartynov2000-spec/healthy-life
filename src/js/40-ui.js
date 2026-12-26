// Каркас интерфейса: вкладки, листание дней лентой, окна снизу, сообщения, нажатия (data-a) и поля форм (data-f).
let TAB = store.get('tab', 'today');
const VIEW = { tday: '', month: '' }; // tday — день, открытый в «Сегодня» ('' — сегодня); month — месяц, с которого открыть календарь
const SCREENS = {};  // имя вкладки → функция, которая возвращает разметку экрана
const ACT = {};      // имя действия (data-a) → обработчик
const AFTER = [];    // что сделать сразу после перерисовки экрана
const TABS = [['today', 'Сегодня', 'flower'], ['cal', 'Календарь', 'calendar'], ['set', 'Настройки', 'gear']];
let TOUCHED = 0;     // когда последний раз касались экрана (для самообновления)
// экран две минуты не трогали — звёзды, облака и знак дня замирают: батарея (стили — .zz)
const REST_MS = 120000;
const restOff = () => document.body.classList.remove('zz');
setInterval(() => { if (Date.now() - TOUCHED > REST_MS) document.body.classList.add('zz'); }, 10000);
let DRAWN = '';      // какой день был «сегодня», когда рисовали экран: после полуночи, пока экран прежний, отметки идут в него

function render() {
  const app = $('#app'), tabs = $('#tabs');
  noteFlush(); // дописанное в заметке — сначала сохранить
  if (DRAWN && DRAWN !== todayStr()) SAY = null; // наступил новый день — вчерашняя фраза больше не к месту
  DRAWN = todayStr();
  document.documentElement.dataset.look = Mark.look;
  if (VIEW.tday === DRAWN) VIEW.tday = '';
  if (!started()) {
    tabs.hidden = true;
    document.body.dataset.tab = 'intro';
    app.innerHTML = nb(SCREENS.intro());
    return;
  }
  if (!SCREENS[TAB] || TAB === 'intro') TAB = 'today';
  document.body.dataset.tab = TAB;
  app.innerHTML = nb(SCREENS[TAB]());
  for (const f of AFTER) f();
  tabs.hidden = false;
  if (!tabs.firstChild) {
    tabs.innerHTML = TABS.map((t) => '<button type="button" class="tab" data-a="tab" data-id="' + t[0] + '">' + icon(t[2]) + '<span>' + t[1] + '</span></button>').join('');
  }
  if (tabs.dataset.look !== Mark.look) { // значок «Сегодня» — в выбранном виде дня
    tabs.dataset.look = Mark.look;
    $('.ic', tabs).outerHTML = icon(MARK_ICON[Mark.look]);
  }
  for (const b of tabs.children) {
    const on = b.dataset.id === TAB;
    b.classList.toggle('on', on);
    if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  }
}
// Перерисовать после правки (и открытое окно, если оно показывает список из журнала).
function refresh() {
  render();
  const top = SHEETS[SHEETS.length - 1];
  if (top && top.opts.live) sheetRender();
}
function go(tab) {
  TAB = tab; store.set('tab', tab);
  if (tab === 'cal') CAL.jump = true; // календарь открывается на нужном месяце, а не с начала листа
  window.scrollTo(0, 0);
  render();
}
ACT.tab = (el) => {
  const id = el.dataset.id;
  if (id === 'today' && TAB === 'today' && VIEW.tday && VIEW.tday !== todayStr()) { ACT['t-today'](); return; }
  if (id === TAB) {
    if (id === 'cal') { ACT['cal-today'](); return; }
    window.scrollTo({ top: 0, behavior: REDUCED() ? 'auto' : 'smooth' });
    return;
  }
  if (id === 'today') VIEW.tday = '';
  if (id === 'cal') VIEW.month = (VIEW.tday || todayStr()).slice(0, 7);
  go(id);
};

// ---------- листание пальцем: дни и недели в «Сегодня» ----------
// Как лента: соседний кусок уже стоит рядом и въезжает вместе с пальцем, отпустили — доезжает с той же скоростью.
// Каждый листаемый блок лежит в .pager (обрезает по бокам); сосед кладётся рядом в тот же .pager на время жеста.
// SWIPES[вкладка] = [зона, …] — первая, в которую попал палец; последняя — главная, её берут кнопки и клавиши.
// Зона: {area: где можно начать, cur(): что открыто, step(s, dir): соседнее,
//   panes(from, to): [[селектор блока, разметка блока для «to» или null — блок не меняется], …],
//   set(to): открыть, fade: селекторы, которые после смены мягко проявляются}.
const SWIPES = {};
const NO_SWIPE = '.meter, textarea, input, select, [data-noswipe]'; // здесь палец занят другим
let SLIDING = false, SWIPED = 0;
let FINISH = null; // закончить листание сразу (палец коснулся экрана, пока лента ещё доезжала)
// Коснулись, пока день ещё доезжал: листание заканчиваем и смотрим, что под пальцем теперь, — касание не пропадает.
let ARRIVED = 0;
document.addEventListener('pointerdown', (e) => { if (FINISH && !e.button) { FINISH(); ARRIVED = Date.now(); } }, { capture: true, passive: true });
const hitEl = (t, target) => (Date.now() - ARRIVED < 700 && (t.clientX || t.clientY) && document.elementFromPoint(t.clientX, t.clientY)) || target;
const zonesOf = (tab) => [].concat(SWIPES[tab] || []);
const mainZone = () => { const z = zonesOf(TAB); return z[z.length - 1]; };
const tx = (el, x) => { el.style.transform = x ? 'translate3d(' + x + 'px,0,0)' : ''; };

// поставить соседа со стороны dir (1 — справа, −1 — слева) для «to»; panes — блоки с соседями, дописываются
function pgAdd(z, panes, dir, to) {
  for (const [sel, html] of z.panes(z.cur(), to)) {
    if (html == null) continue;
    const el = $(sel), pg = el && el.parentNode;
    if (!el || !pg || !pg.classList.contains('pager')) continue;
    let p = panes.find((x) => x.el === el);
    if (!p) { p = { el, w: pg.clientWidth, nb: {} }; panes.push(p); }
    if (p.nb[dir]) continue;
    const t = document.createElement('div');
    t.innerHTML = nb(html); // как в render(): иначе после листания строки переносились бы по-другому
    const nx = t.firstElementChild;
    for (const x of [nx, ...nx.querySelectorAll('[id]')]) if (x.id) { x.dataset.nid = x.id; x.removeAttribute('id'); } // номера вернутся, когда сосед станет главным
    nx.classList.add('pg-nb');
    nx.setAttribute('aria-hidden', 'true');
    nx.inert = true;
    nx.style.cssText = 'position:absolute;top:' + el.offsetTop + 'px;left:' + (el.offsetLeft + dir * p.w) + 'px;width:' + el.offsetWidth + 'px;margin:0';
    pg.appendChild(nx);
    p.nb[dir] = nx;
    const note = $('textarea', nx);
    if (note && note.value) noteFit(note); // длинная заметка соседнего дня — сразу в полный рост
  }
  return panes;
}
// сосед занимает место главного: он уже нарисован, заново собирать весь экран не нужно
function pgPromote(p, dir) {
  const nx = p.nb[dir], other = p.nb[-dir];
  if (other) other.remove();
  nx.classList.remove('pg-nb');
  nx.removeAttribute('aria-hidden'); nx.removeAttribute('style'); nx.inert = false;
  p.el.replaceWith(nx);
  for (const x of [nx, ...nx.querySelectorAll('[data-nid]')]) if (x.dataset.nid) { x.id = x.dataset.nid; delete x.dataset.nid; }
}
const pgEls = (p) => [p.el, p.nb[1], p.nb[-1]].filter(Boolean);
function pgMove(panes, dx) {
  const dir = dx < 0 ? 1 : -1;
  panes.dx = dx;
  for (const p of panes) { const x = p.nb[dir] ? dx : 0; pgEls(p).forEach((el) => tx(el, x)); }
}
function pgClear(panes) {
  for (const p of panes) { tx(p.el, 0); if (p.nb[1]) p.nb[1].remove(); if (p.nb[-1]) p.nb[-1].remove(); }
}
// доехать: dir — куда (0 — вернуться на место), dx — где сейчас, v — скорость пальца (px/мс)
function pgFinish(z, panes, dir, to, dx, v) {
  const anim = panes.filter((p) => (dir ? p.nb[dir] : true));
  const W = anim.length ? anim[0].w : window.innerWidth, goal = dir ? -dir * W : 0, dist = Math.abs(goal - dx);
  const anims = [];
  let over = false;
  const commitPg = () => {
    if (over) return;
    over = true;
    FINISH = null;
    anims.forEach((a) => { a.onfinish = a.oncancel = null; a.cancel(); }); // иначе конец анимации держал бы блок и он не ехал за пальцем
    if (!dir) pgClear(panes);
    else {
      z.set(to);
      // соседи уже на экране — ставим их на место главных; новый день наступил или чего-то нет — рисуем заново
      if (z.done && DRAWN === todayStr() && panes.length && panes.every((p) => p.nb[dir])) { panes.forEach((p) => pgPromote(p, dir)); z.done(to); for (const f of AFTER) f(); }
      else { pgClear(panes); render(); }
      if (!REDUCED() && z.fade) for (const sel of z.fade) for (const el of document.querySelectorAll(sel)) if (el.animate) el.animate([{ opacity: 0.25 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' });
    }
    SLIDING = false;
  };
  if (REDUCED() || !anim.length || !anim[0].el.animate || dist < 1) { commitPg(); return; }
  SLIDING = true;
  FINISH = commitPg;
  const speed = Math.max(Math.abs(v || 0), 0);
  const ms = Math.round(Math.min(380, Math.max(dir ? 200 : 240, speed > 0.1 ? dist / speed * 1.6 : 320)));
  const easing = speed > 0.1 ? 'cubic-bezier(.25, .8, .35, 1)' : 'cubic-bezier(.4, 0, .2, 1)';
  let left = 0;
  for (const p of panes) {
    const moving = dir ? !!p.nb[dir] : true;
    for (const el of pgEls(p)) {
      const x0 = moving ? dx : 0, x1 = moving ? goal : 0;
      tx(el, 0);
      if (x0 === x1) continue;
      left++;
      const a = el.animate([{ transform: 'translate3d(' + x0 + 'px,0,0)' }, { transform: 'translate3d(' + x1 + 'px,0,0)' }], { duration: ms, easing, fill: 'forwards' });
      anims.push(a);
      a.onfinish = a.oncancel = () => { if (!--left) commitPg(); };
    }
  }
  if (!left) commitPg();
}
// листнуть кнопкой или клавишей: на dir (+1 вперёд, −1 назад), to — куда (по умолчанию соседнее)
function slide(dir, to) {
  const z = mainZone();
  if (!z) return;
  if (FINISH) FINISH();
  if (to === undefined) to = z.step(z.cur(), dir);
  if (to === z.cur()) return;
  const panes = REDUCED() ? [] : pgAdd(z, [], dir, to);
  pgFinish(z, panes, dir, to, 0, 0);
}
(() => {
  let s = null, box = null;
  // Слушаем движение пальца только на «Сегодня» (и только там, где есть что листать): календарь и настройки
  // прокручиваются, не дожидаясь нас. Если блок под пальцем заменили (долистали предыдущий день), события
  // приходят на снятый с экрана элемент — поэтому тогда слушаем и его.
  const listen = (el, on) => {
    const f = on ? 'addEventListener' : 'removeEventListener';
    el[f]('touchmove', move, { passive: false }); el[f]('touchend', end); el[f]('touchcancel', end);
  };
  AFTER.push(() => { const el = SWIPES[TAB] ? $('#app') : null; if (el === box) return; if (box) listen(box, false); box = el; if (box) listen(box, true); });
  const drop = (g) => { if (g && g.own) listen(g.own, false); };
  document.addEventListener('touchstart', (e) => {
    TOUCHED = Date.now();
    if (s) { // второй палец посреди листания — возвращаемся на место
      const g = s;
      s = null; drop(g);
      if (g.mode === 1) pgFinish(g.z, g.panes, 0, null, g.dx, 0); else pgClear(g.panes);
      return;
    }
    if (SHEETS.length || e.touches.length !== 1 || !e.target.closest || !started()) return;
    const t = e.touches[0], el = hitEl(t, e.target), z = zonesOf(TAB).find((x) => el.closest(x.area));
    if (!z || el.closest(NO_SWIPE)) return;
    if (FINISH) FINISH(); // предыдущее листание ещё ехало — оно закончено, начинаем следующее без ожидания
    const cur = z.cur();
    s = { x: t.clientX, y: t.clientY, dx: 0, mode: 0, z, pts: [[Date.now(), t.clientX]], panes: [], to: { 1: z.step(cur, 1), '-1': z.step(cur, -1) }, own: null };
    if (box && !box.contains(e.target)) { s.own = e.target; listen(e.target, true); }
  }, { passive: true });
  const need = (dir) => { if (!REDUCED() && !s[dir]) { s[dir] = 1; pgAdd(s.z, s.panes, dir, s.to[dir]); } }; // соседа строим, когда ясно, с какой он стороны
  function move(e) {
    if (!s) return;
    const t = e.touches[0], dx = t.clientX - s.x, dy = t.clientY - s.y;
    if (!s.mode) {
      if (Math.abs(dx) > 3 && Math.abs(dx) > Math.abs(dy) * 1.2) need(dx < 0 ? 1 : -1);
      if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        s.mode = 1;
        s.x0 = dx; // без рывка: лента начинает с того места, где палец сейчас
        if (document.activeElement && document.activeElement.blur && document.activeElement !== document.body) document.activeElement.blur();
      } else if (Math.abs(dy) > 10) { pgClear(s.panes); drop(s); s = null; return; }
      else return;
    }
    if (e.cancelable) e.preventDefault();
    s.dx = dx - s.x0;
    if (s.dx) need(s.dx < 0 ? 1 : -1);
    s.pts.push([Date.now(), t.clientX]);
    if (s.pts.length > 6) s.pts.shift();
    pgMove(s.panes, s.dx);
  }
  function end(e) {
    const g = s;
    s = null;
    if (!g) return;
    drop(g);
    if (g.mode !== 1) { pgClear(g.panes); return; }
    if (e.cancelable) e.preventDefault(); // это было листание, а не нажатие
    SWIPED = Date.now();
    const p0 = g.pts[0], p1 = g.pts[g.pts.length - 1], dt = Math.max(p1[0] - p0[0], 1);
    const v = Date.now() - p1[0] > 90 ? 0 : (p1[1] - p0[1]) / dt; // палец остановился перед тем, как отпустить, — скорости нет
    const W = g.panes.length ? g.panes[0].w : window.innerWidth;
    let dir = 0;
    if (e.type === 'touchend') {
      if (Math.abs(v) > 0.35 && Math.abs(g.dx) > 16) dir = v < 0 ? 1 : -1;
      else if (Math.abs(g.dx) > W * 0.33) dir = g.dx < 0 ? 1 : -1;
    }
    if (dir && (dir === 1 ? g.dx > 0 : g.dx < 0)) dir = 0; // палец повернул назад — остаёмся
    pgFinish(g.z, g.panes, dir, dir ? g.to[dir] : null, g.dx, v);
  }
})();

// ---------- окна снизу ----------
const SHEETS = [];
function openSheet(opts) {
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap' + (opts.cls ? ' ' + opts.cls : '');
  wrap.innerHTML = '<div class="sheet-bg" data-a="sheet-close"></div><div class="sheet' + (opts.full ? ' full' : '') + '" role="dialog" aria-modal="true">'
    + '<div class="sheet-h"><h2></h2><button type="button" class="sheet-x" data-a="sheet-close" aria-label="Закрыть">' + icon('close') + '</button></div>'
    + '<div class="sheet-b"></div></div>';
  $('#sheets').appendChild(wrap);
  const sh = { el: wrap, opts, form: opts.form || null };
  SHEETS.push(sh);
  sheetRender();
  document.documentElement.classList.add('lock');
  wrap.offsetWidth; // чтобы переход начался с закрытого положения
  wrap.classList.add('on');
  bindDrag(sh);
  toastPlace();
  return sh;
}
function sheetRender() {
  const sh = SHEETS[SHEETS.length - 1];
  if (!sh) return;
  const o = sh.opts, body = $('.sheet-b', sh.el), y = body.scrollTop;
  $('h2', sh.el).textContent = nbText(typeof o.title === 'function' ? o.title(sh.form) : o.title);
  const html = o.body(sh.form);
  if (html === null) { closeSheet(); return; } // то, что показывало окно, удалено
  body.innerHTML = nb(html);
  let foot = $('.sheet-f', sh.el);
  const fh = o.foot ? o.foot(sh.form) : '';
  if (fh) {
    if (!foot) { foot = document.createElement('div'); foot.className = 'sheet-f'; $('.sheet', sh.el).appendChild(foot); }
    foot.innerHTML = nb(fh);
  } else if (foot) foot.remove();
  body.scrollTop = y;
  toastPlace();
}
function closeSheet(all) {
  const sh = SHEETS.pop();
  if (!sh) return;
  if (document.activeElement && sh.el.contains(document.activeElement)) document.activeElement.blur();
  sh.el.classList.remove('on');
  sh.el.style.pointerEvents = 'none';
  setTimeout(() => sh.el.remove(), REDUCED() ? 0 : 340);
  if (sh.opts.onClose) sh.opts.onClose();
  if (!SHEETS.length) {
    document.documentElement.classList.remove('lock');
    if (started() && todayStr() !== DRAWN) setTimeout(wake, 0); // пока окно было открыто, наступил новый день
  }
  toastPlace();
  if (all && SHEETS.length) closeSheet(true);
}
ACT['sheet-close'] = () => closeSheet();
// Окно смахивается вниз — за заголовок или за любое место, если его содержимое прокручено до верха.
// Фон темнеет и светлеет вместе с пальцем; быстрый взмах вниз закрывает и с небольшим ходом.
function bindDrag(sh) {
  const sheet = $('.sheet', sh.el), bg = $('.sheet-bg', sh.el);
  let g = null;
  sheet.addEventListener('touchstart', (e) => {
    g = null;
    if (e.touches.length !== 1 || window.innerWidth >= 700) return;
    const t = e.target, body = $('.sheet-b', sh.el), inHead = !!t.closest('.sheet-h');
    if (!inHead && (t.closest('input, textarea, select') || (body && body.scrollTop > 0))) return;
    g = { y0: e.touches[0].clientY, x0: e.touches[0].clientX, dy: 0, on: false, pts: [[Date.now(), e.touches[0].clientY]], head: inHead };
  }, { passive: true });
  sheet.addEventListener('touchmove', (e) => {
    if (!g) return;
    const y = e.touches[0].clientY, dy = y - g.y0, dx = e.touches[0].clientX - g.x0;
    if (!g.on) {
      if (dy > 8 && dy > Math.abs(dx) * 1.2 && (g.head || $('.sheet-b', sh.el).scrollTop <= 0)) { g.on = true; g.base = dy; sh.el.classList.add('drag'); }
      else if (Math.abs(dx) > 10 || dy < -6) { g = null; return; }
      else return;
    }
    if (e.cancelable) e.preventDefault();
    g.dy = Math.max(0, dy - g.base);
    g.pts.push([Date.now(), y]); if (g.pts.length > 6) g.pts.shift();
    sheet.style.transform = 'translate3d(0,' + g.dy + 'px,0)';
    bg.style.opacity = String(Math.max(0, 1 - g.dy / (sheet.offsetHeight || 600)));
  }, { passive: false });
  const end = () => {
    const d = g;
    g = null;
    if (!d || !d.on) return;
    const p0 = d.pts[0], p1 = d.pts[d.pts.length - 1];
    const v = Date.now() - p1[0] > 90 ? 0 : (p1[1] - p0[1]) / Math.max(p1[0] - p0[0], 1);
    sh.el.classList.remove('drag');
    sheet.style.transform = ''; bg.style.opacity = '';
    if ((d.dy > 110 || (v > 0.45 && d.dy > 24)) && SHEETS[SHEETS.length - 1] === sh) closeSheet();
  };
  sheet.addEventListener('touchend', end);
  sheet.addEventListener('touchcancel', end);
}
// Вопрос с двумя кнопками → true / false.
function ask(o) {
  return new Promise((resolve) => {
    let done = false;
    const fin = (v) => { if (done) return; done = true; resolve(v); };
    ACT['ask-yes'] = () => { fin(true); closeSheet(); };
    ACT['ask-no'] = () => { closeSheet(); };
    openSheet({
      title: o.title,
      body: () => '<p class="lead">' + esc(o.text) + '</p>',
      foot: () => '<button type="button" class="btn wide ' + (o.danger ? 'danger' : 'pri') + '" data-a="ask-yes">' + esc(o.ok) + '</button><button type="button" class="btn wide ghost" data-a="ask-no">' + esc(o.no || 'Отмена') + '</button>',
      onClose: () => fin(false),
    });
  });
}

// ---------- сообщение внизу ----------
let toastTm = 0;
// сообщение не должно закрывать кнопки окна: если окно открыто, оно встаёт над ними
function toastPlace() {
  const el = $('#toast'), sh = SHEETS[SHEETS.length - 1], f = sh && window.innerWidth < 700 ? $('.sheet-f', sh.el) : null;
  if (el) el.style.bottom = f ? f.offsetHeight + 10 + 'px' : '';
}
function toast(text, o) {
  const el = $('#toast');
  el.innerHTML = '<span>' + esc(nbText(text)) + '</span>' + (o && o.undo ? '<button type="button" data-a="undo">Отменить</button>' : '');
  el.classList.add('on');
  el.classList.toggle('act', !!(o && o.undo)); // без кнопки сообщение не перехватывает касания
  toastPlace();
  clearTimeout(toastTm);
  toastTm = setTimeout(() => el.classList.remove('on'), o && o.undo ? 6000 : (o && o.ms) || 3200);
}
// убрать сообщение с «Отменить», когда отменять уже нечего
function toastUndoOff() { const el = $('#toast'); if (el.classList.contains('act')) el.classList.remove('on'); }
ACT.undo = () => { $('#toast').classList.remove('on'); undoLast(); };

// ---------- нажатия и поля ----------
document.addEventListener('click', (e) => {
  const el = hitEl(e, e.target).closest('[data-a]');
  if (!el || el.disabled || Date.now() - SWIPED < 50) return; // нажатие, которое браузер досылает сразу после листания
  const fn = ACT[el.dataset.a];
  if (fn) fn(el, e);
});
document.addEventListener('pointerdown', () => { TOUCHED = Date.now(); restOff(); }, { passive: true });
document.addEventListener('keydown', (e) => {
  TOUCHED = Date.now();
  if ($('.mile')) { if (e.key === 'Escape') Cheer.closeMile(); if (e.key === 'Escape' || e.key.startsWith('Arrow')) return; } // окно серии: дни под ним не листаются
  if (e.key === 'Escape' && SHEETS.length) { closeSheet(); return; }
  const t = e.target;
  if (e.key === 'Enter' && t.matches && t.matches('input[data-enter]')) { e.preventDefault(); const fn = ACT[t.dataset.enter]; t.blur(); if (fn) fn(t, e); return; }
  // на компьютере дни листаются стрелками
  if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && TAB === 'today' && started() && !SHEETS.length && !e.metaKey && !e.ctrlKey && !e.altKey
    && !(t.matches && t.matches('input, textarea, select, [role="slider"]'))) { e.preventDefault(); slide(e.key === 'ArrowRight' ? 1 : -1); }
});
function onField(e) {
  const t = e.target, f = t.dataset && t.dataset.f, sh = SHEETS[SHEETS.length - 1];
  if (!f || !sh || !sh.form) return;
  sh.form[f] = t.type === 'checkbox' ? t.checked : t.value;
  if (sh.opts.onField) sh.opts.onField(sh.form, f, t);
}
document.addEventListener('input', onField);
document.addEventListener('change', onField);

// ---------- кусочки форм ----------
const fSwitch = (on, more) => '<span class="sw"><input type="checkbox"' + (on ? ' checked' : '') + ' ' + (more || '') + '><i></i></span>';
const fSeg = (f, val, list) => '<div class="seg2" role="tablist">' + list.map(([v, t]) => '<button type="button" role="tab" data-a="seg" data-f="' + f + '" data-v="' + v + '" aria-selected="' + (v === val) + '" class="' + (v === val ? 'on' : '') + '">' + t + '</button>').join('') + '</div>';
ACT.seg = (el) => { const sh = SHEETS[SHEETS.length - 1]; if (sh && sh.form) { sheetKeep(); sh.form[el.dataset.f] = el.dataset.v; sheetRender(); } };
// перед перерисовкой окна забрать в форму то, что набрано в полях (перерисовка не должна стирать ввод)
function sheetKeep() {
  const sh = SHEETS[SHEETS.length - 1];
  if (!sh || !sh.form) return;
  for (const t of sh.el.querySelectorAll('[data-f]')) if (t.matches('input, textarea, select')) sh.form[t.dataset.f] = t.type === 'checkbox' ? t.checked : t.value;
}

// Занято ли приложение (для обновления в фоне): открыто окно или идёт поздравление.
window.appBusy = () => SHEETS.length > 0 || !!document.querySelector('.mile');
