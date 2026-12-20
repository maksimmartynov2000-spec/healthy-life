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
let saveWarned = 0;
function commit() {
  if (!store.set('doc', DOC) && Date.now() - saveWarned > 60000) {
    saveWarned = Date.now();
    toast('Не получилось сохранить: на устройстве не хватает места', { ms: 5000 });
  }
}

// ---------- отмена ----------
let UNDO = null; // журнал до последней правки, которую можно отменить
function mutate(fn, undoText) {
  backupDaily();
  const before = undoText ? JSON.stringify(DOC) : null;
  fn(DOC);
  commit();
  if (undoText) { UNDO = before; toast(undoText, { undo: true }); }
}
function undoLast() {
  if (!UNDO) return;
  DOC = Core.clean(JSON.parse(UNDO));
  UNDO = null;
  commit();
  refresh();
  toast('Отменено');
}

// ---------- день ----------
function dayEdit(d, fn) {
  mutate((doc) => {
    const x = doc.days[d] || (doc.days[d] = Core.emptyDay());
    fn(x);
    x.u = Date.now();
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
function addFactor(o) {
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
    const was = f.k;
    f.name = o.name.trim().slice(0, 40); f.emo = Core.firstGlyph(o.emo); f.g = ensureGroup(doc, o.group); f.k = o.k === 'lv' ? 'lv' : 'yn'; f.u = Date.now();
    if (was === 'lv' && f.k === 'yn') for (const x of Object.values(doc.days)) if (x.f[id] > 1) { x.f[id] = 1; x.u = Date.now(); }
  });
}
function removeFactor(id) {
  const f = DOC.factors[id];
  if (!f) return;
  mutate((doc) => { doc.factors[id].d = 1; doc.factors[id].u = Date.now(); }, '«' + f.name + '» убран из списка');
}
function renameGroup(id, name) {
  mutate((doc) => { const g = doc.groups[id]; if (g) { g.name = name.trim().slice(0, 30); g.u = Date.now(); } });
}
function removeGroup(id) {
  const g = DOC.groups[id];
  if (!g) return;
  mutate((doc) => {
    doc.groups[id].d = 1; doc.groups[id].u = Date.now();
    for (const f of Object.values(doc.factors)) if (f.g === id) { f.g = ''; f.u = Date.now(); }
  }, 'Группа «' + g.name + '» убрана');
}
function setPetName(name) {
  mutate((doc) => { doc.pet = { name: name.trim().slice(0, 20) || Core.PET, u: Date.now() }; });
}
function setCheer(on) {
  mutate((doc) => { doc.set = { cheer: on ? 1 : 0, u: Date.now() }; });
}

// ---------- фразы без повторов ----------
function phrase(kind) {
  const list = PHRASES[kind];
  if (!list || !list.length) return '';
  const bags = store.get('bags', {});
  const bag = bags[kind] && typeof bags[kind] === 'object' ? bags[kind] : {};
  const i = Core.draw(bag, list.length);
  bags[kind] = bag;
  store.set('bags', bags);
  return list[i].replace('{name}', DOC.pet.name);
}

// ---------- копия в файл и обратно ----------
function exportFile() {
  const name = 'balance-' + todayStr() + '.json';
  const text = JSON.stringify({ app: 'balance', v: 1, saved: new Date().toISOString(), doc: DOC });
  const blob = new Blob([text], { type: 'application/json' });
  const file = typeof File === 'function' ? new File([blob], name, { type: 'application/json' }) : null;
  store.set('saved', Date.now());
  if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
    navigator.share({ files: [file], title: 'Balance — копия записей' }).catch(() => {});
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast('Копия сохранена в файл');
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
  UNDO = before;
}

// Попросить устройство не стирать записи при нехватке места (там, где это умеют).
function keepStorage() {
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) { /* не страшно */ }
}
