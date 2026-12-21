// Заставка при запуске: одна из шести коротких сцен о приложении. Сцена строится по шагам, как запись в тетради.
// 10 секунд (и пока приложение не загрузилось); после загрузки и не раньше 5-й секунды — «Коснитесь, чтобы начать»:
// касание сразу открывает приложение, раньше — ничего не делает. Без касания закрывается сама.
// Сцена случайная, но не та же, что в прошлый раз (bal:splash); ?scene=1…6 — нужная.
// При «уменьшении движения» — сразу последний кадр. После самообновления (?v=) заставки нет.
// Для проверок: ?splash=0 или window.__noSplash — без заставки; __splash.seek(мс) — кадр на нужной секунде.
//
// Поле сцены — 300 × 260 условных единиц (--u пикселей в единице, считает layout под экран): всё внутри задано в них,
// поэтому сцена одинаково выглядит на телефоне и на компьютере. Базовый вид каждого элемента — последний кадр;
// появление — анимацией поверх (только transform и opacity; у стрелок — ещё stroke-dashoffset: их «рисует рука»).
const Splash = (() => {
  const el = $('#splash');
  const MS = 10000, HINT_MS = 5000, MAX_MS = 20000, SW = 300, SH = 260;
  const off = !el || document.documentElement.classList.contains('nosplash');
  const still = REDUCED();
  const C = Core.SCALE, REST = Core.REST, LILAC = '#CDB8FF';
  const WD = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];

  // ---------- кусочки сцен ----------
  const u = (n) => 'calc(var(--u) * ' + n + ')';
  const xy = (x, y) => 'left:' + u(x) + ';top:' + u(y);
  const at = (t, kind) => (t == null ? '' : ' data-' + (kind || 'p') + '="' + t + '"');
  // кружок дня из двух половинок: l и r — [цвет, когда закрасить]
  const day = (cx, cy, d, t, l, r) => '<div class="sp-day" style="' + xy(cx - d / 2, cy - d / 2) + ';--d:' + u(d) + '"' + at(t) + '>'
    + '<i>' + (l ? '<b style="background:' + l[0] + '"' + at(l[1]) + '></b>' : '') + '</i>'
    + '<i>' + (r ? '<b style="background:' + r[0] + '"' + at(r[1]) + '></b>' : '') + '</i></div>';
  // плашка: середина в точке (cx, cy)
  const chip = (cx, cy, t, html, cls) => '<div class="sp-at" style="' + xy(cx, cy) + '"><div class="sp-chip' + (cls ? ' ' + cls : '') + '"' + at(t) + '>' + html + '</div></div>';
  const emo = (e, name) => '<span class="emo">' + e + '</span>' + name;
  // Луня: 3D-кадры kind (22-luna3d.js) поверх плоской; плоская — пока кадры грузятся или если не загрузились.
  // Без движения стоит последний кадр (базовый вид сцены — последний кадр)
  const bunny = (x, y, w, t, moods, kind) => '<div class="sp-bun" style="' + xy(x, y) + ';width:' + u(w) + ';height:' + u(w * 1.1) + '"' + at(t)
    + ' data-moods="' + moods + '">' + l3dHtml(kind, 'idle', L3D[kind].n - 1) + '</div>';
  const gem = (name, cx, cy, s, t, color) => '<div class="sp-gem" style="' + xy(cx - s / 2, cy - s / 2) + ';width:' + u(s) + ';height:' + u(s) + ';color:' + color + '"' + at(t) + '>'
    + '<svg viewBox="0 0 24 24">' + (name === 'star' ? '<path d="M12 2.500l2.300 7.200 7.200 2.300-7.200 2.300L12 21.500l-2.300-7.200L2.500 12l7.200-2.300z"/>' : '<path d="M12 20.500s-8-4.900-8-10.900A4.600 4.600 0 0 1 12 6.800a4.600 4.600 0 0 1 8 2.800c0 6-8 10.900-8 10.900z"/>') + '</svg></div>';
  // стрелка: плавная дуга от (x1, y1) к (x2, y2), bend — насколько выгнута; сплошная, наконечник — по касательной
  function arrow(x1, y1, x2, y2, bend, color, t, dur) {
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1;
    const cx = mx - dy / L * bend, cy = my + dx / L * bend;
    const a = Math.atan2(y2 - cy, x2 - cx), H = 9, sp = 0.52, f = (n) => n.toFixed(1);
    const e = (k) => f(x2 - H * Math.cos(a + k)) + ' ' + f(y2 - H * Math.sin(a + k));
    return '<path stroke="' + color + '" d="M' + f(x1) + ' ' + f(y1) + ' Q' + f(cx) + ' ' + f(cy) + ' ' + f(x2) + ' ' + f(y2) + '" data-w="' + t + ',' + dur + '"/>'
      + '<path stroke="' + color + '" d="M' + e(-sp) + ' L' + f(x2) + ' ' + f(y2) + ' L' + e(sp) + '" data-h="' + (t + dur) + '"/>';
  }
  const arrows = (list) => '<svg class="sp-arr" viewBox="0 0 ' + SW + ' ' + SH + '">' + list.join('') + '</svg>';
  // неделя: семь кружков в ряд; days — [питание, спорт] (0 — день отдыха), t0 — когда закрашивать первый, step — шаг
  const WX = (i) => 27 + i * 41;
  const week = (cy, tShow, days, t0, step, gap) => days.map((x, i) => day(WX(i), cy, 32, tShow + i * 0.06,
    [C[x[0]], t0 + i * step], [x[1] ? C[x[1]] : REST, t0 + i * step + gap])).join('');

  // ---------- сцены ----------
  const SCENES = [
    { // 1. Две половинки: оценка питания — левая половинка, спорта — правая; цвет плашки — цвет половинки
      name: 'Две половинки',
      html: () => day(150, 170, 112, 0.4, [C[8], 2.5], [C[6], 4.7])
        + chip(76, 42, 1.0, icon('food') + 'Питание<b class="n" style="background:' + C[8] + '">8</b>')
        + chip(224, 42, 3.2, icon('sport') + 'Спорт<b class="n" style="background:' + C[6] + '">6</b>')
        + arrows([arrow(70, 66, 114, 122, 16, C[8], 1.6, 0.8), arrow(230, 66, 186, 122, -16, C[6], 3.8, 0.8)])
        + gem('star', 52, 176, 20, 5.4, '#FFE08A') + gem('star', 250, 150, 15, 5.7, '#FFE08A') + gem('star', 242, 222, 11, 6.0, '#FFE08A'),
    },
    { // 2. Шкала: десять плашек от кораллового к мятному, огонёк доезжает до 8
      name: 'Шкала',
      html: () => {
        const X0 = 16, PW = 23.2, ST = 27.2, Y = 128, PH = 46;
        let s = '<div class="sp-card" style="' + xy(4, 66) + ';width:' + u(292) + ';height:' + u(126) + '" data-f="0.3"></div>'
          + '<div class="sp-rh" style="' + xy(16, 80) + '" data-f="0.55">' + icon('food') + '<span>Питание</span></div>'
          + '<div class="sp-rv" style="right:' + u(18) + ';top:' + u(82) + ';color:' + C[8] + '" data-p="5.0"><i>очень хорошо</i><b>8</b></div>';
        for (let i = 1; i <= 10; i++) {
          s += '<div class="sp-pl" style="' + xy(X0 + (i - 1) * ST, Y) + ';width:' + u(PW) + ';height:' + u(PH) + ';background:' + C[i] + '"' + at(0.9 + (i - 1) * 0.13) + '>' + i + '</div>';
        }
        // выбранная плашка: поверх восьмой, появляется, когда огонёк остановился
        s += '<div class="sp-pl cur" style="' + xy(X0 + 7 * ST, Y) + ';width:' + u(PW) + ';height:' + u(PH) + ';background:' + C[8] + '" data-cur="4.75">8</div>';
        // огонёк: стоит на восьмой плашке, приезжает с первой (сдвиг — в долях своей ширины, чтобы не зависеть от размера экрана)
        return s + '<div class="sp-touch" style="' + xy(X0 + 7 * ST + PW / 2 - 13, Y + PH / 2 - 13) + '" data-touch="' + (7 * ST / 26 * 100).toFixed(1) + '"></div>'
          + gem('star', 246, 44, 18, 5.6, '#FFE08A') + gem('star', 274, 54, 11, 5.9, '#FFE08A');
      },
    },
    { // 3. Неделя: кружки закрашиваются по дням, после седьмого Луня прыгает
      name: 'Неделя',
      html: () => WD.map((w, i) => '<div class="sp-wd" style="' + xy(WX(i) - 16, 34) + '" data-f="' + (0.3 + i * 0.06) + '">' + w + '</div>').join('')
        + week(74, 0.3, [[8, 6], [7, 0], [9, 8], [6, 5], [8, 7], [9, 0], [10, 9]], 1.0, 0.5, 0.22)
        + bunny(94, 114, 112, 0.5, '4.7:happy', 'hop')
        + gem('star', 150, 14, 22, 4.8, '#FFE08A'),
      // стоит, моргает, после седьмого кружка — радуется и прыгает (уши отстают), звёздочки
      l3d: (a) => [[0, 0]].concat(l3dRun(2.3, a.blink[0], a.blink[1]), l3dRun(4.7, a.act, a.n - 1)),
    },
    { // 4. День отдыха: луна, Луня спит, правая половинка — сиреневая
      name: 'День отдыха',
      html: () => '<div class="sp-moon" style="' + xy(34, 18) + '" data-rise="0.6">' + icon('moon') + '</div>'
        + bunny(12, 108, 120, 0.3, '2.5:sleep', 'sleep')
        + day(222, 118, 88, 0.5, [C[9], 3.3], [REST, 5.4])
        + chip(222, 218, 4.1, icon('moon') + 'День отдыха', 'rest')
        + arrows([arrow(246, 197, 244, 168, 0, REST, 4.7, 0.6)]),
      // моргает, глаза слипаются, клюёт носом — к 2,5 с засыпает: уши опускаются, «z z Z»
      l3d: (a) => [[0, 0]].concat(l3dRun(2.5 - a.act / L3D_FPS, 0, a.n - 1)),
    },
    { // 5. Что влияло: факторы — стрелками к кружку дня, потом он закрашивается
      name: 'Что влияло',
      html: () => day(150, 140, 84, 0.4, [C[5], 5.6], [C[3], 5.95])
        + chip(72, 40, 0.9, emo('🥱', 'Плохо спала'))
        + chip(240, 40, 2.4, emo('🤒', 'Болею'))
        + chip(150, 236, 3.9, emo('💼', 'Много работы'))
        + arrows([arrow(74, 62, 112, 110, 12, LILAC, 1.5, 0.7), arrow(238, 62, 190, 110, -12, LILAC, 3.0, 0.7), arrow(150, 214, 150, 190, 0, LILAC, 4.5, 0.6)]),
    },
    { // 6. Один день не решает: шесть зелёных кружков и один коралловый — Луня обнимает
      name: 'Один день не решает',
      html: () => week(52, 0.3, [[8, 7], [9, 8], [8, 0], [2, 1], [9, 8], [8, 9], [9, 10]], 0.9, 0.3, 0.1)
        + gem('heart', 150, 17, 22, 3.4, '#FF9EC4')
        + bunny(8, 106, 112, 0.5, '3.5:love', 'hug')
        + '<div class="sp-say" style="' + xy(128, 140) + '" data-say="4.3">Один день<br>ничего не решает</div>',
      // стоит, моргает; к коралловому кружку — улыбается и обнимает лапками, уши в стороны, покачивается
      l3d: (a) => [[0, 0]].concat(l3dRun(1.9, a.blink[0], a.blink[1]), l3dRun(3.5, a.act, a.n - 1)),
    },
  ];

  // ---------- анимация ----------
  let anims = [], moods = [], moodTimers = [];
  // frames: [[секунда, вид, плавность до следующего]]; последний кадр — конечный вид, он же ставится стилем
  function track(node, frames) {
    const last = frames[frames.length - 1], T = last[0];
    for (const k in last[1]) node.style[k] = last[1][k];
    if (still || typeof node.animate !== 'function') return;
    const kf = [];
    if (frames[0][0] > 0) kf.push(Object.assign({ offset: 0 }, frames[0][1]));
    for (const [t, p, ez] of frames) kf.push(Object.assign({ offset: Math.min(1, t / T) }, p, ez ? { easing: ez } : null));
    anims.push(node.animate(kf, { duration: T * 1000, fill: 'both' }));
  }
  const OUT = { opacity: 0, transform: 'scale(.4)' }, IN = { opacity: 1, transform: 'none' }, BOUNCE = 'cubic-bezier(.3, 1.6, .5, 1)';
  const pop = (node, t) => track(node, [[t, OUT, BOUNCE], [t + 0.45, IN]]);
  const fade = (node, t) => track(node, [[t, { opacity: 0, transform: 'translateY(28%)' }, 'ease-out'], [t + 0.5, IN]]);

  function animate(stage) {
    for (const n of $$('[data-p]', stage)) pop(n, +n.dataset.p);
    for (const n of $$('[data-f]', stage)) fade(n, +n.dataset.f);
    for (const n of $$('[data-rise]', stage)) { const t = +n.dataset.rise; track(n, [[t, { opacity: 0, transform: 'translateY(120%)' }, 'cubic-bezier(.2, .7, .3, 1)'], [t + 1.4, IN]]); }
    for (const n of $$('[data-say]', stage)) { const t = +n.dataset.say; track(n, [[t, { opacity: 0, transform: 'scale(.7)' }, BOUNCE], [t + 0.5, IN]]); }
    for (const n of $$('[data-cur]', stage)) { const t = +n.dataset.cur; track(n, [[t, { opacity: 0, transform: 'none' }, BOUNCE], [t + 0.45, { opacity: 1, transform: 'scale(1.2)' }]]); }
    for (const n of $$('[data-touch]', stage)) {
      const from = 'translateX(-' + n.dataset.touch + '%)';
      track(n, [[2.8, { opacity: 0, transform: from + ' scale(.4)' }, BOUNCE], [3.15, { opacity: 1, transform: from }, 'cubic-bezier(.45, .05, .3, 1)'],
        [4.7, { opacity: 1, transform: 'none' }, 'ease-in'], [5.1, { opacity: 0, transform: 'scale(1.5)' }]]);
    }
    // стрелки: до своей секунды скрыты совсем (иначе в Safari на месте начала видна точка), промежуток штриха длиннее линии
    for (const n of $$('[data-w]', stage)) {
      const [t, dur] = n.dataset.w.split(',').map(Number);
      if (still) continue;
      const L = n.getTotalLength();
      n.style.strokeDasharray = L + ' ' + (L + 20);
      track(n, [[t, { opacity: 0, strokeDashoffset: L }], [t + 0.01, { opacity: 1, strokeDashoffset: L }, 'cubic-bezier(.45, .05, .35, 1)'], [t + dur, { opacity: 1, strokeDashoffset: 0 }]]);
    }
    for (const n of $$('[data-h]', stage)) { const t = +n.dataset.h; track(n, [[t - 0.06, { opacity: 0 }], [t + 0.1, { opacity: 1 }]]); }
    // настроение зайчика по секундам
    for (const n of $$('[data-moods]', stage)) {
      for (const part of n.dataset.moods.split(',')) { const [t, m] = part.split(':'); moods.push({ svg: $('.bunny', n), t: +t * 1000, mood: m }); }
    }
    for (const m of moods) {
      if (still) m.svg.setAttribute('class', 'bunny ' + m.mood + ' still');
      else moodTimers.push(setTimeout(() => m.svg.setAttribute('class', 'bunny ' + m.mood), m.t));
    }
    // название и подпись
    if (!still) fade($('.sp-foot', el), 0.15); // название, подпись и полоса — одним блоком
  }

  // ---------- размер под экран ----------
  function layout() {
    if (done) return;
    const W = window.innerWidth, H = window.innerHeight, land = W > H && H < 560;
    el.classList.toggle('land', land);
    const cs = getComputedStyle(el), foot = $('.sp-foot', el);
    const freeW = W - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), freeH = H - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const gap = parseFloat(getComputedStyle($('.sp-in', el)).gap) || 0;
    const k = land ? Math.min((freeW - foot.offsetWidth - gap) / SW, freeH / SH) : Math.min(freeW / SW, (freeH - foot.offsetHeight - gap) / SH);
    el.style.setProperty('--u', Math.max(0.6, Math.min(1.9, k)).toFixed(3) + 'px');
  }
  function sky() { // звёзды — на своих местах (не случайных: кадр всегда один и тот же)
    let s = '';
    for (let i = 0; i < 18; i++) s += '<i class="star' + (i % 3 === 1 ? ' s1' : i % 3 === 2 ? ' s2' : '') + '" style="left:' + ((i * 37 + 11) % 97 + 1.5) + '%;top:' + ((i * 53 + 7) % 89 + 3) + '%;animation-delay:' + (i * 0.47 % 4).toFixed(2) + 's"></i>';
    $('.sp-sky', el).innerHTML = s;
  }

  // ---------- запуск и конец ----------
  let done = off, ready = false, can = false, after = [], scene = 0, seekAt = null;
  const t0 = Date.now();
  function finish() {
    if (done) return;
    done = true;
    window.removeEventListener('resize', layout);
    document.removeEventListener('keydown', onKey, true);
    for (const t of moodTimers) clearTimeout(t);
    el.classList.add('out');
    setTimeout(() => { el.remove(); anims = []; }, still ? 0 : 480);
    const list = after; after = [];
    for (const fn of list) { try { fn(); } catch (e) { /* не мешаем запуску */ } }
  }
  function tick() {
    if (done) return;
    const t = Date.now() - t0;
    if (ready && t >= HINT_MS && !can) { can = true; el.classList.add('can'); }
    if ((ready && t >= MS) || t >= MAX_MS) { finish(); return; }
    setTimeout(tick, 100);
  }
  // пока заставка на экране, клавиши до приложения не доходят; Enter и пробел — как касание
  function onKey(e) {
    if (done) return;
    e.stopPropagation();
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (can) finish(); }
  }
  if (off) {
    if (el) el.remove();
  } else {
    const q = (location.search.match(/[?&]scene=([1-6])\b/) || [])[1];
    const prev = store.get('splash', 0);
    if (q) scene = +q;
    else { do { scene = 1 + Math.floor(Math.random() * SCENES.length); } while (scene === prev); }
    store.set('splash', scene);
    el.dataset.scene = scene;
    if (still) el.classList.add('still');
    // с мышью и трекпадом — «Нажмите», на сенсорном экране — «Коснитесь»
    if (window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches) $('.sp-hint', el).textContent = 'Нажмите, чтобы начать';
    sky();
    $('.sp-stage', el).innerHTML = SCENES[scene - 1].html();
    layout();
    animate($('.sp-stage', el));
    // 3D-Луня: когда кадры загрузились — по расписанию сцены, на тех же часах, что и вся сцена
    const b3 = $('.sp-bun .l3d', el);
    if (b3) {
      l3dMount(b3).then((e) => {
        const im = e && $('img', e);
        if (!im || done || still || typeof im.animate !== 'function') return;
        const an = l3dAnim(e, SCENES[scene - 1].l3d(L3D[e.dataset.l3d]), MS / 1000, 'both');
        an.currentTime = Math.min(MS, Date.now() - t0);
        if (seekAt != null) { an.pause(); an.currentTime = seekAt; }
        anims.push(an);
      });
    }
    window.addEventListener('resize', layout);
    el.addEventListener('click', () => { if (can) finish(); });
    document.addEventListener('keydown', onKey, true);
    tick();
  }
  return {
    get on() { return !done; },
    get can() { return can; },
    get scene() { return scene; },
    names: SCENES.map((s) => s.name),
    ready() { ready = true; },
    after(fn) { if (done) fn(); else after.push(fn); },
    finish,
    // для проверок: остановить сцену на нужной миллисекунде
    seek(ms) {
      seekAt = ms;
      for (const t of moodTimers) clearTimeout(t);
      for (const m of moods) m.svg.setAttribute('class', 'bunny ' + (m.t <= ms ? m.mood : 'idle'));
      for (const a of el.getAnimations({ subtree: true })) { try { a.pause(); a.currentTime = ms; } catch (e) { /* уже кончилась */ } }
    },
  };
})();
window.__splash = Splash;
