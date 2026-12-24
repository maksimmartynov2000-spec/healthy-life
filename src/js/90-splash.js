// Заставка при запуске: одна из двенадцати коротких сцен о приложении. Сцена строится по шагам, как запись в тетради.
// 10 секунд (и пока приложение не загрузилось); после загрузки и не раньше 5-й секунды — «Коснитесь, чтобы начать»:
// касание сразу открывает приложение, раньше — ничего не делает. Без касания закрывается сама.
// Сцены идут вперемешку и не повторяются, пока не показаны все (bal:splash — мешок, как у фраз); ?scene=1…12 — нужная.
// При «уменьшении движения» — сразу последний кадр. После самообновления (?v=) заставки нет.
// Сцена начинается не сразу: сначала рисуется приложение и телефон собирает 3D (begin), пока на экране — небо и название.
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
  // Мелли (21-zef.js): cx — середина, ice — где лёд, h — высота рамки, mood — картинка на случай, если 3D нет.
  // Поле — во всю ширину экрана и выше сцены на 70: выезжает из-за края, спрыгивает сверху. Движения — play у сцены
  const mel = (cx, ice, h, mood) => {
    const w = h * FRAME.w / FRAME.h;
    return '<div class="sp-ice" data-zefbox><div class="sp-mel" style="left:calc(50vw + ' + u(cx - SW / 2 - w / 2) + ');top:' + u(ice + 70 - h * (1 - FRAME.g / FRAME.h)) + ';width:' + u(w) + ';height:' + u(h) + '">' + Zef.html(mood) + '</div></div>';
  };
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

  // рисунок: место и размер в единицах сцены, внутри — те же единицы
  const pic = (x, y, w, h, body, attr, cls) => '<svg class="sp-pic' + (cls ? ' ' + cls : '') + '" style="' + xy(x, y) + ';width:' + u(w) + ';height:' + u(h) + '" viewBox="0 0 ' + w + ' ' + h + '"' + (attr || '') + '>' + body + '</svg>';
  // летит вниз: t — когда, dur — сколько, dx и dy — куда (в единицах сцены)
  const drop = (x, y, s, t, dur, dx, dy, body) => pic(x, y, s, s, '<g transform="scale(' + s / 12 + ')">' + body + '</g>', ' data-drop="' + [t, dur, dx, dy].join() + '"');
  const FLAKE = '<path d="M6 1v10M1.700 3.500l8.600 5M10.300 3.500l-8.600 5" stroke="#EAF4FF" stroke-width="1.500" stroke-linecap="round" fill="none"/>';
  const snow = (list) => list.map(([x, y, s, t, dur, dx, dy]) => drop(x, y, s, t, dur, dx, dy, FLAKE)).join('');
  // ёлка в снегу: w × h, основание — внизу посередине
  const fir = (x, y, w, h, t) => pic(x - w / 2, y - h, w, h, '<g transform="scale(' + w / 80 + ' ' + h / 110 + ')"><path d="M36 96h8v14h-8z" fill="#5A4478"/>'
    + '<path d="M40 40Q50 74 78 98Q40 108 2 98Q30 74 40 40z" fill="#3E5F86"/><path d="M40 20Q48 48 70 70Q40 80 10 70Q32 48 40 20z" fill="#4A7096"/><path d="M40 2Q46 24 62 42Q40 51 18 42Q34 24 40 2z" fill="#5782A6"/>'
    + '<path d="M40 2Q44 17 52 29q-6 5-11 0q-7 7-13 2q-4 6-10 7Q34 24 40 2z" fill="#EEF3FF"/><path d="M26 47q-4 12-16 23q9 4 13-2q6 4 10-3q-7-8-7-18z" fill="#DCE6FB"/><path d="M20 77q-6 11-18 21q10 5 15-1q7 4 11-4q-8-7-8-16z" fill="#CBD8F3"/></g>', at(t, 'f'));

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
    { // 2. Шкала: десять плашек от кораллового к мятному, огонёк доезжает до 8; Мелли едет по краю карточки вместе с ним
      name: 'Шкала',
      html: () => {
        const X0 = 16, PW = 23.2, ST = 27.2, Y = 192, PH = 46;
        let s = mel(X0 + 7 * ST + PW / 2, 127, 122, 'joy') + '<div class="sp-card" style="' + xy(4, 130) + ';width:' + u(292) + ';height:' + u(126) + '" data-f="0.3"></div>'
          + '<div class="sp-rh" style="' + xy(16, 144) + '" data-f="0.55">' + icon('food') + '<span>Питание</span></div>'
          + '<div class="sp-rv" style="right:' + u(18) + ';top:' + u(146) + ';color:' + C[8] + '" data-p="5.0"><i>очень хорошо</i><b>8</b></div>';
        for (let i = 1; i <= 10; i++) {
          s += '<div class="sp-pl" style="' + xy(X0 + (i - 1) * ST, Y) + ';width:' + u(PW) + ';height:' + u(PH) + ';background:' + C[i] + '"' + at(0.9 + (i - 1) * 0.13) + '>' + i + '</div>';
        }
        // выбранная плашка: поверх восьмой, появляется, когда огонёк остановился
        s += '<div class="sp-pl cur" style="' + xy(X0 + 7 * ST, Y) + ';width:' + u(PW) + ';height:' + u(PH) + ';background:' + C[8] + '" data-cur="4.75">8</div>';
        // огонёк: стоит на восьмой плашке, приезжает с первой (сдвиг — в долях своей ширины, чтобы не зависеть от размера экрана)
        return s + '<div class="sp-touch" style="' + xy(X0 + 7 * ST + PW / 2 - 13, Y + PH / 2 - 13) + '" data-touch="' + (7 * ST / 26 * 100).toFixed(1) + '"></div>'
          + gem('star', 268, 40, 18, 5.6, '#FFE08A') + gem('star', 284, 70, 11, 5.9, '#FFE08A');
      },
      // спрыгнула на край карточки у единицы, проехала с огоньком до восьми и закружилась
      play: [[0.7, 'ride', { dist: 7 * 27.2 / (122 / FRAME.h) }], [5.3, 'spin'], [8.4, 'wave']],
    },
    { // 3. Неделя: Мелли выезжает, кружки закрашиваются по дням, после седьмого — прыжок в два оборота
      name: 'Неделя',
      html: () => WD.map((w, i) => '<div class="sp-wd" style="' + xy(WX(i) - 16, 34) + '" data-f="' + (0.3 + i * 0.06) + '">' + w + '</div>').join('')
        + week(74, 0.3, [[8, 6], [7, 0], [9, 8], [6, 5], [8, 7], [9, 0], [10, 9]], 1.0, 0.5, 0.22)
        + mel(150, 238, 158, 'joy')
        + gem('star', 150, 14, 22, 5.9, '#FFE08A'),
      roof: 2.32, // выше — уже кружки недели
      play: [[0.5, 'enter'], [4.5, 'axel'], [8.2, 'wave']],
    },
    { // 4. День отдыха: луна, Мелли зевает и засыпает, правая половинка — сиреневая
      name: 'День отдыха',
      html: () => '<div class="sp-moon" style="' + xy(34, 18) + '" data-rise="0.6">' + icon('moon') + '</div>'
        + mel(74, 240, 168, 'sleep')
        + day(222, 118, 88, 0.5, [C[9], 3.3], [REST, 5.4])
        + chip(222, 218, 4.1, icon('moon') + 'День отдыха', 'rest')
        + arrows([arrow(246, 197, 244, 168, 0, REST, 4.7, 0.6)]),
      play: [[0.4, 'enter'], [2.4, 'yawn'], [4.3, 'mood:sleep']],
    },
    { // 5. Что влияло: факторы — стрелками к кружку дня, потом он закрашивается
      name: 'Что влияло',
      html: () => day(150, 140, 84, 0.4, [C[5], 5.6], [C[3], 5.95])
        + chip(72, 40, 0.9, emo('🥱', 'Плохо спала'))
        + chip(240, 40, 2.4, emo('🤒', 'Болею'))
        + chip(150, 236, 3.9, emo('💼', 'Много работы'))
        + arrows([arrow(74, 62, 112, 110, 12, LILAC, 1.5, 0.7), arrow(238, 62, 190, 110, -12, LILAC, 3.0, 0.7), arrow(150, 214, 150, 190, 0, LILAC, 4.5, 0.6)]),
    },
    { // 6. Один день не решает: шесть зелёных кружков и один коралловый — Мелли обнимает
      name: 'Один день не решает',
      html: () => week(52, 0.3, [[8, 7], [9, 8], [8, 0], [2, 1], [9, 8], [8, 9], [9, 10]], 0.9, 0.3, 0.1)
        + gem('heart', 150, 17, 22, 3.4, '#FF9EC4')
        + mel(66, 238, 160, 'love')
        + '<div class="sp-say" style="' + xy(128, 140) + '" data-say="4.3">Один день<br>ничего не решает</div>',
      play: [[0.5, 'enter'], [3.4, 'mood:love'], [3.4, 'hug'], [7.6, 'comfort']],
    },
    { // 7. Каток: гирлянда зажигается цветами шкалы, от кораллового к мятному; Мелли танцует и замирает ласточкой
      name: 'Каток',
      html: () => {
        const wire = (k) => { const h = k < 0.5 ? k * 2 : k * 2 - 1; return [8 + k * 284, 14 + 4 * 26 * h * (1 - h)]; }; // провод висит двумя дугами
        let s = '<div class="sp-rink" style="' + xy(-6, 204) + ';width:' + u(312) + ';height:' + u(52) + '" data-f="0.3"></div>'
          + fir(38, 214, 62, 96, 0.5) + fir(268, 212, 54, 84, 0.65) + fir(226, 208, 34, 52, 0.8)
          + pic(0, 0, 300, 60, '<path d="M8 14Q79 66 150 14Q221 66 292 14" data-w="0.9,1.1"/>', '', 'sp-wire');
        for (let i = 0; i < 10; i++) { const [x, y] = wire((i + 0.5) / 10); s += '<div class="sp-lamp" style="' + xy(x - 7, y) + ';--c:' + C[i + 1] + '"' + at(+(2.2 + i * 0.36).toFixed(2)) + '></div>'; }
        return s + mel(150, 232, 158, 'joy')
          + snow([[20, 60, 11, 0.6, 6, 14, 150], [66, 40, 8, 1.8, 6.4, -12, 170], [104, 62, 12, 3.1, 6, 10, 160], [196, 58, 9, 1.1, 6.2, 12, 160], [240, 44, 12, 2.5, 6.5, -14, 170], [282, 60, 8, 0.9, 6, -8, 150], [48, 66, 9, 4.6, 6, 10, 150], [214, 62, 10, 4.9, 6, -8, 150], [92, 60, 9, 6.4, 6, -10, 160], [284, 56, 11, 6.9, 6, -10, 160], [14, 60, 10, 7.4, 6, 10, 150], [186, 60, 8, 7.9, 6, 12, 160]]);
      },
      roof: 2.28, // выше — гирлянда
      play: [[0.5, 'enter'], [2.5, 'dance'], [7, 'swan']],
    },
    { // 8. Заметка: слова пишутся в карточке, Мелли стоит на ней, читает — и бежит вместе с ней
      name: 'Заметка',
      html: () => {
        const text = 'Вышла на пробежку', T0 = 2.5, ST = 0.12;
        return mel(64, 163, 150, 'joy')
          + '<div class="sp-note" style="' + xy(4, 166) + ';width:' + u(292) + ';height:' + u(90) + '" data-f="0.3"></div>'
          + '<div class="sp-rh" style="' + xy(16, 176) + '" data-f="0.55">' + icon('note') + '<span>Заметка</span></div>'
          + '<div class="sp-txt" style="' + xy(20, 217) + '" data-p="2.1">' + [...text].map((c, i) => '<i data-ch="' + (T0 + i * ST).toFixed(2) + '">' + (c === ' ' ? '&nbsp;' : c) + '</i>').join('')
          + '<b data-pen="' + T0 + ',' + (text.length * ST).toFixed(2) + '">' + icon('pencil') + '</b></div>'
          + '<div class="sp-say" style="' + xy(140, 58) + '" data-say="5.4">Бегу рядом<br>с тобой!</div>';
      },
      roof: 2.2,
      play: [[0.5, 'enter'], [2.4, 'mood:watch'], [5.0, 'mood:joy'], [5.0, 'run'], [8.5, 'like']],
    },
    { // 9. Месяц: дни заполняются один за другим, потом выбран фактор — видно только дни, где он отмечен; потом другой
      name: 'Месяц',
      html: () => {
        const F = [8, 7, 9, 5, 8, 9, 0, 7, 9, 6, 4, 8, 9, 7, 9, 8, 8, 7, 5, 9, 10, 8, 7, 9, 9, 4, 6, 9, 8, 10, 9], P = [7, 0, 8, 4, 6, 0, 9, 7, 8, 0, 3, 7, 0, 8, 9, 0, 8, 6, 4, 0, 9, 8, 0, 7, 9, 3, 5, 0, 8, 9, 0]; // 0 в спорте — день отдыха
        const BAD = [3, 10, 18, 25], GOOD = [2, 8, 14, 20, 24, 29], FROM = 1; // где отмечены факторы; месяц начинается со вторника
        const one = (i) => { const k = i + FROM; return day(WX(k % 7), 32 + Math.floor(k / 7) * 35, 27, +(0.6 + i * 0.08).toFixed(2), [C[F[i] || 7]], [P[i] ? C[P[i]] : REST]); };
        const lay = (list, dim) => '<div class="sp-lay" data-dim="' + dim + '">' + list.map(one).join('') + '</div>';
        return WD.map((w, i) => '<div class="sp-wd" style="' + xy(WX(i) - 16, -6) + '" data-f="' + (0.2 + i * 0.05).toFixed(2) + '">' + w + '</div>').join('')
          + lay(F.map((x, i) => i).filter((i) => !BAD.includes(i) && !GOOD.includes(i)), '4.2,0') + lay(BAD, '6.2,0') + lay(GOOD, '4.2,0,6.2,1')
          + '<div class="sp-at" style="' + xy(150, 232) + '"><div class="sp-chip pick" data-show="3.7,5.8">' + emo('🥱', 'Плохо спала') + '</div></div>'
          + chip(150, 232, 6.05, emo('😴', 'Хороший сон'), 'pick');
      },
    },
    { // 10. Какао вечером: за окном луна и снег, Мелли пьёт какао
      name: 'Какао вечером',
      html: () => '<div class="sp-win" style="' + xy(160, 4) + ';width:' + u(116) + ';height:' + u(128) + '" data-f="0.3">'
          + '<div class="sp-moon" style="' + xy(62, 14) + '" data-rise="0.9">' + icon('moon') + '</div>'
          + pic(0, 78, 116, 50, '<path d="M0 26Q30 6 62 20T116 12V50H0z" fill="#5E50A0"/><path d="M0 36Q34 22 70 34T116 28V50H0z" fill="#8C7CCB"/>')
          + fir(22, 112, 20, 32, 0.5) + fir(40, 114, 15, 24, 0.6)
          + snow([[8, -12, 10, 1.4, 4.2, 10, 150], [34, -12, 8, 2.3, 4.6, -8, 150], [56, -12, 11, 3.2, 4.3, 8, 150], [84, -12, 9, 1.9, 4.8, -10, 150], [96, -12, 10, 4.2, 4.4, -8, 150], [20, -12, 9, 4.9, 4.4, 8, 150], [70, -12, 8, 5.6, 4.2, 6, 150], [6, -12, 10, 6.4, 4.4, 10, 150], [90, -12, 9, 7, 4.4, -8, 150], [40, -12, 11, 7.6, 4.4, 8, 150], [60, -12, 8, 8.2, 4.4, -6, 150]])
          + '<i class="v"></i><i class="h"></i></div>'
        + '<div class="sp-sill" style="' + xy(150, 132) + ';width:' + u(136) + ';height:' + u(9) + '" data-f="0.45"></div>'
        + '<div class="sp-glow" style="' + xy(236, 82) + ';width:' + u(56) + ';height:' + u(56) + '" data-f="1.9"></div>'
        + pic(255, 104, 18, 28, '<rect x="3" y="12" width="12" height="16" rx="3" fill="#F3ECFF"/><path d="M9 1q5 5 0 10q-5-5 0-10z" fill="#FFD27A"/>', at(1.7))
        + mel(66, 238, 160, 'love')
        + '<div class="sp-say" style="' + xy(128, 166) + '" data-say="4.9">Побыть с собой —<br>важное дело</div>',
      play: [[0.5, 'enter'], [2.4, 'cocoa'], [7.5, 'mood:love'], [7.5, 'aww']],
    },
    { // 11. Дышим вместе: круги растут на вдохе и сжимаются на выдохе — вместе с Мелли
      name: 'Дышим вместе',
      html: () => [108, 88, 68].map((R, i) => '<div class="sp-air" style="' + xy(150 - R, 140 - R) + ';width:' + u(R * 2) + ';height:' + u(R * 2) + '" data-p="' + (0.4 + i * 0.5) + '"><i data-air="' + (i * 0.07).toFixed(2) + '"></i></div>').join('')
        + '<div class="sp-word" style="' + xy(0, -6) + '" data-show="2.5,3.95,5.9,7.35">вдох</div><div class="sp-word" style="' + xy(0, -6) + '" data-show="4.2,5.6,7.6,8.7">выдох</div><div class="sp-word" style="' + xy(0, -6) + '" data-show="9">вот так</div>'
        + mel(150, 216, 140, 'love')
        + gem('heart', 34, 60, 18, 4.3, '#FF9EC4') + gem('heart', 268, 88, 14, 5.6, '#FF9EC4') + gem('star', 262, 214, 14, 3.2, '#FFE08A') + gem('star', 30, 196, 17, 6.0, '#FFE08A'),
      roof: 2.2,
      play: [[0.4, 'enter'], [2.4, 'breathe']],
    },
    { // 12. Круглый год: одно и то же дерево цветёт, зеленеет, желтеет и стоит в снегу и огоньках
      name: 'Круглый год',
      html: () => {
        const CROWN = 'M62 6C84 0 108 14 110 36C128 44 130 74 114 86C108 106 82 112 64 102C46 112 20 106 14 86C-2 74 0 44 18 36C20 14 42 0 62 6z';
        // крона: светлая сверху слева, тёмная снизу, внутри — мягкие комки листвы
        const crown = (t, hi, mid, lo, dots) => pic(158, 34, 128, 112, '<defs><radialGradient id="spc' + t * 10 + '" cx=".36" cy=".22" r=".9"><stop offset="0" stop-color="' + hi + '"/><stop offset=".5" stop-color="' + mid + '"/><stop offset="1" stop-color="' + lo + '"/></radialGradient></defs>'
          + '<path d="' + CROWN + '" fill="url(#spc' + t * 10 + ')"/>' + [[44, 30, 24], [84, 38, 23], [34, 66, 22], [74, 74, 25], [100, 68, 17]].map(([x, y, R]) => '<path d="M' + (x - R) + ' ' + (y + 5) + 'A' + R + ' ' + R + ' 0 0 1 ' + (x + R) + ' ' + (y + 3) + 'Q' + x + ' ' + (y - R * 0.5) + ' ' + (x - R) + ' ' + (y + 5) + 'z" fill="' + hi + '" opacity=".5"/>').join('') + dots, at(t));
        const many = (f) => [[30, 40], [58, 24], [90, 34], [104, 62], [76, 58], [44, 66], [24, 84], [64, 90], [94, 84]].map(([x, y], i) => f(x, y, i)).join('');
        const petal = '<ellipse cx="6" cy="6" rx="5" ry="3" transform="rotate(30 6 6)" fill="#FFB3D1"/>', leaf = (c) => '<path d="M1 11Q0 2 11 1Q11 11 1 11z" fill="' + c + '"/>';
        return '<div class="sp-rink" style="' + xy(-6, 216) + ';width:' + u(312) + ';height:' + u(42) + '" data-f="0.2"></div>'
          + pic(192, 112, 60, 126, '<path d="M12 124Q22 116 23 84Q24 50 14 14L27 32Q31 20 44 8Q37 40 38 84Q39 116 50 124Q31 129 12 124z" fill="#7D5C98"/><path d="M29 34Q38 24 44 8Q37 40 38 84Q39 116 50 124Q40 127 32 126Q35 80 29 34z" fill="#5C4279"/>', at(0.3, 'f'))
          + crown(0.8, '#C4EAB0', '#8FCB8A', '#5FA77C', many((x, y) => '<g fill="#FFC2DA"><circle cx="' + x + '" cy="' + (y - 5) + '" r="4.500"/><circle cx="' + (x + 5) + '" cy="' + (y - 1) + '" r="4.500"/><circle cx="' + (x + 3) + '" cy="' + (y + 5) + '" r="4.500"/><circle cx="' + (x - 3) + '" cy="' + (y + 5) + '" r="4.500"/><circle cx="' + (x - 5) + '" cy="' + (y - 1) + '" r="4.500"/></g><circle cx="' + x + '" cy="' + y + '" r="3" fill="#FFE59A"/>'))
          + crown(2.3, '#8EDB9C', '#4FAE78', '#2F8468', many((x, y) => '<circle cx="' + x + '" cy="' + y + '" r="5.500" fill="#FF7B6B"/><circle cx="' + (x - 1.7) + '" cy="' + (y - 1.8) + '" r="1.600" fill="#FFD0C4"/>'))
          + crown(3.8, '#FFD27A', '#F2A154', '#CF6B4C', many((x, y, i) => '<path d="M' + (x - 6) + ' ' + (y + 6) + 'q-1-11 12-12q0 12-12 12z" fill="' + (i % 2 ? '#E8694F' : '#FFD27A') + '"/>'))
          + crown(5.3, '#FFFFFF', '#D5DFF8', '#9AA6DA', many((x, y, i) => '<circle cx="' + x + '" cy="' + y + '" r="9" fill="' + C[1 + i] + '" opacity=".28"/><circle cx="' + x + '" cy="' + y + '" r="5" fill="' + C[1 + i] + '"/>'))
          + gem('star', 222, 30, 32, 5.9, '#FFE08A')
          + [[172, 1.2, -10], [206, 1.5, 12], [248, 1.35, -8], [270, 1.7, 8]].map(([x, t, dx]) => drop(x, 120, 11, t, 2.2, dx, 100, petal)).join('')
          + [[168, 4.1, -12, '#E8694F'], [204, 4.4, 10, '#FFD27A'], [244, 4.2, -10, '#F2A154'], [268, 4.6, 12, '#E8694F']].map(([x, t, dx, c]) => drop(x, 120, 12, t, 2.3, dx, 100, leaf(c))).join('')
          + mel(72, 240, 150, 'joy')
          + '<div class="sp-say dn" style="' + xy(12, 36) + '" data-say="6.0">Рядом<br>круглый год</div>'
          + snow([[150, 30, 10, 5.5, 4.6, -10, 180], [180, 10, 8, 6.2, 4.6, 10, 200], [262, 10, 10, 5.7, 4.6, -10, 200], [286, 40, 8, 6.6, 4.8, -8, 170], [146, 60, 9, 7.2, 5, 8, 170], [170, 20, 10, 7.8, 5, -10, 190], [276, 20, 9, 8.2, 5, 8, 190]]);
      },
      roof: 2.05, // выше — облачко
      play: [[0.5, 'enter'], [2.6, 'hop'], [5.2, 'snow']],
    },
  ];

  // ---------- анимация ----------
  let anims = [];
  // frames: [[секунда, вид, плавность до следующего]]; последний кадр — конечный вид, он же ставится стилем
  function track(node, frames) {
    const last = frames[frames.length - 1], T = last[0];
    for (const k in last[1]) node.style[k] = last[1][k];
    if (still || typeof node.animate !== 'function') return;
    const kf = [];
    if (frames[0][0] > 0) kf.push(Object.assign({ offset: 0 }, frames[0][1]));
    for (const [t, p, ez] of frames) kf.push(Object.assign({ offset: Math.min(1, t / T) }, p, ez ? { easing: ez } : null));
    const a = node.animate(kf, { duration: T * 1000, fill: 'both' });
    a.pause(); // все пойдут вместе, когда сцена начнётся
    anims.push(a);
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
    // летит вниз и тает
    for (const n of $$('[data-drop]', stage)) {
      const [t, dur, dx, dy] = n.dataset.drop.split(',').map(Number), w = parseFloat(n.getAttribute('viewBox').split(' ')[2]);
      const go = (k, a) => 'translate(' + (dx / w * k * 100).toFixed(0) + '%, ' + (dy / w * k * 100).toFixed(0) + '%) rotate(' + a + 'deg)';
      track(n, [[t, { opacity: 0, transform: go(0, 0) }], [t + dur * 0.12, { opacity: 1, transform: go(0.12, 20) }], [t + dur * 0.8, { opacity: 1, transform: go(0.8, 130) }], [t + dur, { opacity: 0, transform: go(1, 160) }]]);
    }
    // слово: появилось, погасло, снова появилось…; секунды по очереди, последнее без пары — остаётся
    for (const n of $$('[data-show]', stage)) {
      const L = n.dataset.show.split(',').map(Number), fr = [];
      L.forEach((t, i) => { const on = i % 2 === 0; fr.push([t, { opacity: on ? 0 : 1 }, 'ease-out'], [t + 0.3, { opacity: on ? 1 : 0 }]); });
      track(n, fr);
    }
    for (const n of $$('[data-dim]', stage)) { // слой гаснет (0) и снова загорается (1): секунда, что сделать, …
      const L = n.dataset.dim.split(',').map(Number), fr = [];
      for (let i = 0, o = 1; i < L.length; i += 2) { const to = L[i + 1] ? 1 : 0.16; fr.push([L[i], { opacity: o }, 'ease-in-out'], [L[i] + 0.6, { opacity: to }]); o = to; }
      track(n, fr);
    }
    for (const n of $$('[data-ch]', stage)) { const t = +n.dataset.ch; track(n, [[t, { opacity: 0 }], [t + 0.08, { opacity: 1 }]]); }
    for (const n of $$('[data-pen]', stage)) { const [t, dur] = n.dataset.pen.split(',').map(Number); track(n, [[t, { opacity: 1, transform: 'translateX(-100%)' }], [t + dur, { opacity: 1, transform: 'none' }], [t + dur + 0.3, { opacity: 1, transform: 'none' }], [t + dur + 0.6, { opacity: 0, transform: 'none' }]]); }
    for (const n of $$('[data-air]', stage)) { // вдох и выдох — как у движения breathe, которое начинается на 2,4-й секунде
      const d = +n.dataset.air, lo = { transform: 'scale(.62)' }, hi = { transform: 'scale(1)' }, ez = 'cubic-bezier(.4, 0, .6, 1)';
      track(n, [[2.5 + d, lo, ez], [3.95 + d, hi], [4.2 + d, hi, ez], [5.6 + d, lo], [5.9 + d, lo, ez], [7.35 + d, hi], [7.6 + d, hi, ez], [9 + d, lo]]);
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
  let done = off, ready = false, can = false, after = [], scene = 0, ice = null; // ice — поле Мелли, пока она на заставке
  const L0 = Date.now(), WARM_MS = 1800; // L0 — страница открылась; дольше WARM_MS начала сцены не ждём
  let t0 = 0; // когда началась сцена (performance.now)
  function begin() {
    if (t0 || done) return;
    t0 = performance.now();
    el.classList.add('go');
    for (const a of anims) a.play();
    if (ice) {
      Zef.begin(t0);
      const fb = () => { if (ice && !ice.classList.contains('live')) ice.classList.add('fb'); };
      if (Zef.dead) fb(); else setTimeout(fb, 2000); // нет 3D или телефон долго собирает — картинка
    }
  }
  // приложение нарисовано, 3D собрано и кадры пошли ровно — начинаем
  let pl = 0, was = 0, even = 0;
  function warm(now) {
    if (t0 || done) return;
    even = pl && evenFrame(now - pl, was) ? even + 1 : 0;
    was = pl ? now - pl : 0; pl = now;
    if ((ready && even >= 2 && (Zef.dead || (ice ? Zef.steady : Zef.hot || !Zef.at))) || Date.now() - L0 > WARM_MS) begin();
    else requestAnimationFrame(warm);
  }
  function finish() {
    if (done) return;
    done = true;
    window.removeEventListener('resize', layout);
    document.removeEventListener('keydown', onKey, true);
    el.classList.add('out');
    setTimeout(() => { if (ice) Zef.drop($('.zef', ice)); ice = null; el.remove(); anims = []; }, still ? 0 : 480);
    const list = after; after = [];
    for (const fn of list) { try { fn(); } catch (e) { /* не мешаем запуску */ } }
  }
  function tick() {
    if (done) return;
    const t = t0 ? performance.now() - t0 : 0;
    if (ready && t >= HINT_MS && !can) { can = true; el.classList.add('can'); }
    if ((ready && t >= MS) || Date.now() - L0 >= MAX_MS) { finish(); return; }
    setTimeout(tick, 100);
  }
  // пока заставка на экране, клавиши до приложения не доходят; Enter и пробел — как касание
  function onKey(e) {
    if (done) return;
    e.stopPropagation();
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (can) finish(); }
  }
  // время Мелли — то же, что у сцены
  function melStart() {
    const S = SCENES[scene - 1];
    if (!Zef.mount($('.zef', ice), { mood: 'idle', idle: false, wait: true, hide: true, roof: S.roof })) return false;
    Zef.script(S.play);
    return true;
  }
  if (off) {
    if (el) el.remove();
  } else {
    const q = +(location.search.match(/[?&]scene=(\d+)\b/) || [])[1], was = store.get('splash', 0);
    const bag = was && typeof was === 'object' ? was : { left: [], last: +was - 1 }; // до версии 12 здесь лежал номер прошлой сцены
    if (q >= 1 && q <= SCENES.length) { scene = q; bag.last = q - 1; bag.left = (Array.isArray(bag.left) ? bag.left : []).filter((i) => i !== q - 1); } else scene = Core.draw(bag, SCENES.length) + 1;
    store.set('splash', bag);
    el.dataset.scene = scene;
    if (still) el.classList.add('still');
    // с мышью и трекпадом — «Нажмите», на сенсорном экране — «Коснитесь»
    if (window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches) $('.sp-hint', el).textContent = 'Нажмите, чтобы начать';
    sky();
    $('.sp-stage', el).innerHTML = SCENES[scene - 1].html();
    layout();
    animate($('.sp-stage', el));
    ice = $('.sp-ice', el);
    if (ice) melStart();
    if (still) begin(); else requestAnimationFrame(warm);
    window.addEventListener('resize', layout);
    el.addEventListener('click', () => { if (can) finish(); });
    document.addEventListener('keydown', onKey, true);
    tick();
  }
  return {
    get on() { return !done; },
    get can() { return can; },
    get scene() { return scene; },
    get pet() { return !!ice; },
    get t0() { return t0; },
    names: SCENES.map((s) => s.name),
    ready() { ready = true; },
    after(fn) { if (done) fn(); else after.push(fn); },
    finish,
    // для проверок: остановить сцену на нужной миллисекунде
    seek(ms) {
      begin();
      if (ice && !still) {
        if (Zef.stats().T > ms / 1000 || !Zef.held) melStart();
        Zef.seek(ms / 1000);
      }
      for (const a of el.getAnimations({ subtree: true })) { try { a.pause(); a.currentTime = ms; } catch (e) { /* уже кончилась */ } }
    },
  };
})();
window.__splash = Splash;
