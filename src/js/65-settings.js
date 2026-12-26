// «Настройки», первый экран и окна: факторы и группы, «Как это устроено», копия записей.
const VERSION = (document.querySelector('meta[name="app-version"]') || {}).content || '';

// ---------- первый экран ----------
const INTRO = { food: 9, sport: 0, rest: 1 }; // мятные лепестки и сиреневая серединка — как на значке
SCREENS.intro = () => '<div class="intro"><button type="button" class="intro-orb" data-a="intro-orb" aria-label="Balance">' + Orb.html(INTRO, 'big') + '</button>'
  + '<h1>Привет! Это Balance</h1>'
  + '<p class="lead">Отмечай питание и спорт — по-честному и без упрёков. Каждый день — две оценки и то, что на него повлияло.</p>'
  + '<button type="button" class="btn pri wide" data-a="start">Начать</button></div>';
// приветствие стало видно (после заставки) — знак дня раскрывается
function introHello() { Orb.refill($('.intro .orb'), 260); }
ACT['intro-orb'] = (el) => Orb.react($('.orb', el), 'joy');
ACT.start = () => {
  store.set('started', 1);
  keepStorage();
  TAB = 'today'; store.set('tab', TAB);
  window.scrollTo(0, 0);
  render();
  const app = $('#app');
  if (app.animate && !REDUCED()) app.animate([{ opacity: 0, transform: 'translate3d(0,10px,0)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2, .8, .25, 1)' });
};

// ---------- настройки ----------
const MARK_ICON = { flower: 'flower', rings: 'rings', heart: 'heart2' };
SCREENS.set = () => {
  const n = Core.factors(DOC).length, list = Object.keys(DOC.days).filter((d) => Core.rated(DOC.days[d])).sort(), days = list.length, last = list[days - 1];
  const row = (a, ic, title, val) => '<button type="button" class="frow" data-a="' + a + '">' + icon(ic, 'fi') + '<span class="lab">' + title + '</span><span class="val">' + (val || '') + '</span>' + icon('chevR', 'go') + '</button>';
  return '<header class="top"><div class="top-t"><h1>Настройки</h1></div></header>'
    + '<div class="set-wrap"><div class="card sum-card">' + Orb.html(last ? DOC.days[last] : null, 'mini')
    + '<span class="sum-t"><b>' + (days ? days + ' ' + Core.plural(days, ['день', 'дня', 'дней']) : 'Пока нет отметок') + '</b><small>' + (days ? 'отмечено с ' + Core.dateText(list[0], todayStr()) : Mark.info.first) + '</small></span></div>'
    + '<div class="card list">' + row('look', MARK_ICON[Mark.look], 'Вид дня', Mark.info.name) + row('fx-manage', 'tag', 'Факторы', n ? String(n) : 'нет')
    + '<label class="frow">' + icon('heart', 'fi') + '<span class="lab">Поздравления и поддержка</span>' + fSwitch(!!DOC.set.cheer, 'data-set="cheer" aria-label="Поздравления и поддержка"') + '</label>'
    + row('how', 'info', 'Как это устроено') + '</div>'
    + '<div class="card list">' + row('save', 'save', 'Сохранить копию записей') + row('load', 'open', 'Восстановить из копии')
    + row('cloud', 'cloud', 'Копия в облаке', cloudVal()) + '</div>'
    + '<p class="hint">' + (Cloud.on && !Cloud.err ? 'Записи хранятся на этом устройстве, а раз в неделю копия сама сохраняется в облако.'
      : 'Записи хранятся только на этом устройстве. Изредка сохраняй копию — на случай, если телефон потеряется или сломается.') + '</p>'
    + '<p class="ver">Balance · версия ' + esc(VERSION) + '</p></div>'
    + '<input type="file" id="file" accept=".json,application/json" hidden>';
};
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset && t.dataset.set === 'cheer') { setCheer(t.checked); return; }
  if (t.id === 'file' && t.files && t.files[0]) {
    const file = t.files[0];
    t.value = '';
    if (file.size > 8e6) { toast('Этот файл не похож на копию записей'); return; }
    file.text().then((text) => {
      const doc = parseBackup(text);
      if (doc) importPreview(doc); else toast('Этот файл не похож на копию записей Balance', { ms: 4200 });
    }).catch(() => toast('Не получилось прочитать файл'));
  }
});
ACT.save = () => exportFile();
ACT.load = () => { const f = $('#file'); if (f) f.click(); };
// doc — журнал из копии (из файла или из облака); сначала показываем, что изменится
function importPreview(doc, title) {
  const st = Core.mergeStats(DOC, doc), today = todayStr();
  const dn = (n) => n + ' ' + Core.plural(n, ['день', 'дня', 'дней']);
  ACT['load-yes'] = () => { importDoc(doc); closeSheet(); refresh(); toast('Записи из копии добавлены', { undo: true }); Cloud.tick(); };
  openSheet({
    title: title || 'Восстановить из копии',
    body: () => {
      if (!st.days && !st.factors) return '<p class="lead">В этой копии нет записей.</p>';
      const nothing = !st.newDays && !st.changed && !st.newFactors;
      return '<p class="lead">В копии ' + dn(st.days) + (st.from ? ' — с ' + Core.dateText(st.from, today) + ' по ' + Core.dateText(st.to, today) : '') + '.</p>'
        + '<div class="card list stat">'
        + '<div class="frow"><span class="lab">Добавится новых дней</span><span class="val">' + st.newDays + '</span></div>'
        + '<div class="frow"><span class="lab">Обновится дней</span><span class="val">' + st.changed + '</span></div>'
        + '<div class="frow"><span class="lab">Новых факторов</span><span class="val">' + st.newFactors + '</span></div></div>'
        + '<p class="hint">' + (nothing ? 'Здесь уже есть всё, что записано в копии, — менять нечего.' : 'Твои записи не пропадут: по каждому дню останется то, что меняли позже. Действие можно будет отменить.') + '</p>';
    },
    foot: () => (st.newDays || st.changed || st.newFactors ? '<button type="button" class="btn wide pri" data-a="load-yes">Восстановить</button>' : '') + '<button type="button" class="btn wide ghost" data-a="sheet-close">' + (st.newDays || st.changed || st.newFactors ? 'Отмена' : 'Понятно') + '</button>',
  });
}

// ---------- как это устроено ----------
ACT.how = () => {
  const demo = (food, sport, rest) => Mark.disc({ food, sport, rest }, 'big'), M = Mark.info;
  openSheet({
    title: 'Как это устроено',
    body: () => '<div class="how">'
      + '<div class="how-r">' + demo(9, 4, 0) + '<p><b>' + M.title + '</b>' + M.how + '</p></div>'
      + '<div class="how-r"><span class="how-scale">' + Core.SCALE.slice(1).map((c) => '<i style="background:' + c + '"></i>').join('') + '</span><p><b>От 1 до 10</b>Чем зеленее, тем выше оценка. Оценку ставишь ты сама — как чувствуешь.</p></div>'
      + '<div class="how-r">' + demo(7, 0, 1) + '<p><b>День отдыха</b>' + M.rest + ' Это не плохая оценка: серию тренировок отдых не рвёт.</p></div>'
      + '<div class="how-r"><span class="how-ic">' + icon('tag') + '</span><p><b>Факторы</b>Сон, самочувствие, стресс — всё, что считаешь важным. В календаре нажми «Выбрать фактор», и дни с ним подсветятся.</p></div>'
      + '<div class="how-r"><span class="how-ic">' + icon('save') + '</span><p><b>Твои записи</b>' + (Cloud.on ? 'Хранятся на этом устройстве. Раз в неделю копия сама сохраняется в облако; ещё её можно сохранить в файл в настройках.' : 'Хранятся только на этом устройстве. Копию можно сохранить в файл в настройках.') + '</p></div></div>',
  });
};

// ---------- вид дня ----------
// три вида — на своих последних семи днях (нет записей — на вымышленных); касание — сразу новый вид везде
ACT.look = () => {
  const own = Object.keys(DOC.days).filter((d) => Core.rated(DOC.days[d])).sort().slice(-7).map((d) => DOC.days[d]);
  const week = own.length === 7 ? own : [[8, 6], [7, 0], [9, 8], [6, 5], [8, 7], [9, 0], [10, 9]].map(([food, sport]) => ({ food, sport, rest: sport ? 0 : 1 }));
  openSheet({
    title: 'Вид дня',
    live: true,
    body: () => '<div class="looks" role="radiogroup" aria-label="Вид дня">' + Object.keys(Mark.LOOKS).map((id) => {
      const M = Mark.LOOKS[id], on = id === Mark.look;
      return '<button type="button" class="look' + (on ? ' on' : '') + '" data-a="look-pick" data-id="' + id + '" role="radio" aria-checked="' + on + '">'
        + '<span class="look-h"><b>' + M.name + '</b><i class="look-r"></i></span><span class="look-w">' + week.map((x) => Mark.disc(x, '', id)).join('') + '</span><small>' + M.how + '</small></button>';
    }).join('') + '</div>',
    foot: () => '<button type="button" class="btn wide pri" data-a="sheet-close">Готово</button>',
  });
};
ACT['look-pick'] = (el) => {
  if (el.dataset.id === Mark.look) return;
  setLook(el.dataset.id);
  refresh();
};

// ---------- факторы: список ----------
ACT['fx-manage'] = () => {
  openSheet({
    title: 'Факторы',
    full: true,
    live: true,
    body: () => {
      const lay = Core.layout(DOC, true);
      if (!lay.length) return '<p class="lead">Факторов пока нет. Добавь первый — например, «Плохо спала» или «Стресс».</p>';
      return lay.map(({ group, items }) => '<div class="mg-g"><div class="mg-h">' + (group
        ? '<button type="button" data-a="group-edit" data-id="' + group.id + '"><h3>' + esc(group.name) + '</h3>' + icon('pencil') + '</button>' : '<h3>Без группы</h3>') + '</div>'
        + (items.length ? '<div class="card list">' + items.map((f) => '<button type="button" class="frow" data-a="fx-edit" data-id="' + f.id + '"><span class="emo">' + esc(f.emo || '•') + '</span><span class="lab">' + esc(f.name) + '</span><span class="val">' + (f.k === 'lv' ? 'сила 1–3' : '') + '</span>' + icon('chevR', 'go') + '</button>').join('') + '</div>'
          : '<p class="hint">В этой группе пока пусто.</p>') + '</div>').join('');
    },
    foot: () => '<button type="button" class="btn wide pri" data-a="fx-new">' + icon('plus') + 'Новый фактор</button>',
  });
};

// ---------- фактор: новый и правка ----------
function factorSheet(id) {
  const f = id ? DOC.factors[id] : null;
  if (id && !f) return;
  const g = f && f.g && DOC.groups[f.g] && !DOC.groups[f.g].d ? DOC.groups[f.g].name : '';
  ACT['fx-save'] = () => {
    sheetKeep();
    const sh = SHEETS[SHEETS.length - 1], form = sh.form, name = form.name.trim();
    if (!name) { form.err = 'Напиши название'; sheetRender(); const i = $('[data-f="name"]', sh.el); if (i) i.focus(); return; }
    const twin = factorByName(name);
    if (twin && twin.id !== id) { form.err = 'Такой фактор уже есть'; sheetRender(); return; }
    const o = { name, emo: form.emo, k: form.k, group: form.group === '+' ? form.gname : form.group };
    if (id) saveFactor(id, o); else addFactor(o);
    closeSheet();
    refresh();
  };
  ACT['fx-del'] = () => { closeSheet(); removeFactor(id); refresh(); };
  ACT['fx-emo'] = (el) => { sheetKeep(); const form = SHEETS[SHEETS.length - 1].form; form.emo = form.emo === el.dataset.v ? '' : el.dataset.v; sheetRender(); };
  ACT['fx-group'] = (el) => { sheetKeep(); const form = SHEETS[SHEETS.length - 1].form; form.group = el.dataset.v; sheetRender(); if (form.group === '+') { const i = $('[data-f="gname"]'); if (i) i.focus(); } };
  ACT['fx-ready'] = (el) => { const p = PRESETS[+el.dataset.i]; addPreset(+el.dataset.i); closeSheet(); refresh(); toast('«' + p[0] + '» добавлен'); };
  openSheet({
    title: id ? 'Фактор' : 'Новый фактор',
    full: true,
    form: { name: f ? f.name : '', emo: f ? f.emo : '', k: f ? f.k : 'yn', group: g, gname: '', err: '' },
    body: (form) => {
      const ready = id ? [] : PRESETS.map((p, i) => [p, i]).filter(([p]) => !factorByName(p[0]));
      const groups = Core.groups(DOC).map((x) => x.name);
      for (const p of PRESETS) if (!groups.some((x) => norm(x) === norm(p[2]))) groups.push(p[2]);
      const emos = EMOJIS.includes(form.emo) || !form.emo ? EMOJIS : [form.emo].concat(EMOJIS);
      return (ready.length ? '<div class="fgroup"><label class="flab">Готовые</label><div class="chips">' + ready.map(([p, i]) => '<button type="button" class="chip sug" data-a="fx-ready" data-i="' + i + '"><span class="emo">' + p[1] + '</span><span class="nm">' + p[0] + '</span></button>').join('') + '</div></div>' : '')
        + '<div class="fgroup"><label class="flab" for="fx-name">' + (ready.length ? 'Или свой' : 'Название') + '</label>'
        + '<input type="text" class="inp" id="fx-name" data-f="name" value="' + esc(form.name) + '" placeholder="Например, «Мало воды»" maxlength="40" autocomplete="off" autocapitalize="sentences" data-enter="fx-save">'
        + (form.err ? '<p class="err" role="alert">' + esc(form.err) + '</p>' : '') + '</div>'
        + '<div class="fgroup"><label class="flab">Значок</label><div class="emos">' + emos.map((x) => '<button type="button" class="emo-b' + (x === form.emo ? ' on' : '') + '" data-a="fx-emo" data-v="' + esc(x) + '" aria-pressed="' + (x === form.emo) + '">' + esc(x) + '</button>').join('') + '</div></div>'
        + '<div class="fgroup"><label class="flab">Как отмечать</label>' + fSeg('k', form.k, [['yn', 'Было / не было'], ['lv', 'Сила 1–3']])
        + '<p class="hint">' + (form.k === 'lv' ? 'Каждое касание прибавляет силу: слабо, средне, сильно.' : 'Одно касание — отмечено.') + '</p></div>'
        + '<div class="fgroup"><label class="flab">Группа</label><div class="chips">'
        + [['', 'Без группы']].concat(groups.map((x) => [x, x]), [['+', 'Новая…']]).map(([v, t]) => '<button type="button" class="chip' + (norm(v) === norm(form.group) ? ' on' : '') + '" data-a="fx-group" data-v="' + esc(v) + '">' + esc(t) + '</button>').join('') + '</div>'
        + (form.group === '+' ? '<input type="text" class="inp gname" data-f="gname" value="' + esc(form.gname) + '" placeholder="Название группы" maxlength="30" autocomplete="off" autocapitalize="sentences" data-enter="fx-save" aria-label="Название группы">' : '') + '</div>'
        + (id ? '<button type="button" class="btn wide danger" data-a="fx-del">' + icon('trash') + 'Убрать из списка</button><p class="hint">Отметки в прошлых днях сохранятся: добавишь фактор с тем же названием — они вернутся.</p>' : '');
    },
    foot: () => '<button type="button" class="btn wide pri" data-a="fx-save">' + (id ? 'Сохранить' : 'Добавить') + '</button>',
  });
}
ACT['fx-new'] = () => factorSheet('');
ACT['fx-edit'] = (el) => factorSheet(el.dataset.id);

// ---------- группа ----------
ACT['group-edit'] = (el) => {
  const id = el.dataset.id, g = DOC.groups[id];
  if (!g) return;
  ACT['group-save'] = () => {
    sheetKeep();
    const sh = SHEETS[SHEETS.length - 1], name = sh.form.name.trim();
    if (!name) { sh.form.err = 'Напиши название'; sheetRender(); return; }
    const twin = groupByName(name);
    if (twin && twin.id !== id) { sh.form.err = 'Такая группа уже есть'; sheetRender(); return; }
    renameGroup(id, name); closeSheet(); refresh();
  };
  ACT['group-del'] = () => { closeSheet(); removeGroup(id); refresh(); };
  openSheet({
    title: 'Группа',
    form: { name: g.name, err: '' },
    body: (form) => '<div class="fgroup"><label class="flab" for="g-name">Название</label>' + '<input type="text" class="inp" id="g-name" data-f="name" value="' + esc(form.name) + '" maxlength="30" autocomplete="off" autocapitalize="sentences" data-enter="group-save">'
      + (form.err ? '<p class="err" role="alert">' + esc(form.err) + '</p>' : '') + '</div>'
      + '<button type="button" class="btn wide danger" data-a="group-del">' + icon('trash') + 'Убрать группу</button><p class="hint">Факторы из неё останутся — просто окажутся без группы.</p>',
    foot: () => '<button type="button" class="btn wide pri" data-a="group-save">Сохранить</button>',
  });
};
