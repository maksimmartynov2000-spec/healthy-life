// Копия в облаке: раз в неделю записи сами сохраняются в закрытое хранилище владельца — закрытый репозиторий GitHub.
// Приложение ходит в GitHub API с ключом (fine-grained, только это хранилище, Contents: read and write).
// Ключ хранится только на устройстве (bal:gh), в журнал, в файл копии и в репозиторий приложения не попадает.
// У каждого устройства своя копия (copies/iphone-XXXXXX.json) — устройства не затирают друг друга;
// при восстановлении копии всех устройств складываются. Формат копии — тот же, что у копии в файл.
// Сохраняется, когда приложение открыли: первая копия — сразу, дальше раз в неделю и только если записи менялись.
const Cloud = (() => {
  const API = 'https://api.github.com/repos/maksimmartynov2000-spec/balance-data';
  const DIR = 'copies';
  const HOUR = 3600000;
  const good = (c) => c && typeof c === 'object' && typeof c.token === 'string' && c.token && typeof c.dev === 'string';
  let cfg = store.get('gh', null);   // {token, dev — номер устройства, kind — его вид}
  if (!good(cfg)) cfg = null;
  let st = store.get('cloud', null); // {at — когда удалась последняя копия, hash — отпечаток записей в ней, err — 'auth' | 'repo' | '', tried}
  if (!st || typeof st !== 'object') st = {};
  let busy = null;

  class CloudError extends Error { constructor(kind) { super(kind); this.kind = kind; } }
  const keep = () => store.set('cloud', st);
  const on = () => !!cfg;
  const file = () => Core.copyName(cfg.kind, cfg.dev);
  const nowMs = () => now().getTime();
  const docHash = () => Core.hash(JSON.stringify(DOC));
  const hasDays = () => Object.values(DOC.days).some(Core.hasData);

  function b64utf8(s) {
    const bytes = new TextEncoder().encode(s);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }
  // запрос к хранилищу: 401 — ключ не подошёл, нет ответа — нет связи
  async function gh(token, path, opt) {
    opt = opt || {};
    const headers = { Authorization: 'Bearer ' + token, Accept: opt.raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json' };
    if (opt.body) headers['Content-Type'] = 'application/json';
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const tm = setTimeout(() => ctl && ctl.abort(), 20000);
    let r;
    try {
      r = await fetch(API + path, { method: opt.method || 'GET', headers, body: opt.body, cache: 'no-store', signal: ctl ? ctl.signal : undefined });
    } catch (e) { throw new CloudError('net'); } finally { clearTimeout(tm); }
    if (r.status === 401) throw new CloudError('auth');
    // слишком много запросов — это не про ключ: повторим позже
    if (r.status === 429 || (r.status === 403 && (r.headers.get('retry-after') || r.headers.get('x-ratelimit-remaining') === '0'))) throw new CloudError('fail');
    return r;
  }
  // подходит ли ключ и видит ли он хранилище
  async function check(token) {
    const r = await gh(token, '');
    if (r.status === 404) throw new CloudError('repo');
    if (!r.ok) throw new CloudError('fail');
  }
  // копии в хранилище: [{name, sha}]
  async function list(token) {
    const r = await gh(token || cfg.token, '/contents/' + DIR);
    if (r.status === 404) return [];           // копий ещё нет (или хранилище пустое)
    if (!r.ok) throw new CloudError(r.status === 403 ? 'repo' : 'fail');
    const j = await r.json();
    return Array.isArray(j) ? j.filter((f) => f && f.type === 'file' && /^[a-z]+-[A-Za-z0-9]*\.json$/.test(f.name)).map((f) => ({ name: f.name, sha: f.sha })) : [];
  }
  async function read(name) {
    const r = await gh(cfg.token, '/contents/' + DIR + '/' + encodeURIComponent(name), { raw: true });
    if (!r.ok) throw new CloudError('fail');
    return parseBackup(await r.text());
  }
  // все копии, сложенные в один журнал; null — копий нет
  async function fetchAll() {
    const files = await list();
    const docs = [];
    for (const f of files) { const d = await read(f.name); if (d) docs.push(d); }
    return docs.length ? Core.mergeAll(docs) : null;
  }

  async function put() {
    const h = docHash(), at = nowMs(), name = file();
    const text = JSON.stringify({ app: 'balance', v: 1, saved: now().toISOString(), device: cfg.kind, doc: DOC }) + '\n';
    const send = async () => {
      const cur = (await list()).find((f) => f.name === name);
      return gh(cfg.token, '/contents/' + DIR + '/' + name, { method: 'PUT',
        body: JSON.stringify({ message: 'Копия ' + todayStr() + ' · ' + cfg.kind, content: b64utf8(text), sha: cur ? cur.sha : undefined }) });
    };
    let r = await send();
    if (r.status === 409 || r.status === 422) r = await send(); // копию только что меняли с другого места — берём свежий номер и повторяем
    if (r.status === 404 || r.status === 403) throw new CloudError('repo');
    if (!r.ok) throw new CloudError('fail');
    st = { at, hash: h, err: '', tried: at };
    keep();
  }
  // сохранить копию сейчас; ошибка запоминается: 'auth' и 'repo' видны в настройках, остальное повторится само
  function save() {
    if (!on()) return Promise.reject(new CloudError('off'));
    if (busy) return busy;
    busy = put().catch((e) => {
      const kind = e instanceof CloudError ? e.kind : 'fail';
      st.tried = nowMs();
      if (kind === 'auth' || kind === 'repo') st.err = kind;
      keep();
      throw new CloudError(kind);
    }).finally(() => { busy = null; });
    return busy;
  }
  // пора ли: вызывается при открытии, при возврате в приложение и когда появилась связь
  function tick(force) {
    if (!on() || busy || st.err === 'auth' || navigator.onLine === false) return;
    const t = nowMs();
    if (!Core.cloudDue(st, t, docHash(), hasDays())) return;
    const failed = !!st.tried && st.tried !== st.at; // последняя попытка не удалась: не чаще раза в час (хранилище не найдено — раза в сутки)
    if (!force && failed && Math.abs(t - st.tried) < (st.err ? 24 : 1) * HOUR) return;
    const show = () => { // строка «Копия в облаке» в настройках и открытое окно о ней
      const top = SHEETS[SHEETS.length - 1];
      if (top && top.opts.cloud) { sheetKeep(); sheetRender(); } else if (TAB === 'set' && !top) refresh();
    };
    save().then(show, show); // не вышло — повторим в следующий раз
  }

  async function connect(token) {
    token = String(token || '').trim().replace(/\s+/g, '');
    if (!/^(github_pat_|ghp_)[A-Za-z0-9_]{20,}$/.test(token)) throw new CloudError('format');
    await check(token);
    cfg = { token, dev: cfg && cfg.dev ? cfg.dev : newId(6), kind: Core.devKind(navigator.userAgent, navigator.maxTouchPoints || 0) };
    store.set('gh', cfg);
    st = { at: st.at || 0, hash: st.hash || '', err: '', tried: 0 };
    keep();
  }
  function disconnect() {
    cfg = null; st = {};
    store.del('gh'); store.del('cloud');
  }

  return {
    get on() { return on(); },
    get busy() { return !!busy; },
    get kind() { return cfg ? cfg.kind : ''; },
    get at() { return st.at || 0; },
    get err() { return st.err || ''; },
    get fresh() { return !!st.at && st.hash === docHash(); }, // в облаке — то же, что на устройстве
    connect, disconnect, save, tick, hasDays,
    // ключ перестал работать — запоминаем и здесь, а не только при сохранении
    fetchAll: () => fetchAll().catch((e) => { if (e instanceof CloudError && e.kind === 'auth') { st.err = 'auth'; keep(); } throw e; }),
  };
})();
