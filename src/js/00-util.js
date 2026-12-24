// Мелочи: поиск элементов, хранилище на устройстве (ключи «bal:…»), номера записей, часы.
const $ = (s, el) => (el || document).querySelector(s);
const $$ = (s, el) => [...(el || document).querySelectorAll(s)];
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ESC[c]);
// Типографика: тире не начинает строку, число не отрывается от своего слова («3 г», «10 минут»), «3–4» не рвётся.
// Годится и для разметки: меняется только текст между тегами; то, что человек написал в поле (textarea), не трогаем.
const nbText = (t) => t.replace(/ — /g, '\u00A0— ').replace(/(\d) (?=[а-яёa-z])/gi, '$1\u00A0').replace(/(\d)–(\d)/g, '$1\u2060–\u2060$2');
const nb = (s) => String(s).replace(/<textarea[^]*?<\/textarea|(^|>)([^<]+)/g, (m, a, t) => (t === undefined ? m : a + nbText(t)));
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// кадры идут ровно: d — сколько длился этот, was — прошлый. В режиме энергосбережения iPhone рисует 30 кадров в секунду — это тоже ровно
const evenFrame = (d, was) => d < 25 || (d < 45 && Math.abs(d - was) < 7);

const store = {
  full: false, // последняя запись не удалась именно потому, что кончилось место
  get(k, def) {
    try { const v = localStorage.getItem('bal:' + k); return v == null ? def : JSON.parse(v); } catch (e) { return def; }
  },
  set(k, v) {
    try { localStorage.setItem('bal:' + k, JSON.stringify(v)); store.full = false; return true; } catch (e) { store.full = !!e && /quota/i.test(e.name); return false; }
  },
  del(k) { try { localStorage.removeItem('bal:' + k); } catch (e) { /* нет хранилища */ } },
};

const ID_ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
function newId(n) {
  const a = new Uint8Array(n || 8);
  crypto.getRandomValues(a);
  let s = '';
  for (const x of a) s += ID_ABC[x % ID_ABC.length];
  return s;
}
// Часы: в проверках время подменяется (window.__now — число миллисекунд или функция).
const now = () => (window.__now == null ? new Date() : new Date(typeof window.__now === 'function' ? window.__now() : window.__now));
const todayStr = () => Core.localDate(now());

const REDUCED = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
const WIDE = () => window.innerWidth >= 900;   // планшет лёжа и компьютер: меню сбоку, «Сегодня» в две колонки
const rnd = (a, b) => a + Math.random() * (b - a);
