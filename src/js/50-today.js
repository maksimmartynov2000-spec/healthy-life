// Экран «Сегодня» — любой день: неделя сверху, персонаж, две оценки, факторы дня и заметка.
// Каждое касание сохраняется сразу. Свайп влево-вправо листает дни, свайп по неделе — недели.
const shownDay = () => VIEW.tday || DRAWN || todayStr();
let SAY = null; // фраза персонажа, сказанная в ответ на оценку: {d, text}
function setDay(d) {
  noteFlush();
  if (SAY && SAY.d !== d) SAY = null;
  VIEW.tday = d === todayStr() ? '' : d;
}
const RATE = { food: ['Питание', 'food'], sport: ['Спорт', 'sport'] };
const WORDS = ['', 'тяжёлый день', 'плохо', 'слабо', 'так себе', 'средне', 'нормально', 'хорошо', 'очень хорошо', 'отлично', 'идеально'];

function dayTitle(d, today) {
  const n = Core.diff(d, today);
  return n === 0 ? 'Сегодня' : n === -1 ? 'Вчера' : n === 1 ? 'Завтра' : Core.dateText(d, today);
}
function dayEyebrow(d, today) {
  const n = Core.diff(d, today), wd = cap(Core.WD_FULL[Core.weekday(d)]);
  return n >= -1 && n <= 1 ? wd + ' · ' + Core.dayMonth(d) : wd;
}
// кружок дня: левая половинка — питание, правая — спорт
function discHtml(x, cls) {
  const h = Core.halves(x);
  return '<i class="disc' + (cls ? ' ' + cls : '') + '"><i' + (h.l ? ' style="background:' + h.l + '"' : '') + '></i><i' + (h.r ? ' style="background:' + h.r + '"' : '') + '></i></i>';
}
function weekHtml(d, today) {
  const st = Core.weekStart(d);
  let h = '<div class="week" id="week">';
  for (let i = 0; i < 7; i++) {
    const x = Core.addDays(st, i);
    h += '<button type="button" class="wd' + (x === today ? ' now' : '') + (x === d ? ' sel' : '') + (x > today ? ' fut' : '') + '" data-a="t-day" data-d="' + x + '" aria-label="' + Core.dayMonth(x) + '"'
      + (x === d ? ' aria-current="date"' : '') + '><span>' + Core.WD_SHORT[i] + '</span><b>' + +x.slice(8) + '</b>' + discHtml(DOC.days[x], x > today ? 'fut' : '') + '</button>';
  }
  return h + '</div>';
}
function topHtml(d, today) {
  return '<div class="top-t"><div class="eyebrow">' + dayEyebrow(d, today) + '</div><h1 class="dh">' + dayTitle(d, today) + '</h1></div>'
    + '<div class="top-r">' + (d !== today ? '<button type="button" class="btn sm" data-a="t-today">Сегодня</button>' : '')
    + '<span class="arrows"><button type="button" class="top-btn" data-a="t-prev" aria-label="Предыдущий день">' + icon('chevL') + '</button>'
    + '<button type="button" class="top-btn" data-a="t-next" aria-label="Следующий день">' + icon('chevR') + '</button></span></div>';
}

SCREENS.today = () => {
  const today = todayStr(), d = shownDay();
  return '<header class="top" id="ttop">' + topHtml(d, today) + '</header>'
    + '<div class="pager">' + weekHtml(d, today) + '</div>'
    + '<div class="pager">' + dayBody(d) + '</div>';
};
// день открыт листанием: сам день (и неделя, если она другая) уже на месте — осталось обновить заголовок и отметку в неделе
function dayDone(d) {
  const today = todayStr(), w = $('#week');
  $('#ttop').innerHTML = nb(topHtml(d, today));
  if (w && !w.querySelector('.wd.sel[data-d="' + d + '"]')) w.outerHTML = nb(weekHtml(d, today));
}
SWIPES.today = [
  { area: '.week', cur: shownDay, step: (d, dir) => Core.addDays(d, 7 * dir), set: setDay, done: dayDone,
    panes: (f, t) => [['#week', weekHtml(t, todayStr())], ['#tswipe', dayBody(t)]], fade: ['.top-t'] },
  { area: '#app', cur: shownDay, step: (d, dir) => Core.addDays(d, dir), set: setDay, done: dayDone,
    panes: (f, t) => [['#tswipe', dayBody(t)], ['#week', Core.weekStart(t) !== Core.weekStart(f) ? weekHtml(t, todayStr()) : null]], fade: ['.top-t'] },
];
ACT['t-day'] = (el) => { const d = el.dataset.d, cur = shownDay(); if (d !== cur) slide(d > cur ? 1 : -1, d); };
ACT['t-today'] = () => { const t = todayStr(), cur = shownDay(); if (cur !== t) slide(t > cur ? 1 : -1, t); };
ACT['t-prev'] = () => slide(-1);
ACT['t-next'] = () => slide(1);

// ---------- день ----------
function dayBody(d) {
  const today = todayStr(), x = Core.dayOf(DOC, d), fut = d > today;
  let h = '<div class="swipe' + (fut ? ' fut' : '') + '" id="tswipe"><div class="t-col">' + sceneHtml(d, x, fut);
  if (fut) return h + '</div></div>';
  h += rateCard('food', x) + rateCard('sport', x) + '</div><div class="t-col">' + factorsHtml(x) + noteHtml(x) + '</div></div>';
  return h;
}
// настроение персонажа по дню
function moodOf(d, x) {
  if (d > todayStr()) return 'sleep';
  const vs = [x.food, x.sport].filter(Boolean);
  if (vs.length && vs.reduce((a, b) => a + b, 0) / vs.length >= 7.5) return 'joy';
  return 'idle';
}
// что персонаж говорит сам, пока его не спросили
function sayOf(d, x) {
  const today = todayStr(), sp = x.sport > 0 || !!x.rest;
  if (d > today) return 'Этот день ещё впереди. Я пока посплю.';
  if (x.food && sp) return d === today ? 'День отмечен. Спасибо, что зашла!' : 'Этот день отмечен.';
  if (x.food) return 'Питание отмечено. А как со спортом?';
  if (sp) return 'Спорт отмечен. А как с питанием?';
  if (d !== today) return 'За этот день оценок нет. Можно поставить сейчас.';
  const h = now().getHours();
  return h < 5 ? 'Уже поздно. Отметим день — и спать?' : h < 12 ? 'Доброе утро! Как настроение?' : h < 18 ? 'Привет! Как проходит день?' : 'Добрый вечер! Как прошёл день?';
}
const STARS = [[7, 52, 1], [31, 40, 0], [40, 58, 2], [49, 34, 1], [57, 50, 0], [66, 36, 2], [75, 56, 1], [84, 30, 0], [96, 60, 2]];
// небо над катком — по часам: утро, день, вечер с огоньками, ночь
const skyOf = () => { const h = now().getHours(); return h < 5 || h >= 22 ? 't-night' : h < 9 ? 't-morn' : h < 17 ? 't-day' : 't-eve'; };
function sceneHtml(d, x, fut) {
  const text = SAY && SAY.d === d ? SAY.text : sayOf(d, x);
  return '<section class="scene ' + skyOf() + '" data-zefbox><div class="sky" aria-hidden="true">'
    + STARS.map(([l, t, k]) => '<i class="star s' + k + '" style="left:' + l + '%;top:' + t + '%"></i>').join('')
    + '<svg class="moon" viewBox="0 0 40 40"><path d="M33 24.500A14.500 14.500 0 0 1 15.500 7 14.500 14.500 0 1 0 33 24.500z"/></svg></div>'
    + '<div class="rink" aria-hidden="true"><i class="ln"></i><i class="gl"></i><i class="lw"><i class="lm a"></i><i class="lm b"></i></i></div>'
    + '<button type="button" class="pet" data-a="pet" aria-label="' + esc(DOC.pet.name) + '">' + Zef.html(moodOf(d, x)) + '</button>'
    + '<div class="say"><p id="say">' + esc(nb(text)) + '</p></div></section>';
}
function rateValue(k, x) {
  if (k === 'sport' && x.rest) return '<b style="color:' + Core.REST + '">отдых</b>';
  const v = x[k];
  return v ? '<i>' + WORDS[v] + '</i><b style="color:' + Core.colorOf(v) + '">' + v + '</b>' : '<i class="no">нет оценки</i>';
}
function meterAttrs(k, x) {
  const v = x[k];
  return ' aria-valuenow="' + v + '" aria-valuetext="' + (k === 'sport' && x.rest ? 'день отдыха' : v ? v + ' — ' + WORDS[v] : 'нет оценки') + '"';
}
function rateCard(k, x) {
  const v = x[k], rest = k === 'sport' && !!x.rest;
  let h = '<section class="card rate' + (rest ? ' resting' : '') + '" id="rate-' + k + '" data-k="' + k + '"><div class="rate-h"><span class="rate-ic">' + icon(RATE[k][1]) + '</span><h2>' + RATE[k][0] + '</h2><span class="rate-v">' + rateValue(k, x) + '</span></div>'
    + '<div class="meter" role="slider" tabindex="0" aria-label="' + RATE[k][0] + ': оценка от 1 до 10" aria-valuemin="0" aria-valuemax="10"' + meterAttrs(k, x) + ' data-k="' + k + '" style="--c:' + (Core.colorOf(v) || 'transparent') + '">';
  for (let i = 1; i <= 10; i++) h += '<i class="pl' + (i <= v ? ' on' : '') + (i === v ? ' cur' : '') + '">' + i + '</i>';
  h += '</div>';
  if (k === 'sport') h += '<button type="button" class="chip rest' + (rest ? ' on' : '') + '" data-a="rest" aria-pressed="' + rest + '">' + icon('moon') + '<span>День отдыха</span></button>';
  return h + '</section>';
}
function meterPaint(el, v) {
  el.style.setProperty('--c', Core.colorOf(v) || 'transparent');
  [...el.children].forEach((p, i) => { p.classList.toggle('on', i < v); p.classList.toggle('cur', i === v - 1); });
}
// обновить на месте всё, что зависит от оценок открытого дня: карточки, неделю, персонажа
function patchDay(d) {
  if (TAB !== 'today' || shownDay() !== d) return;
  const x = Core.dayOf(DOC, d), box = $('#tswipe');
  if (!box) return;
  for (const k of ['food', 'sport']) {
    const card = $('#rate-' + k, box);
    if (!card) continue;
    const m = $('.meter', card), rest = k === 'sport' && !!x.rest;
    card.classList.toggle('resting', rest);
    $('.rate-v', card).innerHTML = rateValue(k, x);
    meterPaint(m, x[k]);
    m.setAttribute('aria-valuenow', x[k]);
    m.setAttribute('aria-valuetext', rest ? 'день отдыха' : x[k] ? x[k] + ' — ' + WORDS[x[k]] : 'нет оценки');
    const chip = $('.chip.rest', card);
    if (chip) { chip.classList.toggle('on', rest); chip.setAttribute('aria-pressed', rest); }
  }
  const wk = $('#week');
  if (wk) wk.outerHTML = weekHtml(d, todayStr());
  if (!SAY || SAY.d !== d) sayText(sayOf(d, x));
  petMood(moodOf(d, x));
}
function sayText(text, pop) {
  const p = $('#tswipe #say');
  text = nb(text);
  if (!p || p.textContent === text) return;
  p.textContent = text;
  const b = p.parentNode;
  sayFit();
  if (b.animate && !REDUCED()) b.animate(pop ? [{ transform: 'scale(.9)', opacity: 0.3 }, { transform: 'scale(1.03)', opacity: 1, offset: 0.6 }, { transform: 'none', opacity: 1 }] : [{ opacity: 0.35 }, { opacity: 1 }], { duration: pop ? 360 : 240, easing: 'cubic-bezier(.2, .8, .3, 1)' });
}
// Сцена не меняет высоту от длины фразы (иначе карточки под пальцем прыгают): длинная фраза — чуть мельче;
// луна гаснет, когда облачко поднялось до неё.
function sayFit() {
  const b = $('#tswipe .say'), sc = b && b.closest('.scene');
  if (!b) return;
  b.classList.remove('sm', 'xs');
  const cs = getComputedStyle(sc);
  const room = parseFloat(cs.minHeight) - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  if (b.offsetHeight > room) b.classList.add('sm');
  if (b.offsetHeight > room) { b.classList.remove('sm'); b.classList.add('xs'); }
  sc.classList.toggle('nomoon', b.offsetTop < 60);
}
AFTER.push(() => { if (TAB === 'today') sayFit(); });
addEventListener('resize', () => { if (TAB === 'today') sayFit(); });
let moodTm = 0;
// настроение персонажа: mood на ms миллисекунд (потом — обычное для дня) или насовсем
function petMood(mood, ms) {
  const el = $('#tswipe .pet .zef');
  if (!el) return;
  clearTimeout(moodTm);
  Zef.setStill(el, mood);
  if (Zef.at === el) Zef.mood(mood);
  if (ms) moodTm = setTimeout(() => { const d = shownDay(), t = document.activeElement; petMood(t && t.id === 'note' && canEdit(d) ? 'watch' : moodOf(d, Core.dayOf(DOC, d))); }, ms);
}
ACT.pet = (el, e) => {
  const d = shownDay();
  if (d > todayStr()) { sayText('Тс-с… Я сплю. Приходи в этот день.', true); SAY = { d, text: 'Тс-с… Я сплю. Приходи в этот день.' }; return; }
  const kind = React.touch(e);
  if (!kind) return;
  const text = phrase(kind !== 'tapDizzy' && ++petN % 3 === 0 ? 'tap' : kind); // каждая третья фраза — не про касание, а просто тёплая
  SAY = { d, text };
  sayText(text, true);
};
let petN = 0;
// Живая Мелли на «Сегодня»: холст переезжает в сцену открытого дня. keep — тот же день, движения не прерывать;
// dir — день только что перелистнули: качнулась, как после остановки
let PET_DIR = 0;
function petMount(act) {
  const el = TAB === 'today' && started() && $('#tswipe .pet .zef');
  if (!el || Splash.pet) return; // на заставке Мелли сейчас нужна сама
  const d = shownDay(), dir = PET_DIR;
  PET_DIR = 0;
  if (!Zef.mount(el, { mood: moodOf(d, Core.dayOf(DOC, d)), keep: !dir, lap: true, snow: 14 })) return;
  Zef.temper(React.temper(d));
  if (dir) Zef.nudge(-dir * 1.7);
  if (act) Zef.play(act);
}
AFTER.push(() => petMount());
// палец на Мелли — она сминается под ним, отпустили — пружинит
const zefUnder = (e) => { const f = Zef.at, p = f && e.target.closest && e.target.closest('[data-zpet], .pet'); return !!p && p.contains(f); };
document.addEventListener('pointerdown', (e) => { Zef.look(e.clientX, e.clientY); if (zefUnder(e)) Zef.press(e.clientX, e.clientY); }, { passive: true });
for (const t of ['pointerup', 'pointercancel']) document.addEventListener(t, () => Zef.release(), { passive: true });

// ---------- оценка: касание или движение пальца по шкале ----------
let MET = null, metAt = 0, scrollAt = 0;
window.addEventListener('scroll', () => { scrollAt = performance.now(); }, { passive: true });
const metPaint = () => { if (MET && MET.tm) { clearTimeout(MET.tm); MET.tm = 0; } if (MET) meterPaint(MET.el, MET.v); };
const meterAt = (el, x) => { const r = el.getBoundingClientRect(); return Math.max(1, Math.min(10, Math.floor((x - r.left) / r.width * 10) + 1)); };
function applyScore(k, d, v, el) {
  const first = Core.ratedCount(DOC) === 0;
  setScore(d, k, v);
  if (!v) SAY = null; // оценку сняли — и фраза о ней больше не к месту
  patchDay(d);
  const pill = el && v ? el.children[v - 1] : null;
  if (pill && pill.animate && !REDUCED()) pill.animate([{ transform: 'scale(.86)' }, { transform: 'scale(1.16)', offset: 0.55 }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.3, .8, .3, 1)' });
  if (v) Cheer.score(k, d, v, false, pill || el, first);
}
document.addEventListener('pointerdown', (e) => {
  const on = hitEl(e, e.target), el = on.closest && on.closest('.meter');
  if (!el || el.closest('.pg-nb') || e.button || SLIDING) return;
  if (performance.now() - scrollAt < 120) return; // касание остановило прокрутку — это не оценка
  const d = shownDay();
  if (!canEdit(d)) return;
  const k = el.dataset.k, x = Core.dayOf(DOC, d);
  MET = { el, k, d, was: x[k], rest: k === 'sport' && !!x.rest, v: meterAt(el, e.clientX), id: e.pointerId, moved: false, tm: 0 };
  // пальцем: красим чуть погодя — вдруг это начало прокрутки, и шкала бы мигнула
  if (e.pointerType === 'touch') MET.tm = setTimeout(metPaint, 70); else metPaint();
  try { el.setPointerCapture(e.pointerId); } catch (err) { /* не страшно */ }
});
document.addEventListener('pointermove', (e) => {
  if (!MET || e.pointerId !== MET.id) return;
  const v = meterAt(MET.el, e.clientX);
  if (v !== MET.v) { MET.v = v; MET.moved = true; metPaint(); }
});
document.addEventListener('pointerup', (e) => {
  const m = MET;
  if (!m || e.pointerId !== m.id) return;
  clearTimeout(m.tm);
  MET = null;
  let v = m.v;
  // повторное касание той же оценки снимает её (но не сразу после того, как поставили: защита от двойного касания)
  if (!m.moved && v === m.was && !m.rest) { if (Date.now() - metAt < 700) { meterPaint(m.el, m.was); return; } v = 0; }
  metAt = Date.now();
  applyScore(m.k, m.d, v, m.el);
});
document.addEventListener('pointercancel', (e) => {
  if (!MET || e.pointerId !== MET.id) return;
  clearTimeout(MET.tm);
  meterPaint(MET.el, MET.was); // палец ушёл в прокрутку — оценка не меняется
  MET = null;
});
document.addEventListener('keydown', (e) => {
  const el = e.target.closest && e.target.closest('.meter');
  if (!el || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'Backspace', 'Delete'].includes(e.key)) return;
  if (SHEETS.length || $('.mile')) return; // открыто окно — шкалу под ним не трогаем
  const d = shownDay();
  if (!canEdit(d)) return;
  e.preventDefault();
  const k = el.dataset.k, cur = Core.dayOf(DOC, d)[k];
  const v = e.key === 'Home' ? 1 : e.key === 'End' ? 10 : e.key === 'Backspace' || e.key === 'Delete' ? 0 : Math.max(0, Math.min(10, cur + (e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : -1)));
  if (v !== cur) applyScore(k, d, v, el);
});
ACT.rest = (el) => {
  const d = shownDay();
  if (!canEdit(d)) return;
  const on = !Core.dayOf(DOC, d).rest, first = Core.ratedCount(DOC) === 0;
  setRest(d, on);
  if (!on) SAY = null;
  patchDay(d);
  if (el.animate && !REDUCED()) el.animate([{ transform: 'scale(.94)' }, { transform: 'scale(1.05)', offset: 0.6 }, { transform: 'none' }], { duration: 260, easing: 'ease-out' });
  if (on) Cheer.score('sport', d, 0, true, el, first);
};

// ---------- факторы дня ----------
function chipHtml(f, lv) {
  return '<button type="button" class="chip' + (lv ? ' on' : '') + '" data-a="fx" data-id="' + f.id + '" aria-pressed="' + !!lv + '">'
    + (f.emo ? '<span class="emo">' + esc(f.emo) + '</span>' : '') + '<span class="nm">' + esc(f.name) + '</span>' + (f.k === 'lv' ? barsSvg(lv || 0) : '') + '</button>';
}
function factorsHtml(x) {
  const lay = Core.layout(DOC);
  let h = '<section class="fx"><div class="sec-h"><h2>Что влияло на день</h2>' + (lay.length ? '<button type="button" class="more" data-a="fx-manage">Изменить</button>' : '') + '</div>';
  if (!lay.length) {
    return h + '<div class="card fx-empty"><p>Сон, самочувствие, стресс — отмечай то, что считаешь важным. Потом в календаре будет видно, как это связано с оценками.</p>'
      + '<div class="chips">' + PRESETS.map((p, i) => '<button type="button" class="chip sug" data-a="fx-preset" data-i="' + i + '"><span class="emo">' + p[1] + '</span><span class="nm">' + p[0] + '</span></button>').join('') + '</div>'
      + '<div class="fx-empty-b"><button type="button" class="btn sm pri" data-a="fx-preset-all">Добавить все</button><button type="button" class="btn sm" data-a="fx-new">Свой фактор</button></div></div></section>';
  }
  for (const { group, items } of lay) {
    h += '<div class="card fx-g">' + (group ? '<h3>' + esc(group.name) + '</h3>' : lay.length > 1 ? '<h3>Другое</h3>' : '')
      + '<div class="chips">' + items.map((f) => chipHtml(f, x.f[f.id] || 0)).join('') + '</div></div>';
  }
  return h + '<button type="button" class="chip add" data-a="fx-new">' + icon('plus') + '<span>Фактор</span></button></section>';
}
ACT.fx = (el) => {
  const d = shownDay(), f = DOC.factors[el.dataset.id];
  if (!f || !canEdit(d)) return;
  const cur = Core.dayOf(DOC, d).f[f.id] || 0, lv = f.k === 'lv' ? (cur + 1) % 4 : cur ? 0 : 1;
  setFactor(d, f.id, lv);
  Zef.temper(React.temper(d));
  if (lv && !cur) React.factor(d, f);
  el.classList.toggle('on', !!lv);
  el.setAttribute('aria-pressed', !!lv);
  const bars = $('.bars', el);
  if (bars) bars.outerHTML = barsSvg(lv);
  if (el.animate && !REDUCED()) el.animate([{ transform: 'scale(.94)' }, { transform: 'scale(1.05)', offset: 0.6 }, { transform: 'none' }], { duration: 240, easing: 'ease-out' });
};
function addPreset(i) {
  const p = PRESETS[i];
  if (p && !factorByName(p[0])) addFactor({ name: p[0], emo: p[1], group: p[2], k: 'yn', ready: true });
}
ACT['fx-preset'] = (el) => { addPreset(+el.dataset.i); refresh(); };
ACT['fx-preset-all'] = () => { PRESETS.forEach((p, i) => addPreset(i)); refresh(); };

// ---------- заметка ----------
function noteHtml(x) {
  return '<section class="note"><div class="sec-h"><h2>Заметка</h2></div>'
    + '<textarea id="note" rows="2" maxlength="2000" placeholder="Пара слов о дне — если хочется" aria-label="Заметка о дне">\n' + esc(x.note) + '</textarea></section>';
}
let noteTm = 0, noteDay = '';
let noteAt = 0; // когда последний раз писали
// заметку пишут прямо сейчас (не просто курсор остался в поле, а телефон давно погас)
const noteBusy = () => !!document.activeElement && document.activeElement.id === 'note' && Math.abs(now().getTime() - noteAt) < 120000;
function noteFlush() {
  clearTimeout(noteTm); noteTm = 0;
  const t = $('#tswipe #note');
  if (t && noteDay) setNote(noteDay, t.value);
  noteDay = '';
}
const noteFit = (t) => { t.style.height = 'auto'; t.style.height = Math.min(Math.max(t.scrollHeight + 2, 76), 320) + 'px'; };
document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.id !== 'note' || t.closest('.pg-nb')) return;
  noteDay = shownDay(); noteAt = now().getTime();
  React.noteType(noteDay, t.value);
  noteFit(t);
  clearTimeout(noteTm);
  noteTm = setTimeout(noteFlush, 700);
});
document.addEventListener('focusin', (e) => {
  if (e.target.id !== 'note') return;
  noteAt = now().getTime();
  React.noteOpen(shownDay(), e.target.value);
  if (canEdit(shownDay())) petMood('watch'); // смотрит, что она пишет
});
document.addEventListener('focusout', (e) => {
  if (e.target.id !== 'note') return;
  const d = shownDay();
  noteFlush();
  petMood(moodOf(d, Core.dayOf(DOC, d)));
  Zef.temper(React.temper(d));
  React.noteDone(d, e.target.value);
});
window.addEventListener('pagehide', noteFlush);
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') noteFlush(); });
AFTER.push(() => { const t = TAB === 'today' && $('#tswipe #note'); if (t && t.value) noteFit(t); });

// ---------- после полуночи ----------
// До 4 утра день, скорее всего, ещё «вчерашний»: один раз за ночь спрашиваем, за какой день отметки.
function nightAsk() {
  const today = todayStr(), y = Core.nightDate(now());
  if (!y || !started() || SHEETS.length || VIEW.tday || store.get('night', '') === today || document.querySelector('.mile')) return;
  const x = Core.dayOf(DOC, y);
  if (x.food && (x.sport || x.rest)) return; // вчера уже отмечено
  let picked = false;
  ACT['night-yes'] = () => { picked = true; closeSheet(); TAB = 'today'; store.set('tab', TAB); setDay(y); window.scrollTo(0, 0); render(); };
  ACT['night-no'] = () => closeSheet();
  openSheet({
    title: 'Это за ' + Core.dayWd(y) + '?',
    body: () => '<p class="lead">Уже за полночь. Если день ещё не закончился — открою вчерашний.</p>',
    foot: () => '<button type="button" class="btn wide pri" data-a="night-yes">Да, за ' + Core.dayMonth(y) + '</button>'
      + '<button type="button" class="btn wide ghost" data-a="night-no">Нет, за ' + Core.dayWd(today) + '</button>',
    onClose: () => { store.set('night', today); if (!picked) render(); },
  });
}
