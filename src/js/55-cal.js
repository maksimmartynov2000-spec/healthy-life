// Экран «Календарь»: один сплошной лист, прокручивается вверх и вниз, как обычная страница; дописывается сам.
// У каждого дня кружок из двух половинок: левая — питание, правая — спорт (сиреневая — день отдыха).
// Два вида — «Месяц» и «Год» (год в кружках). «Выбрать фактор» подсвечивает дни, где он отмечен, остальные гаснут.
// Шапка закреплена и при прокрутке не меняется. Ушли от сегодняшнего месяца — появляется «К сегодняшнему дню».
// Касание дня открывает его в «Сегодня», касание месяца в виде «Год» — этот месяц в виде «Месяц».
const monthStart = (ym) => ym + '-01';
const monthShift = (ym, n) => Core.addMonths(monthStart(ym), n).slice(0, 7);
const CAL = { from: '', to: '', jump: true, tops: [], raf: 0, away: null, fx: '' }; // from/to — первый и последний месяц листа; fx — выбранный фактор
const CAL_BACK = 6, CAL_AHEAD = 2, CAL_MORE = 12;
const calMin = () => monthShift(todayStr().slice(0, 7), -240); // не дальше 20 лет в каждую сторону
const calMax = () => monthShift(todayStr().slice(0, 7), 240);
const calMode = () => (store.get('calmode', 'm') === 'y' ? 'y' : 'm');
const calFactor = () => { const f = CAL.fx && DOC.factors[CAL.fx]; if (!f || f.d) { CAL.fx = ''; return null; } return f; };

function calRange() {
  const now = todayStr().slice(0, 7), want = VIEW.month || now;
  let from = monthShift(now, -CAL_BACK), to = monthShift(now, CAL_AHEAD - 1);
  const first = Object.keys(DOC.days).sort()[0];
  if (first && first.slice(0, 7) < from) from = first.slice(0, 7) < calMin() ? calMin() : first.slice(0, 7);
  if (want < from) from = want;
  if (want > to) to = monthShift(want, 1);
  if (!CAL.from || from < CAL.from) CAL.from = from;
  if (!CAL.to || to > CAL.to) CAL.to = to;
  if (calMode() === 'y') { CAL.from = CAL.from.slice(0, 4) + '-01'; CAL.to = CAL.to.slice(0, 4) + '-12'; } // в виде «Год» — целые годы
  else if ((+CAL.from.slice(0, 4) * 12 + +CAL.from.slice(5)) % 2 === 0) CAL.from = monthShift(CAL.from, -1); // лист начинается с нечётного месяца: на широком экране месяцы идут парами
}
const wdRow = (cls) => '<div class="cal-wd' + (cls ? ' ' + cls : '') + '" aria-hidden="true">' + Core.WD_SHORT.map((w, i) => '<span' + (i > 4 ? ' class="we"' : '') + '>' + w + '</span>').join('') + '</div>';

SCREENS.cal = () => {
  const now = todayStr().slice(0, 7), y = calMode() === 'y', f = calFactor();
  if (!VIEW.month) VIEW.month = now;
  calRange();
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
    + '<div class="cal' + (y ? ' yr' : '') + (f ? ' hl' : '') + '" id="cal">' + (y ? calYears(CAL.from, CAL.to) : calMonths(CAL.from, CAL.to)) + '</div>';
};
function dayLabel(d, x) {
  let s = Core.dayMonth(d);
  if (!x) return s;
  if (x.food) s += ', питание ' + x.food;
  if (x.rest) s += ', день отдыха'; else if (x.sport) s += ', спорт ' + x.sport;
  return s;
}
// месяцы с fromM по toM включительно, крупно
function calMonths(fromM, toM) {
  const today = todayStr(), open = shownDay(), now = today.slice(0, 7), f = calFactor();
  let h = '';
  for (let ym = fromM; ym <= toM; ym = monthShift(ym, 1)) {
    const first = monthStart(ym), lead = Core.weekday(first), len = Core.monthLen(ym);
    h += '<section class="cal-m" data-m="' + ym + '"><h2 class="cal-mh' + (ym === now ? ' cur' : '') + '">' + Core.MONTHS[+ym.slice(5) - 1]
      + (ym.slice(0, 4) !== now.slice(0, 4) ? ' <small>' + ym.slice(0, 4) + '</small>' : '') + '</h2>' + wdRow('in') + '<div class="cal-g">';
    for (let i = 0; i < lead; i++) h += '<span class="cd blank"></span>';
    for (let i = 0; i < len; i++) {
      const d = Core.addDays(first, i), x = DOC.days[d], fut = d > today, lv = f && x && x.f[f.id] ? x.f[f.id] : 0;
      h += '<button type="button" class="cd' + (d === today ? ' now' : '') + (d === open && d !== today ? ' sel' : '') + (fut ? ' fut' : '') + (lv ? ' hit' : '') + '" data-a="cal-day" data-d="' + d + '" aria-label="' + dayLabel(d, x) + '">'
        + '<span class="n">' + (i + 1) + '</span>' + discHtml(x, fut ? 'fut' : '') + (lv && f.k === 'lv' ? '<em class="lvd l' + lv + '"><i></i><i></i><i></i></em>' : '') + '</button>';
    }
    h += '</div></section>';
  }
  return h;
}
// годы целиком: по 12 маленьких месяцев, день — маленький кружок из двух половинок
function calYears(fromM, toM) {
  const today = todayStr(), now = today.slice(0, 7), f = calFactor();
  let h = '';
  for (let y = +fromM.slice(0, 4); y <= +toM.slice(0, 4); y++) {
    h += '<section class="cal-y" data-m="' + y + '-01"><h2 class="cal-yh' + (y === +now.slice(0, 4) ? ' cur' : '') + '">' + y + '</h2><div class="cal-yg">';
    for (let mo = 1; mo <= 12; mo++) {
      const ym = y + '-' + String(mo).padStart(2, '0'), first = monthStart(ym), lead = Core.weekday(first), len = Core.monthLen(ym);
      h += '<button type="button" class="ym' + (ym === now ? ' cur' : '') + '" data-a="cal-month" data-m="' + ym + '" aria-label="' + Core.MONTHS[mo - 1] + ' ' + y + '"><b>' + Core.MONTHS[mo - 1] + '</b><span class="mg">';
      for (let i = 0; i < lead; i++) h += '<i></i>';
      for (let i = 0; i < len; i++) {
        const d = Core.addDays(first, i), x = DOC.days[d];
        h += '<i class="md' + (d === today ? ' now' : '') + (d > today ? ' fut' : '') + (f && x && x.f[f.id] ? ' hit' : '') + '">' + discHtml(x) + '</i>';
      }
      for (let i = lead + len; i < 42; i++) h += '<i></i>'; // всегда 6 недель: месяцы одной высоты
      h += '</span></button>';
    }
    h += '</div></section>';
  }
  return h;
}

// где на странице начинается кусок (с поправкой на закреплённую шапку)
const calHeadH = () => { const hd = $('.cal-head'); return hd ? hd.offsetHeight : 0; };
const calTopOf = (sec) => sec.getBoundingClientRect().top + window.scrollY - calHeadH() - 4;
const calSecs = () => [...document.querySelectorAll('.cal-m, .cal-y')];
function calMeasure() { CAL.tops = calSecs().map((s) => [calTopOf(s), s.dataset.m, s.offsetHeight]); }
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
  calGrow();
}
// дописать лист, когда до края осталось меньше полутора экранов
function calGrow() {
  const cal = $('#cal');
  if (!cal) return;
  const H = window.innerHeight, docH = document.documentElement.scrollHeight, yr = calMode() === 'y';
  const part = (a, b) => (yr ? calYears(a, b) : calMonths(a, b));
  if (window.scrollY + H > docH - H * 1.5 && CAL.to < calMax()) {
    const from = monthShift(CAL.to, 1);
    CAL.to = monthShift(CAL.to, CAL_MORE);
    cal.insertAdjacentHTML('beforeend', part(from, CAL.to));
    calMeasure();
  } else if (window.scrollY < H * 0.8 && CAL.from > calMin()) {
    const to = monthShift(CAL.from, -1);
    CAL.from = monthShift(CAL.from, -CAL_MORE);
    const h0 = document.documentElement.scrollHeight;
    cal.insertAdjacentHTML('afterbegin', part(CAL.from, to));
    window.scrollBy(0, document.documentElement.scrollHeight - h0); // лист вырос сверху — остаёмся на том же месте
    calMeasure();
  }
}
// показать месяц ym: сегодняшний — внизу экрана (прошлое видно выше), другой — сверху; сразу или плавно
function calScrollTo(ym, smooth) {
  const yr = calMode() === 'y', key = yr ? ym.slice(0, 4) + '-01' : ym, sec = $('#cal [data-m="' + key + '"]');
  if (!sec || !sec.matches('.cal-m, .cal-y')) return;
  let top = calTopOf(sec);
  if (ym === todayStr().slice(0, 7)) {
    const el = yr ? $('.ym[data-m="' + ym + '"]') || sec : sec;
    const bottom = el.getBoundingClientRect().bottom + window.scrollY, room = window.innerHeight - calBottomPad();
    top = yr ? Math.max(top, bottom - room) : Math.min(top, Math.max(0, bottom - room));
    // месяц выше экрана (телефон боком): сегодняшний день всё равно должен быть виден целиком
    const cell = yr ? null : $('.cd.now', sec);
    if (cell) top = Math.max(top, cell.getBoundingClientRect().bottom + window.scrollY + 8 - room);
  }
  window.scrollTo({ top: Math.max(0, top), behavior: smooth && !REDUCED() ? 'smooth' : 'auto' });
}
AFTER.push(() => {
  if (TAB !== 'cal') { CAL.from = ''; CAL.to = ''; CAL.jump = true; CAL.away = null; return; }
  calMeasure();
  if (CAL.jump) { CAL.jump = false; calScrollTo(VIEW.month); calMeasure(); }
  CAL.away = null;
  calTrack();
});
window.addEventListener('scroll', () => { if (TAB === 'cal' && !CAL.raf) CAL.raf = requestAnimationFrame(calTrack); }, { passive: true });
window.addEventListener('resize', () => { if (TAB === 'cal' && started()) { calMeasure(); calTrack(); } });

ACT['cal-day'] = (el) => {
  setDay(el.dataset.d);
  go('today');
};
// сменить вид, не теряя места: тот же месяц (или его год) сверху; лист мягко проявляется
function calSwitch(mode, ym) {
  if (ym) VIEW.month = ym;
  store.set('calmode', mode);
  CAL.from = ''; CAL.to = ''; CAL.jump = true;
  render();
  const c = $('#cal');
  if (c && c.animate && !REDUCED()) c.animate([{ opacity: 0, transform: 'scale(.985)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.2, .8, .25, 1)' });
}
ACT['cal-mode'] = (el) => { if (el.dataset.id !== calMode()) calSwitch(el.dataset.id); };
ACT['cal-month'] = (el) => calSwitch('m', el.dataset.m);
ACT['cal-today'] = () => {
  const now = todayStr().slice(0, 7);
  const key = calMode() === 'y' ? now.slice(0, 4) + '-01' : now;
  if (!$('#cal [data-m="' + key + '"]')) { VIEW.month = now; CAL.from = ''; CAL.to = ''; CAL.jump = true; render(); return; }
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
  const y = window.scrollY;
  render();
  window.scrollTo(0, y);
  const c = $('#cal');
  if (c && c.animate && !REDUCED()) c.animate([{ opacity: 0.5 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' });
}
ACT['cal-fx-pick'] = (el) => calSetFactor(el.dataset.id === CAL.fx ? '' : el.dataset.id);
ACT['cal-fx-x'] = () => calSetFactor('');
