// Экран «Календарь»: один сплошной лист, прокручивается вверх и вниз, как обычная страница.
// Лист сразу на 20 лет в обе стороны, но название и дни рисуются только у месяцев возле экрана (calFill): у остальных —
// пустое место точной высоты. Поэтому открывается мгновенно, при прокрутке ничего не прыгает и не сбивается.
// У каждого дня кружок из двух половинок: левая — питание, правая — спорт (сиреневая — день отдыха).
// Два вида — «Месяц» и «Год» (год в кружках). «Выбрать фактор» подсвечивает дни, где он отмечен, остальные гаснут.
// Шапка закреплена и при прокрутке не меняется. Ушли от сегодняшнего месяца — появляется «К сегодняшнему дню».
// Касание дня открывает его в «Сегодня», касание месяца в виде «Год» — этот месяц в виде «Месяц».
const monthStart = (ym) => ym + '-01';
const monthShift = (ym, n) => Core.addMonths(monthStart(ym), n).slice(0, 7);
const CAL = { jump: true, tops: [], raf: 0, away: null, fx: '', key: '', hs: {}, w: 0, y0: 0, y: 0 }; // y0 — с какого года начинается нарисованный лист; y — прокрутка перед перерисовкой; tops — где начинается каждый месяц; hs — высоты месяцев по числу недель; fx — выбранный фактор
const CAL_YEARS = 20;
const calYear0 = () => +todayStr().slice(0, 4) - CAL_YEARS;
const calMode = () => (store.get('calmode', 'm') === 'y' ? 'y' : 'm');
const calFactor = () => { const f = CAL.fx && DOC.factors[CAL.fx]; if (!f || f.d) { CAL.fx = ''; return null; } return f; };

const wdRow = (cls) => '<div class="cal-wd' + (cls ? ' ' + cls : '') + '" aria-hidden="true">' + Core.WD_SHORT.map((w, i) => '<span' + (i > 4 ? ' class="we"' : '') + '>' + w + '</span>').join('') + '</div>';

SCREENS.cal = () => {
  const now = todayStr().slice(0, 7), y = calMode() === 'y', f = calFactor();
  CAL.y = window.scrollY;
  if (!VIEW.month) VIEW.month = now;
  const n = f ? Object.keys(Core.factorDays(DOC, f.id)).length : 0;
  const tools = '<div class="cal-tools">'
    + (f ? '<span class="chip on fxsel"><button type="button" data-a="cal-fx" aria-label="Выбран фактор: ' + esc(f.name) + '. Выбрать другой">' + (f.emo ? '<span class="emo">' + esc(f.emo) + '</span>' : '') + '<span class="nm">' + esc(f.name) + '</span><em>' + n + '</em></button>'
      + '<button type="button" class="x" data-a="cal-fx-x" aria-label="Показать все дни">' + icon('close') + '</button></span>'
      : Core.factors(DOC).length ? '<button type="button" class="chip" data-a="cal-fx">' + icon('tag') + '<span class="nm">Выбрать фактор</span></button>' : '<span></span>')
    + '<span class="legend" role="img" aria-label="Цвета оценок от 1 до 10; сиреневый — день отдыха"><i>1</i><b class="lg-bar"></b><i>10</i><b class="lg-rest"></b><i>отдых</i></span></div>';
  return '<div class="cal-head' + (y ? ' yr' : '') + '"><div class="seg" role="tablist">'
    + '<button type="button" role="tab" data-a="cal-mode" data-id="m" aria-selected="' + !y + '">Месяц</button>'
    + '<button type="button" role="tab" data-a="cal-mode" data-id="y" aria-selected="' + y + '">Год</button><i class="seg-t"></i></div>'
    + tools + (y ? '' : wdRow())
    + '<button type="button" class="cal-back" data-a="cal-today" tabindex="-1" aria-hidden="true">' + icon('chevR') + '<span>К сегодняшнему дню</span></button></div>'
    + '<div class="cal' + (y ? ' yr' : '') + (f ? ' hl' : '') + '" id="cal"' + (CAL.key === calKey() ? ' style="' + calVars() + '"' : '') + '>' + (y ? calYears() : calMonths()) + '</div>';
};
function dayLabel(d, x) {
  let s = Core.dayMonth(d);
  if (!x) return s;
  if (x.food) s += ', питание ' + x.food;
  if (x.rest) s += ', день отдыха'; else if (x.sport) s += ', спорт ' + x.sport;
  return s;
}
const calWeeks = (ym) => Math.ceil((Core.weekday(monthStart(ym)) + Core.monthLen(ym)) / 7);
// лист месяцев: пустые места; названия и дни допишет calFill
function calMonths() {
  const y0 = calYear0();
  let h = '';
  for (let y = y0; y <= y0 + 2 * CAL_YEARS; y++) {
    for (let mo = 1; mo <= 12; mo++) {
      const ym = y + '-' + String(mo).padStart(2, '0');
      h += '<section class="cal-m w' + calWeeks(ym) + '" data-m="' + ym + '"></section>';
    }
  }
  return h;
}
// дни месяца, крупно
function monthDays(ym) {
  const today = todayStr(), now = today.slice(0, 7), open = shownDay(), f = calFactor();
  const first = monthStart(ym), lead = Core.weekday(first), len = Core.monthLen(ym);
  let h = '<h2 class="cal-mh' + (ym === now ? ' cur' : '') + '">' + Core.MONTHS[+ym.slice(5) - 1] + (ym.slice(0, 4) !== now.slice(0, 4) ? ' <small>' + ym.slice(0, 4) + '</small>' : '') + '</h2>'
    + wdRow('in') + '<div class="cal-g">';
  for (let i = 0; i < lead; i++) h += '<span class="cd blank"></span>';
  for (let i = 0; i < len; i++) {
    const d = Core.addDays(first, i), x = DOC.days[d], fut = d > today, lv = f && x && x.f[f.id] ? x.f[f.id] : 0;
    h += '<button type="button" class="cd' + (d === today ? ' now' : '') + (d === open && d !== today ? ' sel' : '') + (fut ? ' fut' : '') + (lv ? ' hit' : '') + '" data-a="cal-day" data-d="' + d + '" aria-label="' + dayLabel(d, x) + '">'
      + '<span class="n">' + (i + 1) + '</span>' + discHtml(x, fut ? 'fut' : '') + (lv && f.k === 'lv' ? '<em class="lvd l' + lv + '"><i></i><i></i><i></i></em>' : '') + '</button>';
  }
  return h + '</div>';
}
// лист годов: по 12 маленьких месяцев
function calYears() {
  const y0 = calYear0();
  let h = '';
  for (let y = y0; y <= y0 + 2 * CAL_YEARS; y++) h += '<section class="cal-y w5" data-m="' + y + '-01"></section>';
  return h;
}
// месяцы года; день — один кружок, две половинки нарисованы фоном (в году их 365 — так втрое легче)
function yearMonths(y) {
  const today = todayStr(), now = today.slice(0, 7), f = calFactor();
  let h = '<h2 class="cal-yh' + (y === +now.slice(0, 4) ? ' cur' : '') + '">' + y + '</h2><div class="cal-yg">';
  for (let mo = 1; mo <= 12; mo++) {
    const ym = y + '-' + String(mo).padStart(2, '0'), first = monthStart(ym), lead = Core.weekday(first), len = Core.monthLen(ym);
    h += '<button type="button" class="ym' + (ym === now ? ' cur' : '') + '" data-a="cal-month" data-m="' + ym + '" aria-label="' + Core.MONTHS[mo - 1] + ' ' + y + '"><b>' + Core.MONTHS[mo - 1] + '</b><span class="mg">';
    for (let i = 0; i < lead; i++) h += '<i></i>';
    for (let i = 0; i < len; i++) {
      const d = Core.addDays(first, i), x = DOC.days[d], c = x ? Core.halves(x) : null;
      h += '<i class="md' + (d === today ? ' now' : '') + (d > today ? ' fut' : '') + (f && x && x.f[f.id] ? ' hit' : '') + '"' + (c && (c.l || c.r) ? ' style="' + (c.l ? '--dl:' + c.l + ';' : '') + (c.r ? '--dr:' + c.r : '') + '"' : '') + '></i>';
    }
    for (let i = lead + len; i < 42; i++) h += '<i></i>'; // всегда 6 недель: месяцы одной высоты
    h += '</span></button>';
  }
  return h + '</div>';
}
function calFillOne(sec) {
  if (sec.classList.contains('ok')) return;
  sec.insertAdjacentHTML('beforeend', nb(calMode() === 'y' ? yearMonths(+sec.dataset.m.slice(0, 4)) : monthDays(sec.dataset.m)));
  sec.classList.add('ok');
}
// высоты пустых месяцев — по настоящему, нарисованному здесь же: зависят от ширины экрана.
// Известны — стоят сразу в разметке: иначе при перерисовке лист на миг стал бы короче и место на экране сбилось бы.
const calKey = () => calMode() + document.documentElement.clientWidth + 'x' + (window.innerHeight < 500 ? 1 : 0);
const calVars = () => Object.keys(CAL.hs).map((k) => '--h' + k + ':' + CAL.hs[k].toFixed(3) + 'px').join(';');
function calHeights() {
  const cal = $('#cal'), key = calKey();
  CAL.w = document.documentElement.clientWidth;
  if (CAL.key !== key) {
    const sec = calMode() === 'y' ? $('.cal-y[data-m="' + todayStr().slice(0, 4) + '-01"]') : $('.cal-m[data-m="' + todayStr().slice(0, 7) + '"]');
    calFillOne(sec);
    const H = sec.getBoundingClientRect().height, hs = {};
    if (calMode() === 'y') hs[5] = H;
    else {
      const cd = $$('.cd', sec), pitch = cd[7].getBoundingClientRect().top - cd[0].getBoundingClientRect().top, n = calWeeks(sec.dataset.m);
      for (const k of [4, 5, 6]) hs[k] = H + (k - n) * pitch;
    }
    CAL.key = key; CAL.hs = hs;
  }
  cal.style.cssText = calVars();
}
// дорисовать дни у месяцев возле экрана: сначала видимые, потом соседние — понемногу, не дольше ms за кадр
function calFill(ms) {
  if (TAB !== 'cal' || !CAL.tops.length) return;
  const y = window.scrollY, H = window.innerHeight, t0 = performance.now(), list = [];
  for (const [top, , h, sec] of CAL.tops) {
    if (top > y + H * 2.4) break;
    if (top + h < y - H * 1.4 || sec.classList.contains('ok')) continue;
    list.push([top + h < y ? y - top - h : top > y + H ? top - y - H : 0, sec]);
  }
  if (!list.length) return;
  list.sort((a, b) => a[0] - b[0]);
  for (const [far, sec] of list) {
    if (far > 0 && performance.now() - t0 > ms) { requestAnimationFrame(() => calFill(5)); return; }
    calFillOne(sec);
  }
}

// где на странице начинается кусок (с поправкой на закреплённую шапку)
const calHeadH = () => { const hd = $('.cal-head'); return hd ? hd.offsetHeight : 0; };
const calTopOf = (sec) => sec.getBoundingClientRect().top + window.scrollY - calHeadH() - 4;
const calSecs = () => [...document.querySelectorAll('.cal-m, .cal-y')];
function calMeasure() { const hd = calHeadH(), y = window.scrollY; CAL.tops = calSecs().map((s) => { const b = s.getBoundingClientRect(); return [b.top + y - hd - 4, s.dataset.m, b.height, s]; }); }
const calBottomPad = () => { const t = $('#tabs'); return t && !WIDE() ? window.innerHeight - t.getBoundingClientRect().top + 14 : 24; };
// какой месяц сейчас сверху; виден ли сегодняшний — если нет, появляется «К сегодняшнему дню»
function calTrack() {
  CAL.raf = 0;
  if (TAB !== 'cal' || !CAL.tops.length) return;
  const y = window.scrollY + 1, H = window.innerHeight, yr = calMode() === 'y';
  let m = CAL.tops[0][1];
  for (const [t, ym] of CAL.tops) { if (t <= y) m = ym; else break; }
  VIEW.month = yr ? (VIEW.month.slice(0, 4) === m.slice(0, 4) ? VIEW.month : m) : m;
  const now = todayStr().slice(0, 7), key = yr ? now.slice(0, 4) + '-01' : now;
  const cur = CAL.tops.find((x) => x[1] === key);
  let away = 0; // 0 — сегодня видно, 1 — сегодня выше, −1 — ниже
  if (cur) { const top = cur[0], bot = top + cur[2]; if (bot < y + 60) away = 1; else if (top > y + H - calHeadH() - calBottomPad() - 60) away = -1; }
  if (away !== CAL.away) {
    CAL.away = away;
    const b = $('.cal-back');
    if (b) { b.classList.toggle('on', !!away); b.classList.toggle('up', away === 1); b.tabIndex = away ? 0 : -1; b.setAttribute('aria-hidden', away ? 'false' : 'true'); }
  }
  calFill(5);
}
// показать месяц ym: сегодняшний — внизу экрана (прошлое видно выше), другой — сверху; сразу или плавно
function calScrollTo(ym, smooth) {
  const yr = calMode() === 'y', key = yr ? ym.slice(0, 4) + '-01' : ym, sec = $('#cal section[data-m="' + key + '"]');
  if (!sec) return;
  calFillOne(sec);
  let top = calTopOf(sec);
  if (ym === todayStr().slice(0, 7)) {
    const el = yr ? $('.ym[data-m="' + ym + '"]') || sec : sec;
    const pair = yr ? null : [sec.previousElementSibling, sec.nextElementSibling].find((x) => x && Math.abs(x.getBoundingClientRect().top - sec.getBoundingClientRect().top) < 2); // на широком экране рядом стоит ещё один месяц, он может быть длиннее
    const bottom = Math.max(el.getBoundingClientRect().bottom, pair ? pair.getBoundingClientRect().bottom : 0) + window.scrollY, room = window.innerHeight - calBottomPad();
    top = yr ? Math.max(top, bottom - room) : Math.min(top, Math.max(0, bottom - room));
    // месяц выше экрана (телефон боком): сегодняшний день всё равно должен быть виден целиком
    const cell = yr ? null : $('.cd.now', sec);
    if (cell) top = Math.max(top, cell.getBoundingClientRect().bottom + window.scrollY + 8 - room);
  }
  window.scrollTo({ top: Math.max(0, top), behavior: smooth && !REDUCED() ? 'smooth' : 'auto' });
}
// Наступил Новый год, а календарь открыт: лист начинается уже с другого года — прокручиваем на столько же,
// чтобы на экране остался тот же месяц. was — где месяцы стояли на прежнем листе.
function calKeep(was) {
  const from = was.filter((x) => x[0] <= CAL.y + 1).pop() || was[0], to = from && CAL.tops.find((x) => x[1] === from[1]);
  if (to) window.scrollTo(0, Math.max(0, CAL.y + to[0] - from[0]));
}
AFTER.push(() => {
  if (TAB !== 'cal') { CAL.jump = true; CAL.away = null; CAL.tops = []; return; }
  const was = CAL.tops, y0 = CAL.y0;
  calHeights();
  calMeasure();
  CAL.y0 = calYear0();
  if (CAL.jump) { CAL.jump = false; calScrollTo(VIEW.month); }
  else if (y0 && y0 !== CAL.y0) calKeep(was);
  CAL.away = null;
  calTrack();
});
window.addEventListener('scroll', () => { if (TAB === 'cal' && !CAL.raf) CAL.raf = requestAnimationFrame(calTrack); }, { passive: true });
window.addEventListener('resize', () => {
  if (TAB !== 'cal' || !started()) return;
  if (document.documentElement.clientWidth === CAL.w) { calMeasure(); calTrack(); return; }
  const m = CAL.away === 0 ? todayStr().slice(0, 7) : VIEW.month; // экран повернули: другая ширина — другие высоты; остаёмся на том же месяце
  calHeights(); calMeasure(); calScrollTo(m); VIEW.month = m; calFill(0);
});

ACT['cal-day'] = (el) => {
  setDay(el.dataset.d);
  go('today');
};
// сменить вид, не теряя места: тот же месяц (или его год) сверху; лист мягко проявляется
function calSwitch(mode, ym) {
  if (ym) VIEW.month = ym;
  else if (calMode() === 'm' && CAL.away === 0) VIEW.month = todayStr().slice(0, 7); // сегодняшний день был на экране — к нему и вернёмся
  store.set('calmode', mode);
  CAL.jump = true;
  render();
  if (REDUCED()) return;
  const y = window.scrollY, H = window.innerHeight; // только то, что на экране: весь лист — 40 лет, двигать его целиком телефону тяжело
  for (const [top, , h, sec] of CAL.tops) if (sec.animate && top + h > y && top < y + H) sec.animate([{ opacity: 0, transform: 'translate3d(0,8px,0)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.2, .8, .25, 1)' });
}
ACT['cal-mode'] = (el) => { if (el.dataset.id !== calMode()) calSwitch(el.dataset.id); };
ACT['cal-month'] = (el) => calSwitch('m', el.dataset.m);
ACT['cal-today'] = () => {
  const now = todayStr().slice(0, 7), sec = $('#cal section[data-m="' + (calMode() === 'y' ? now.slice(0, 4) + '-01' : now) + '"]');
  if (sec) calFillOne(sec); // издалека пролетаем мимо пустых месяцев — тот, куда едем, уже готов
  calScrollTo(now, true);
};

// ---------- выбрать фактор ----------
ACT['cal-fx'] = () => {
  openSheet({
    title: 'Выбрать фактор',
    live: true,
    body: () => {
      const lay = Core.layout(DOC);
      if (!lay.length) return '<p class="lead">Факторов пока нет. Добавь их на экране «Сегодня» — и здесь можно будет подсветить дни, где они отмечены.</p>';
      return '<p class="lead">Дни с этим фактором останутся яркими, остальные погаснут — так легче заметить связь.</p>'
        + lay.map(({ group, items }) => '<div class="fx-g plain">' + (group ? '<h3>' + esc(group.name) + '</h3>' : lay.length > 1 ? '<h3>Другое</h3>' : '')
          + '<div class="chips">' + items.map((f) => '<button type="button" class="chip' + (f.id === CAL.fx ? ' on' : '') + '" data-a="cal-fx-pick" data-id="' + f.id + '">' + (f.emo ? '<span class="emo">' + esc(f.emo) + '</span>' : '') + '<span class="nm">' + esc(f.name) + '</span></button>').join('') + '</div></div>').join('');
    },
    foot: () => (CAL.fx ? '<button type="button" class="btn wide" data-a="cal-fx-x">Показать все дни</button>' : ''),
  });
};
function calSetFactor(id) {
  CAL.fx = id;
  if (SHEETS.length) closeSheet();
  const y = window.scrollY, y0 = CAL.y0;
  render();
  if (CAL.y0 === y0 && window.scrollY !== y) { window.scrollTo(0, y); calTrack(); }
  const c = $('#cal');
  if (c && c.animate && !REDUCED()) c.animate([{ opacity: 0.5 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' });
}
ACT['cal-fx-pick'] = (el) => calSetFactor(el.dataset.id === CAL.fx ? '' : el.dataset.id);
ACT['cal-fx-x'] = () => calSetFactor('');
