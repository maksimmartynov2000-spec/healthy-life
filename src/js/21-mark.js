// «Знак дня»: как выглядит день — в неделе, в календаре, на «Сегодня», в окнах и в заставке. В знаке две части:
// l — питание (большая, снаружи), r — спорт (внутри). Видов три, выбираются в настройках (DOC.set.look):
// цветок — лепестки и серединка, кольца — большое и маленькое (длина — оценка), сердечко — большое и внутри маленькое.
// Здесь только форма; большой живой знак на «Сегодня» — в 21-orb.
const Mark = (() => {
  const LOOKS = {
    flower: { name: 'Цветок', title: 'Цветок дня', how: 'Лепестки — питание, серединка — спорт. Цвет — твоя оценка.', rest: 'Сиреневая серединка.', first: 'Поставь первую оценку — цветок распустится' },
    rings: { name: 'Кольца', title: 'Кольца дня', how: 'Большое — питание, маленькое — спорт. Чем выше оценка, тем длиннее кольцо.', rest: 'Маленькое кольцо — сиреневое и целое.', first: 'Поставь первую оценку — кольцо начнёт расти' },
    heart: { name: 'Сердечко', title: 'Сердечко дня', how: 'Само сердечко — питание, внутри — спорт. Цвет — твоя оценка.', rest: 'Сиреневая серединка.', first: 'Поставь первую оценку — сердечко станет цветным' },
  };
  const n1 = (n) => String(Math.round(n * 10) / 10);
  // Форма — список кусков [dx, dy, путь]: начало куска от середины знака и относительный путь; знак вписан в квадрат 100 × 100
  const disk = (r) => [[-r, 0, 'a' + r + ' ' + r + ' 0 1 0 ' + 2 * r + ' 0a' + r + ' ' + r + ' 0 1 0-' + 2 * r + ' 0z']];
  // венчик: n круглых лепестков радиуса r на расстоянии D от середины
  function corolla(n, D, r) {
    const h = Math.PI / n, R = D * Math.cos(h) + Math.sqrt(r * r - Math.pow(D * Math.sin(h), 2)); // на каком расстоянии лепестки сходятся
    const p = (i) => { const a = (2 * i - 1) * h; return [R * Math.sin(a), -R * Math.cos(a)]; };
    let s = '';
    for (let i = 0; i < n; i++) { const a = p(i), b = p(i + 1); s += 'a' + r + ' ' + r + ' 0 0 1 ' + n1(b[0] - a[0]) + ' ' + n1(b[1] - a[1]); }
    return [[p(0)[0], p(0)[1], s + 'z']];
  }
  function heart(k, dy) {
    const f = (...a) => a.map((x) => n1(x * k)).join(' ');
    return [[0, dy + 42 * k, 'c' + f(-4, 0, -44, -26, -44, -57) + 'a' + f(23.5, 23.5) + ' 0 0 1 ' + f(44, -14) + 'a' + f(23.5, 23.5) + ' 0 0 1 ' + f(44, 14) + 'c' + f(0, 31, -40, 57, -44, 57) + 'z']];
  }
  // кольцо: r — радиус середины, W — толщина; v от 1 до 10 — какая часть пройдена, концы круглые и не смыкаются до десятки
  const RING = { l: 40, r: 21.5 }, W = 13;
  const sweep = (k, v) => (v >= 10 ? 360 : v / 9 * (346 - 2 * Math.atan2(W / 2, RING[k]) * 180 / Math.PI));
  function ring(k, v) {
    const r = RING[k], A = r + W / 2, B = r - W / 2, c = W / 2;
    if (v >= 10) return disk(A).concat(disk(B));
    const t = sweep(k, v) * Math.PI / 180, s = Math.sin(t), q = Math.cos(t), big = t > Math.PI ? 1 : 0;
    return [[0, -A, 'a' + A + ' ' + A + ' 0 ' + big + ' 1 ' + n1(A * s) + ' ' + n1(A - A * q) + 'a' + c + ' ' + c + ' 0 0 1 ' + n1((B - A) * s) + ' ' + n1((A - B) * q)
      + 'a' + B + ' ' + B + ' 0 ' + big + ' 0 ' + n1(-B * s) + ' ' + n1(B * q - B) + 'a' + c + ' ' + c + ' 0 0 1 0 ' + (B - A) + 'z']];
  }
  const SHAPES = {
    flower: { l: corolla(8, 31.5, 15).concat(disk(20.5)), r: disk(16) },
    heart: { l: heart(1, 0).concat(heart(0.54, -1)), r: heart(0.41, -1.5) },
  };
  const RINGS = { l: [], r: [] };
  for (const k of ['l', 'r']) for (let v = 1; v <= 10; v++) RINGS[k][v] = ring(k, v);
  const LEVEL = {}; // цвет → оценка: у колец от неё зависит длина
  Core.SCALE.forEach((c, i) => { if (c) LEVEL[c] = i; });
  LEVEL[Core.REST] = 10;
  // форма части k цветом c ('' — пустая)
  const shape = (look, k, c) => (look === 'rings' ? RINGS[k][c ? LEVEL[c] || 10 : 10] : SHAPES[look][k]);
  const path = (sh, x, y) => sh.map(([a, b, s]) => 'M' + n1(x + a) + ' ' + n1(y + b) + s).join('');

  const get = () => (LOOKS[DOC.set.look] ? DOC.set.look : 'flower');
  const part = (k, c, look) => '<path ' + (c ? 'fill="' + c + '"' : 'class="mk-e' + (k === 'r' ? ' in' : '') + '"') + ' d="' + path(shape(look || get(), k, c), 50, 50) + '"/>';
  // маленький знак дня: неделя, календарь, окно серии. x — день (или {food, sport, rest})
  function disc(x, cls, look) {
    const h = Core.halves(x), lk = look || get();
    const one = (k, c) => (c && lk !== 'rings' ? '' : part(k, '', lk)) + (c ? part(k, c, lk) : '');
    return '<svg class="disc' + (cls ? ' ' + cls : '') + '" viewBox="0 0 100 100" aria-hidden="true" data-l="' + h.l + '" data-r="' + h.r + '">' + one('l', h.l) + one('r', h.r) + '</svg>';
  }
  // месяц в виде «Год» — одним рисунком: дни одного цвета — один путь (в году их 365 — так в разы легче).
  // days — [{i — место в сетке 7 × 6, l, r, fut, now, hit}], hl — выбран фактор: остальные дни бледные
  const CELL = 120;
  function month(days, hl) {
    const lk = get(), out = [{}, {}];
    let marks = '';
    for (const d of days) {
      const x = 50 + d.i % 7 * CELL, y = 50 + Math.floor(d.i / 7) * CELL, g = out[hl && !d.hit ? 0 : 1];
      const add = (key, k, c) => { g[key] = (g[key] || '') + path(shape(lk, k, c), x, y); };
      for (const [k, c] of [['l', d.l], ['r', d.r]]) {
        if (!c || lk === 'rings') add(d.fut ? 'f' : k === 'r' ? 'n' : 'e', k, '');
        if (c) add(c, k, c);
      }
      if (hl && d.hit || d.now) marks += '<circle class="' + (hl && d.hit ? 'hit' : 'now') + '" cx="' + x + '" cy="' + y + '" r="58"/>';
    }
    const E = { e: 'mk-e', n: 'mk-e in', f: 'mk-e fut' };
    const draw = (g) => Object.keys(g).map((c) => '<path ' + (E[c] ? 'class="' + E[c] + '"' : 'fill="' + c + '"') + ' d="' + g[c] + '"/>').join('');
    return '<svg class="mg" viewBox="-10 -10 840 720" aria-hidden="true">' + (Object.keys(out[0]).length ? '<g class="dim">' + draw(out[0]) + '</g>' : '') + '<g>' + draw(out[1]) + '</g>' + marks + '</svg>';
  }
  return { LOOKS, part, disc, month, sweep, RING, W, path, shape, level: (c) => LEVEL[c] || 10, get look() { return get(); }, get info() { return LOOKS[get()]; } };
})();
