// Ядро: даты, журнал дней, оценки, факторы, серии, объединение копий. Здесь нет ни DOM, ни хранилища — только расчёты.
// Любая правка — с тестом в tests/core.js.
//
// Журнал (doc): { v, set: {cheer, u},
//   groups:  { id: {id, name, o, u, d} },                       группы факторов («Сон», «Самочувствие»…)
//   factors: { id: {id, name, emo, g, k, o, u, d} },            g — группа ('' — без группы), k: 'yn' было / не было, 'lv' — сила 1–3
//   days:    { 'ГГГГ-ММ-ДД': {food, sport, rest, f, note, u} } } food и sport — 0 (нет оценки) или 1…10, rest — день отдыха,
//                                                                 f — {id фактора: 1 (было) или сила 1…3}
// Даты — строки «ГГГГ-ММ-ДД» по времени устройства. u — когда меняли (мс), d — удалено (насовсем ничего не стирается).
const Core = (() => {
  'use strict';
  const pad = (n) => String(n).padStart(2, '0');
  const DAY = 864e5;

  // ---------- даты ----------
  const toDay = (s) => Math.round(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / DAY);
  const fromDay = (n) => { const d = new Date(n * DAY); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); };
  const addDays = (s, n) => fromDay(toDay(s) + n);
  const diff = (a, b) => toDay(a) - toDay(b);
  const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && fromDay(toDay(s)) === s;
  const weekday = (s) => (new Date(toDay(s) * DAY).getUTCDay() + 6) % 7; // 0 — понедельник
  function addMonths(s, n) {
    let y = +s.slice(0, 4), m = +s.slice(5, 7) - 1 + n;
    const d = +s.slice(8, 10);
    y += Math.floor(m / 12); m = ((m % 12) + 12) % 12;
    const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return y + '-' + pad(m + 1) + '-' + pad(Math.min(d, last));
  }
  const localDate = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const weekStart = (s) => addDays(s, -weekday(s));
  const monthLen = (ym) => diff(addMonths(ym + '-01', 1), ym + '-01');

  // ---------- слова ----------
  const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
  const MONTHS_SHORT = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'];
  const WD_SHORT = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];
  const WD_FULL = ['понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота', 'воскресенье'];
  const plural = (n, f) => { const a = Math.abs(n) % 100, b = a % 10; return a > 10 && a < 20 ? f[2] : b === 1 ? f[0] : b > 1 && b < 5 ? f[1] : f[2]; };
  const dayMonth = (s) => +s.slice(8, 10) + ' ' + MONTHS_GEN[+s.slice(5, 7) - 1];
  const dateText = (s, today) => dayMonth(s) + (today && s.slice(0, 4) !== today.slice(0, 4) ? ' ' + s.slice(0, 4) : '');
  const dayWd = (s) => dayMonth(s) + ' (' + WD_SHORT[weekday(s)] + ')'; // «19 декабря (сб)»

  // ---------- оценки ----------
  // Одна мягкая шкала на питание и спорт: коралловый → янтарный → салатовый → мятный.
  const SCALE = ['', '#F26D5F', '#F5855B', '#F79F59', '#F9B95B', '#F3D262', '#D8DB69', '#B5DA77', '#92D88A', '#77D5A5', '#66D2BE'];
  const REST = '#A493F2';   // день отдыха — спокойный сиреневый, не «плохая оценка»
  const score = (v) => (Number.isInteger(v) && v >= 1 && v <= 10 ? v : 0);
  const colorOf = (v) => SCALE[score(v)] || '';
  const emptyDay = () => ({ food: 0, sport: 0, rest: 0, f: {}, note: '', u: 0 });
  const dayOf = (doc, d) => doc.days[d] || emptyDay();
  const rated = (x) => !!x && (x.food > 0 || x.sport > 0 || !!x.rest);
  const hasData = (x) => rated(x) || (!!x && (Object.keys(x.f || {}).length > 0 || !!x.note));
  // цвета двух частей знака дня: l — питание, r — спорт; '' — пусто
  const halves = (x) => ({ l: x ? colorOf(x.food) : '', r: x ? (x.rest ? REST : colorOf(x.sport)) : '' });
  // какой набор фраз подходит оценке
  const cheerKind = (k, v, rest) => (k === 'sport' && rest ? 'rest' : v >= 8 ? k + 'Hi' : v >= 5 ? k + 'Mid' : k + 'Lo');

  // ---------- журнал ----------
  const ID_RE = /^[A-Za-z0-9]{4,20}$/;
  const str = (s, n) => (typeof s === 'string' ? s.replace(/[\u0000-\u0008\u000B-\u001F]/g, '').slice(0, n) : '');
  const num = (n) => (typeof n === 'number' && isFinite(n) ? n : 0);
  const LOOKS = ['flower', 'rings', 'heart']; // как выглядит день (21-mark); не выбрано — цветок
  // pet — имя персонажа из версий 1–12: сам персонаж убран, а запись, если она есть, бережём
  const blank = () => ({ v: 1, set: { cheer: 1, u: 0 }, groups: {}, factors: {}, days: {} });
  // первый знак целиком (эмодзи бывают из нескольких кодов)
  function firstGlyph(s) {
    s = str(s, 40).trim();
    if (!s) return '';
    try {
      if (typeof Intl !== 'undefined' && Intl.Segmenter) { for (const x of new Intl.Segmenter('ru', { granularity: 'grapheme' }).segment(s)) return x.segment.slice(0, 16); }
    } catch (e) { /* возьмём по-простому */ }
    return Array.from(s)[0] || '';
  }
  // Отметка времени для новой правки: всегда позже прежней отметки этой записи, даже если часы устройства раньше спешили,
  // — иначе при восстановлении старая копия победила бы исправленное.
  const stamp = (was, nowMs) => Math.max(nowMs, num(was) + 1);
  // Единый вид журнала: всё лишнее и испорченное отбрасывается, ничего не падает.
  function clean(doc) {
    const out = blank();
    if (!doc || typeof doc !== 'object') return out;
    const pet = doc.pet && typeof doc.pet === 'object' ? str(doc.pet.name, 20).trim() : '';
    if (pet) out.pet = { name: pet, u: num(doc.pet.u) };
    const set = doc.set && typeof doc.set === 'object' ? doc.set : {};
    out.set = { cheer: set.cheer === 0 || set.cheer === false ? 0 : 1, u: num(set.u) };
    if (LOOKS.includes(set.look)) out.set.look = set.look;
    for (const [id, g] of Object.entries(doc.groups && typeof doc.groups === 'object' ? doc.groups : {})) {
      if (!ID_RE.test(id) || !g || typeof g !== 'object') continue;
      const name = str(g.name, 30).trim();
      if (!name) continue;
      const x = { id, name, o: num(g.o), u: num(g.u) };
      if (g.d) x.d = 1;
      if (g.d && ID_RE.test(g.to) && g.to !== id) x.to = g.to;
      out.groups[id] = x;
    }
    for (const [id, f] of Object.entries(doc.factors && typeof doc.factors === 'object' ? doc.factors : {})) {
      if (!ID_RE.test(id) || !f || typeof f !== 'object') continue;
      const name = str(f.name, 40).trim();
      if (!name) continue;
      const x = { id, name, emo: firstGlyph(f.emo), g: typeof f.g === 'string' && out.groups[f.g] ? f.g : '', k: f.k === 'lv' ? 'lv' : 'yn', o: num(f.o), u: num(f.u) };
      if (f.d) x.d = 1;
      if (f.d && ID_RE.test(f.to) && f.to !== id) x.to = f.to;
      out.factors[id] = x;
    }
    for (const [d, x] of Object.entries(doc.days && typeof doc.days === 'object' ? doc.days : {})) {
      if (!isDate(d) || !x || typeof x !== 'object') continue;
      const y = { food: score(x.food), sport: score(x.sport), rest: x.rest ? 1 : 0, f: {}, note: str(x.note, 2000), u: num(x.u) };
      if (y.rest) y.sport = 0; // день отдыха — без оценки спорта
      for (const [id, lv] of Object.entries(x.f && typeof x.f === 'object' ? x.f : {})) {
        if (!out.factors[id]) continue;
        // у фактора «было / не было» силу 1–3 не стираем: вернут «силу» — она на месте
        const n = Number.isInteger(lv) && lv >= 1 && lv <= 3 ? lv : lv ? 1 : 0;
        if (n) y.f[id] = n;
      }
      out.days[d] = y;
    }
    return out;
  }
  // Объединить две копии: по каждой записи побеждает та, что правили позже; ничего не затирается молча.
  function merge(a, b) {
    a = clean(a); b = clean(b);
    const out = blank();
    const pet = !a.pet || (b.pet && b.pet.u > a.pet.u) ? b.pet : a.pet;
    if (pet) out.pet = pet;
    const [set, old] = b.set.u > a.set.u ? [b.set, a.set] : [a.set, b.set];
    out.set = set.look || !old.look ? set : Object.assign({}, set, { look: old.look }); // на втором устройстве вид дня не выбирали — выбор с первого остаётся
    for (const key of ['groups', 'factors', 'days']) {
      for (const id of new Set([...Object.keys(a[key]), ...Object.keys(b[key])])) {
        const x = a[key][id], y = b[key][id];
        out[key][id] = !x ? y : !y ? x : y.u > x.u ? y : x;
      }
    }
    return joinSame(clean(out));
  }
  // На двух устройствах завели фактор (или группу) с одним и тем же названием — после объединения он один:
  // остаётся запись с меньшим номером, название и вид — из более поздней правки; вторая убрана и помнит, куда влита (to),
  // её отметки в днях переходят к первой. От порядка объединения итог не зависит.
  const same = (s) => String(s || '').trim().toLowerCase().replace(/ё/g, 'е');
  function joinSame(doc) {
    for (const key of ['groups', 'factors']) {
      const by = new Map(), all = doc[key];
      for (const x of Object.values(all)) if (!x.d) { const n = same(x.name); if (!by.has(n)) by.set(n, []); by.get(n).push(x); }
      for (const list of by.values()) {
        if (list.length < 2) continue;
        list.sort((a, b) => (a.id < b.id ? -1 : 1));
        const id = list[0].id, last = list.reduce((m, x) => (x.u > m.u ? x : m)), o = Math.min(...list.map((x) => x.o));
        for (const x of list.slice(1)) all[x.id] = Object.assign({}, x, { d: 1, to: id, u: x.u + 1 });
        all[id] = Object.assign({}, last, { id, o });
      }
      const go = (id) => { for (let i = 0; i < 8 && all[id] && all[id].to && all[all[id].to]; i++) id = all[id].to; return id; };
      if (key === 'groups') { for (const f of Object.values(doc.factors)) if (f.g) f.g = go(f.g); continue; }
      for (const x of Object.values(doc.days)) {
        for (const id of Object.keys(x.f)) { const t = go(id); if (t !== id) { x.f[t] = Math.max(x.f[t] || 0, x.f[id]); delete x.f[id]; } }
      }
    }
    return doc;
  }
  // Что изменится, если влить копию inc в журнал cur (для показа перед восстановлением).
  function mergeStats(cur, inc) {
    cur = clean(cur); inc = clean(inc);
    const res = merge(cur, inc);
    const st = { days: 0, newDays: 0, changed: 0, factors: 0, newFactors: 0, from: '', to: '' };
    for (const [d, x] of Object.entries(inc.days)) {
      if (!hasData(x)) continue;
      st.days++;
      if (!st.from || d < st.from) st.from = d;
      if (!st.to || d > st.to) st.to = d;
      const was = cur.days[d];
      if (!hasData(was)) { if (hasData(res.days[d])) st.newDays++; } else if (JSON.stringify(res.days[d]) !== JSON.stringify(was)) st.changed++;
    }
    for (const f of Object.values(inc.factors)) {
      if (f.d) continue;
      st.factors++;
      if (!cur.factors[f.id] && !Object.values(cur.factors).some((x) => !x.d && same(x.name) === same(f.name))) st.newFactors++;
    }
    return st;
  }

  // ---------- факторы ----------
  const byOrder = (a, b) => a.o - b.o || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0) || (a.id < b.id ? -1 : 1);
  const groups = (doc) => Object.values(doc.groups).filter((g) => !g.d).sort(byOrder);
  const factors = (doc) => Object.values(doc.factors).filter((f) => !f.d).sort(byOrder);
  // [{group (или null — «без группы»), items: [фактор…]}] — в том порядке, как показывать; пустые группы — только если all
  function layout(doc, all) {
    const fs = factors(doc), out = [];
    for (const g of groups(doc)) {
      const items = fs.filter((f) => f.g === g.id);
      if (items.length || all) out.push({ group: g, items });
    }
    const rest = fs.filter((f) => !f.g || !doc.groups[f.g] || doc.groups[f.g].d);
    if (rest.length) out.push({ group: null, items: rest });
    return out;
  }
  const nextOrder = (map) => Object.values(map).reduce((m, x) => Math.max(m, x.o), 0) + 1;
  // дни, где фактор отмечен: {дата: сила}
  function factorDays(doc, id) {
    const out = {};
    for (const [d, x] of Object.entries(doc.days)) if (x.f && x.f[id]) out[d] = x.f[id];
    return out;
  }

  // ---------- серии ----------
  const LIMIT = 4000;
  // сколько дней подряд (заканчивая днём d) есть оценка
  function streakLog(doc, d) {
    let n = 0;
    while (n < LIMIT && rated(doc.days[d])) { n++; d = addDays(d, -1); }
    return n;
  }
  // сколько дней подряд питание не ниже min
  function streakFood(doc, d, min) {
    let n = 0;
    while (n < LIMIT && doc.days[d] && doc.days[d].food >= (min || 7)) { n++; d = addDays(d, -1); }
    return n;
  }
  // сколько тренировок подряд не ниже min; дни отдыха серию не рвут и в счёт не идут
  function streakSport(doc, d, min) {
    let n = 0, i = 0;
    if (!doc.days[d] || doc.days[d].sport < (min || 7)) return 0;
    for (; i < LIMIT; i++, d = addDays(d, -1)) {
      const x = doc.days[d];
      if (x && x.sport >= (min || 7)) n++;
      else if (!(x && x.rest)) break;
    }
    return n;
  }
  const MILESTONES = { log: [3, 7, 14, 21, 30, 50, 75, 100, 150, 200, 300, 365], food: [3, 5, 7, 10, 14, 21, 30, 50, 100], sport: [3, 5, 7, 10, 14, 21, 30, 50, 100] };
  // Круглая серия, которая закончилась днём d: {kind, n} или null. kinds — какие серии проверять, по порядку важности.
  function milestone(doc, d, kinds) {
    for (const kind of kinds || ['sport', 'food', 'log']) {
      const n = kind === 'log' ? streakLog(doc, d) : kind === 'food' ? streakFood(doc, d) : streakSport(doc, d);
      if (MILESTONES[kind].includes(n)) return { kind, n };
    }
    return null;
  }
  // дни самой серии, от раннего к позднему, не больше max последних; у тренировок дни отдыха пропускаются
  function streakDays(doc, m, d, max) {
    const out = [];
    for (let i = 0; i < LIMIT && out.length < Math.min(m.n, max || m.n); i++, d = addDays(d, -1)) if (m.kind !== 'sport' || !(doc.days[d] && doc.days[d].rest)) out.unshift(d);
    return out;
  }
  // всего дней с оценкой
  const ratedCount = (doc) => Object.values(doc.days).filter(rated).length;

  // ---------- после полуночи ----------
  // До 4 утра день, скорее всего, ещё «вчерашний»: вернуть вчерашнюю дату, иначе ''.
  const NIGHT_H = 4;
  const nightDate = (date) => (date.getHours() < NIGHT_H ? addDays(localDate(date), -1) : '');

  // ---------- мешок фраз ----------
  // Фразы не повторяются, пока не показаны все; после перемешивания первая — не та, что была последней.
  // bag — {left: [номера], last}; возвращает номер фразы и меняет bag.
  function draw(bag, n, random) {
    random = random || Math.random;
    if (!bag || !Array.isArray(bag.left)) { bag = bag || {}; bag.left = []; }
    bag.left = bag.left.filter((i) => Number.isInteger(i) && i >= 0 && i < n);
    if (!bag.left.length) {
      const all = [];
      for (let i = 0; i < n; i++) all.push(i);
      for (let i = n - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); const t = all[i]; all[i] = all[j]; all[j] = t; }
      if (n > 1 && all[all.length - 1] === bag.last) { const t = all[0]; all[0] = all[all.length - 1]; all[all.length - 1] = t; }
      bag.left = all;
    }
    const i = bag.left.pop();
    bag.last = i;
    return i;
  }

  // ---------- копия в облаке ----------
  const WEEK_MS = 7 * 86400000;
  // короткий отпечаток текста (FNV-1a): менялись ли записи с прошлой копии
  function hash(s) {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return (h >>> 0).toString(36);
  }
  // Пора ли сохранять копию: st = {at, hash} — прошлая удачная копия, h — отпечаток записей сейчас.
  // Первая копия — сразу; дальше — раз в неделю и только если записи менялись. Пустой журнал не сохраняется.
  function cloudDue(st, nowMs, h, hasDays) {
    if (!hasDays) return false;
    if (!st || !st.at) return true;
    if (st.hash === h) return false;
    return Math.abs(nowMs - st.at) >= WEEK_MS; // часы устройства перевели назад — тоже пора
  }
  // какое это устройство (для названия копии); touch — сколько пальцев понимает экран: iPad называет себя Mac
  function devKind(ua, touch) {
    ua = String(ua || '');
    if (/iPhone|iPod/.test(ua)) return 'iPhone';
    if (/iPad/.test(ua) || (/Macintosh/.test(ua) && touch > 1)) return 'iPad';
    if (/Android/.test(ua)) return 'Android';
    if (/Macintosh/.test(ua)) return 'Mac';
    return 'Компьютер';
  }
  const DEV_FILE = { iPhone: 'iphone', iPad: 'ipad', Android: 'android', Mac: 'mac' };
  // имя файла копии: вид устройства и его номер — у каждого устройства своя копия, они не затирают друг друга
  const copyName = (kind, dev) => (DEV_FILE[kind] || 'pc') + '-' + String(dev || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 12) + '.json';
  // несколько копий — в один журнал (по каждому дню остаётся то, что меняли позже)
  const mergeAll = (docs) => docs.reduce((a, d) => merge(a, d), blank());

  return {
    toDay, fromDay, addDays, diff, isDate, weekday, addMonths, localDate, weekStart, monthLen,
    MONTHS, MONTHS_GEN, MONTHS_SHORT, WD_SHORT, WD_FULL, plural, dayMonth, dateText, dayWd,
    SCALE, REST, score, colorOf, emptyDay, dayOf, rated, hasData, halves, cheerKind,
    blank, stamp, clean, merge, mergeStats, firstGlyph,
    groups, factors, layout, nextOrder, factorDays,
    streakLog, streakFood, streakSport, streakDays, MILESTONES, milestone, ratedCount,
    NIGHT_H, nightDate, draw,
    WEEK_MS, hash, cloudDue, devKind, copyName, mergeAll,
  };
})();
