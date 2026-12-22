// «Копия в облаке» в настройках: подключить ключом, посмотреть, когда была последняя копия, сохранить сейчас,
// восстановить из облака, отключить. Сама работа с хранилищем — в 35-cloud.js.
const CLOUD_MSG = {
  format: 'Это не похоже на ключ. Он начинается с github_pat_ и вставляется целиком.',
  auth: 'Ключ не подошёл. Скопируй его целиком и попробуй ещё раз.',
  repo: 'Ключ работает, но не видит хранилище. Нужен ключ именно для него.',
  net: 'Нет связи. Проверь интернет и попробуй ещё раз.',
  fail: 'Хранилище сейчас не отвечает. Попробуй чуть позже.',
};
const cloudWhen = (ms) => { const d = new Date(ms), day = Core.localDate(d); return Core.dateText(day, todayStr()) + ', ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
// коротко — для строки в настройках
function cloudVal() {
  if (!Cloud.on) return 'нет';
  if (Cloud.err) return 'нужен ключ';
  if (!Cloud.at) return 'включена';
  return Core.dayMonth(Core.localDate(new Date(Cloud.at)));
}
function cloudNext() {
  if (!Cloud.hasDays()) return 'когда появятся записи';
  if (!Cloud.at) return 'при следующем открытии';
  if (Cloud.fresh) return 'когда записи изменятся';
  const due = Cloud.at + Core.WEEK_MS;
  return due <= now().getTime() ? 'при следующем открытии' : 'после ' + Core.dayMonth(Core.localDate(new Date(due)));
}
async function cloudConnect() {
  const sh = SHEETS[SHEETS.length - 1];
  if (!sh || sh.form.wait) return;
  sheetKeep();
  const f = sh.form, firstTime = !Cloud.on;
  f.err = ''; f.wait = 1; sheetRender();
  try {
    await Cloud.connect(f.key);
  } catch (e) {
    f.wait = 0; f.err = CLOUD_MSG[e && e.kind] || CLOUD_MSG.fail;
    if (SHEETS[SHEETS.length - 1] === sh) sheetRender();
    return;
  }
  f.key = ''; f.wait = 0;
  if (SHEETS[SHEETS.length - 1] === sh) sheetRender();
  refresh();
  // на новом устройстве сразу предлагаем вернуть записи; там, где записи есть, — сразу первая копия
  if (firstTime && !Cloud.hasDays()) { toast('Облако подключено'); cloudRestore(true); return; }
  try { await Cloud.save(); toast('Облако подключено, копия сохранена'); } catch (e) { if (!Cloud.err) toast('Облако подключено'); } // ключ только для чтения — об этом скажет само окно
  if (SHEETS[SHEETS.length - 1] === sh) sheetRender();
  refresh();
}
async function cloudSaveNow() {
  const sh = SHEETS[SHEETS.length - 1];
  if (!sh || sh.form.wait) return;
  if (!Cloud.hasDays()) { toast('Пока нечего сохранять — записей нет'); return; }
  sh.form.wait = 1; sheetRender();
  let msg = 'Копия сохранена';
  try { await Cloud.save(); } catch (e) { msg = e && e.kind === 'net' ? CLOUD_MSG.net : e && (e.kind === 'auth' || e.kind === 'repo') ? '' : 'Не получилось сохранить. Попробуй чуть позже.'; }
  sh.form.wait = 0;
  if (SHEETS[SHEETS.length - 1] === sh) sheetRender();
  refresh();
  if (msg) toast(msg, { ms: 3600 });
}
async function cloudRestore(quiet) {
  const sh = SHEETS[SHEETS.length - 1];
  if (sh && sh.form) { if (sh.form.wait) return; sh.form.wait = 1; sheetRender(); }
  let doc = null, bad = '';
  try { doc = await Cloud.fetchAll(); } catch (e) { bad = e && e.kind === 'net' ? CLOUD_MSG.net : 'Не получилось открыть облако. Попробуй чуть позже.'; }
  if (sh && sh.form) { sh.form.wait = 0; if (SHEETS[SHEETS.length - 1] === sh) sheetRender(); }
  if (Cloud.err) { refresh(); if (SHEETS[SHEETS.length - 1] === sh) sheetRender(); return; } // ключ перестал работать — окно просит новый
  if (sh && SHEETS[SHEETS.length - 1] !== sh) return; // окно закрыли, пока копия скачивалась, — не навязываемся
  if (bad) { toast(bad, { ms: 3600 }); return; }
  if (!doc) { if (!quiet) toast('В облаке пока нет копий'); return; }
  importPreview(doc, 'Восстановить из облака');
}
ACT['cloud-connect'] = () => { cloudConnect(); };
ACT['cloud-save'] = () => { cloudSaveNow(); };
ACT['cloud-load'] = () => { cloudRestore(); };
ACT['cloud-off'] = async () => {
  if (!await ask({ title: 'Отключить облако?', text: 'Новые копии сохраняться перестанут. То, что уже сохранено в облаке, и записи на этом устройстве останутся.', ok: 'Отключить', danger: true })) return;
  Cloud.disconnect();
  if (SHEETS.length) sheetRender();
  refresh();
  toast('Облако отключено');
};
ACT.cloud = () => {
  const keyField = (f, label) => '<div class="field"><input type="text" class="inp key" data-f="key" value="' + esc(f.key) + '" placeholder="' + label + '" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" inputmode="text" data-enter="cloud-connect" aria-label="Ключ">'
    + (f.err ? '<p class="err" role="alert">' + esc(f.err) + '</p>' : '') + '</div>';
  const go = (f, text) => '<button type="button" class="btn wide pri" data-a="cloud-connect"' + (f.wait ? ' disabled' : '') + '>' + (f.wait ? 'Проверяю…' : text) + '</button>';
  openSheet({
    title: 'Копия в облаке',
    cloud: true,
    form: { key: '', err: '', wait: 0 },
    body: (f) => {
      if (!Cloud.on) {
        return '<p class="lead">Раз в неделю записи будут сами сохраняться в закрытое хранилище — на случай, если телефон потеряется или сломается.</p>'
          + keyField(f, 'Ключ')
          + '<p class="hint">Ключ даёт тот, кто настраивал приложение. Он хранится только на этом устройстве.</p>';
      }
      const stat = '<div class="card list stat cl">'
        + '<div class="frow"><span class="lab">Последняя копия</span><span class="val">' + (Cloud.at ? cloudWhen(Cloud.at) : 'пока нет') + '</span></div>'
        + '<div class="frow"><span class="lab">Следующая</span><span class="val">' + (Cloud.err ? '—' : cloudNext()) + '</span></div></div>';
      if (Cloud.err) {
        return stat + '<p class="lead warn">' + (Cloud.err === 'auth' ? 'Ключ перестал работать, копии не сохраняются. Нужен новый ключ.' : 'Ключ не видит хранилище, копии не сохраняются. Нужен новый ключ.') + '</p>'
          + keyField(f, 'Новый ключ')
          + '<p class="hint">Ключ даёт тот, кто настраивал приложение.</p>'
          + '<button type="button" class="btn sm ghost off" data-a="cloud-off">Отключить облако</button>';
      }
      return stat + '<p class="hint">Копия сохраняется сама, когда ты открываешь приложение: раз в неделю и только если записи менялись. С этого устройства — ' + esc(Cloud.kind) + '.</p>'
        + '<button type="button" class="btn sm ghost off" data-a="cloud-off">Отключить облако</button>';
    },
    foot: (f) => {
      if (!Cloud.on) return go(f, 'Подключить');
      if (Cloud.err) return go(f, 'Подключить заново');
      return '<button type="button" class="btn wide pri" data-a="cloud-save"' + (f.wait ? ' disabled' : '') + '>' + (f.wait ? 'Минутку…' : 'Сохранить сейчас') + '</button>'
        + '<button type="button" class="btn wide ghost" data-a="cloud-load"' + (f.wait ? ' disabled' : '') + '>Восстановить из облака</button>';
    },
  });
};
