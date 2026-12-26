// Журнал на устройстве: загрузка, сохранение, запасные копии, правки дня и факторов, отмена, копия в файл.
// Всё хранится только на этом устройстве (localStorage, ключи «bal:…»); сервера нет.
let DOC = Core.clean(store.get('doc', null));
const started = () => !!store.get('started', 0);

// Запасные копии: перед первой правкой за день прежний журнал откладывается; хранятся пять последних дней.
function backupDaily() {
  const today = todayStr(), list = store.get('baks', []);
  if (list.includes(today) || !Object.keys(DOC.days).length) return;
  if (!store.set('bak:' + today, DOC)) return;
  list.push(today);
  while (list.length > 5) store.del('bak:' + list.shift());
  store.set('baks', list);
}
let saveWarned = 0, saved = true; // saved — всё, что в DOC, лежит на устройстве
// Место кончилось: убираем запасные копии, начиная с самой старой, пока записи не сохранятся. Последняя остаётся всегда.
function saveDoc() {
  if (store.set('doc', DOC)) return true;
  const list = store.get('baks', []);
  while (store.full && list.length > 1) {
    store.del('bak:' + list.shift());
    store.set('baks', list);
    if (store.set('doc', DOC)) return true;
  }
  return false;
}
function commit() {
  saved = saveDoc();
  if (!saved && Date.now() - saveWarned > 60000) {
    saveWarned = Date.now();
    toast('Не получилось сохранить: на устройстве не хватает места', { ms: 5000 });
  }
}

// Приложение открыто ещё в одной вкладке или окне и записи поменяли там: берём свежие, иначе следующая правка здесь их затрёт.
function syncDoc() {
  const raw = saved ? store.get('doc', null) : null;
  if (!raw) return;
  const doc = Core.clean(raw);
  if (JSON.stringify(doc) === JSON.stringify(DOC)) return;
  DOC = doc;
  UNDO = null; toastUndoOff();
  if (started() && !noteBusy()) refresh(); // заметку, которую пишут, не обрываем: она сохранится уже в свежие записи
}
window.addEventListener('storage', (e) => { if (e.key === 'bal:doc') syncDoc(); });

// ---------- отмена ----------
// Последнее действие, которое можно отменить: undo(doc) возвращает только то, что убрали, — оценки, поставленные после, остаются.
// whole — отмена возвращает журнал целиком (восстановление из копии): после любой новой правки она уже не годится.
let UNDO = null; // {undo, whole}
function mutate(fn, undoText, undo) {
  backupDaily();
  if (UNDO && UNDO.whole) { UNDO = null; toastUndoOff(); }
  fn(DOC);
  commit();
  if (undoText) { UNDO = { undo }; toast(undoText, { undo: true }); }
}
function undoLast() {
  if (!UNDO) return;
  const u = UNDO;
  UNDO = null;
  DOC = Core.clean(u.undo(DOC) || DOC);
  commit();
  refresh();
  toast('Отменено');
}

// ---------- день ----------
const touch = (x) => { x.u = Core.stamp(x.u, Date.now()); }; // записали правку: отметка позже прежней
function dayEdit(d, fn) {
  mutate((doc) => {
    const x = doc.days[d] || (doc.days[d] = Core.emptyDay());
    fn(x);
    touch(x);
  });
}
const canEdit = (d) => d <= todayStr(); // на будущие дни оценки не ставятся
function setScore(d, k, v) {
  dayEdit(d, (x) => { x[k] = Core.score(v); if (k === 'sport' && x[k]) x.rest = 0; });
}
function setRest(d, on) {
  dayEdit(d, (x) => { x.rest = on ? 1 : 0; if (on) x.sport = 0; });
}
function setFactor(d, id, lv) {
  dayEdit(d, (x) => { if (lv) x.f[id] = lv; else delete x.f[id]; });
}
function setNote(d, text) {
  text = String(text || '').slice(0, 2000);
  if ((Core.dayOf(DOC, d).note || '') === text) return;
  dayEdit(d, (x) => { x.note = text; });
}

// ---------- факторы и группы ----------
const PRESETS = [
  ['Плохо спала', '🥱', 'Сон'], ['Хороший сон', '😴', 'Сон'],
  ['Болею', '🤒', 'Самочувствие'], ['Устала', '😩', 'Самочувствие'], ['Месячные', '🩸', 'Самочувствие'],
  ['Стресс', '😣', 'Жизнь'], ['Много работы', '💼', 'Жизнь'],
];
const EMOJIS = ['😴', '🥱', '🤒', '🤕', '😩', '😣', '😌', '🙂', '🥰', '😢', '😡', '🩸', '💊', '💧', '☕', '🍷', '🍰', '🍕', '💼', '📚', '✈️', '🎉', '👨‍👩‍👧', '🌧️', '☀️', '🔥', '🧘‍♀️', '🚶‍♀️', '🛁', '❤️'];
const norm = (s) => String(s || '').trim().toLowerCase().replace(/ё/g, 'е');
const factorByName = (name) => Core.factors(DOC).find((f) => norm(f.name) === norm(name));
const groupByName = (name) => Core.groups(DOC).find((g) => norm(g.name) === norm(name));
// найти группу по названию или завести новую; '' — без группы
function ensureGroup(doc, name) {
  name = String(name || '').trim().slice(0, 30);
  if (!name) return '';
  const g = Object.values(doc.groups).find((x) => !x.d && norm(x.name) === norm(name));
  if (g) return g.id;
  const id = newId();
  doc.groups[id] = { id, name, o: Core.nextOrder(doc.groups), u: Date.now() };
  return id;
}
// Фактор с таким названием раньше убирали — возвращается он сам, вместе с отметками в прошлых днях.
// o.ready — готовый фактор: значок, группа и «сила», если их меняли, остаются прежними.
function addFactor(o) {
  const old = Object.values(DOC.factors).filter((f) => f.d && !f.to && norm(f.name) === norm(o.name)).sort((a, b) => b.u - a.u)[0];
  if (old) {
    const g = DOC.groups[old.g];
    saveFactor(old.id, o.ready ? { name: old.name, emo: old.emo, k: old.k, group: !old.g ? '' : g && !g.d ? g.name : o.group } : o);
    return old.id;
  }
  const id = newId();
  mutate((doc) => {
    doc.factors[id] = { id, name: o.name.trim().slice(0, 40), emo: Core.firstGlyph(o.emo), g: ensureGroup(doc, o.group), k: o.k === 'lv' ? 'lv' : 'yn', o: Core.nextOrder(doc.factors), u: Date.now() };
  });
  return id;
}
function saveFactor(id, o) {
  mutate((doc) => {
    const f = doc.factors[id];
    if (!f) return;
    if (f.d) { delete f.d; delete f.to; f.o = Core.nextOrder(doc.factors); }
    f.name = o.name.trim().slice(0, 40); f.emo = Core.firstGlyph(o.emo); f.g = ensureGroup(doc, o.group); f.k = o.k === 'lv' ? 'lv' : 'yn'; touch(f);
  });
}
function removeFactor(id) {
  const f = DOC.factors[id];
  if (!f) return;
  mutate((doc) => { doc.factors[id].d = 1; touch(doc.factors[id]); }, '«' + f.name + '» убран из списка',
    (doc) => { const x = doc.factors[id]; if (x) { delete x.d; touch(x); } });
}
function renameGroup(id, name) {
  mutate((doc) => { const g = doc.groups[id]; if (g) { g.name = name.trim().slice(0, 30); touch(g); } });
}
function removeGroup(id) {
  const g = DOC.groups[id];
  if (!g) return;
  const own = Object.values(DOC.factors).filter((f) => f.g === id).map((f) => f.id);
  mutate((doc) => {
    doc.groups[id].d = 1; touch(doc.groups[id]);
    for (const f of Object.values(doc.factors)) if (f.g === id) { f.g = ''; touch(f); }
  }, 'Группа «' + g.name + '» убрана', (doc) => {
    if (!doc.groups[id]) return;
    delete doc.groups[id].d; touch(doc.groups[id]);
    for (const x of own) { const f = doc.factors[x]; if (f && !f.g) { f.g = id; touch(f); } }
  });
}
function setCheer(on) {
  mutate((doc) => { doc.set = Object.assign({}, doc.set, { cheer: on ? 1 : 0, u: Core.stamp(doc.set.u, Date.now()) }); });
}
// вид дня: flower, rings или heart (21-mark)
function setLook(look) {
  mutate((doc) => { doc.set = Object.assign({}, doc.set, { look, u: Core.stamp(doc.set.u, Date.now()) }); });
}

// ---------- фразы без повторов ----------
// other — оценка не за сегодня: фразы со словами «сегодня» и «завтра» пропускаем (остаются в мешке на другой раз).
const DAY_WORD = /сегодня|завтра/i;
function phrase(kind, other) {
  const list = PHRASES[kind];
  if (!list || !list.length) return '';
  const bags = store.get('bags', {});
  const bag = bags[kind] && typeof bags[kind] === 'object' ? bags[kind] : {};
  let i = Core.draw(bag, list.length);
  if (other) {
    const back = [];
    for (let k = 0; k < list.length * 2 && DAY_WORD.test(list[i]); k++) { back.push(i); i = Core.draw(bag, list.length); }
    for (const x of back) if (x !== i && !bag.left.includes(x)) bag.left.unshift(x);
  }
  bags[kind] = bag;
  store.set('bags', bags);
  return list[i];
}

// ---------- копия в файл и обратно ----------
function exportFile() {
  const name = 'balance-' + todayStr() + '.json';
  const text = JSON.stringify({ app: 'balance', v: 1, saved: new Date().toISOString(), doc: DOC });
  const blob = new Blob([text], { type: 'application/json' });
  const file = typeof File === 'function' ? new File([blob], name, { type: 'application/json' }) : null;
  const download = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    toast('Копия сохранена в файл');
  };
  // на компьютере — сразу файл: в меню «Поделиться» на Mac нет «Сохранить на диск»
  const desktop = !navigator.maxTouchPoints && window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (!desktop && file && navigator.canShare && navigator.canShare({ files: [file] })) {
    // AbortError — сама закрыла окно «Поделиться»; другая ошибка — окно не открылось, сохраняем обычным файлом
    navigator.share({ files: [file], title: 'Balance — копия записей' }).catch((e) => { if (!e || e.name !== 'AbortError') download(); });
    return;
  }
  download();
}
function parseBackup(text) {
  try {
    const j = JSON.parse(text);
    if (!j || j.app !== 'balance' || !j.doc || typeof j.doc !== 'object') return null;
    return Core.clean(j.doc);
  } catch (e) { return null; }
}
// Объединяет: ничего из текущих записей не пропадает, по каждому дню остаётся то, что меняли позже.
function importDoc(doc) {
  store.set('before-import', { at: Date.now(), doc: DOC });
  const before = JSON.stringify(DOC);
  DOC = Core.merge(DOC, doc);
  commit();
  UNDO = { whole: true, undo: () => JSON.parse(before) };
}

// Попросить устройство не стирать записи при нехватке места (там, где это умеют).
function keepStorage() {
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) { /* не страшно */ }
}
