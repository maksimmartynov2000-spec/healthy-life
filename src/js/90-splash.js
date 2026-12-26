// Заставка при запуске: одна из двенадцати коротких сцен о приложении. Сцена строится по шагам, как запись в тетради.
// 10 секунд (и пока приложение не загрузилось); после загрузки и не раньше 5-й секунды — «Коснитесь, чтобы начать»:
// касание сразу открывает приложение, раньше — ничего не делает. Без касания закрывается сама.
// Сцены идут вперемешку и не повторяются, пока не показаны все (bal:splash — мешок, как у фраз); ?scene=1…12 — нужная.
// При «уменьшении движения» — сразу последний кадр. После самообновления (?v=) заставки нет.
// Сцена начинается не сразу: сначала рисуется приложение (begin), пока на экране — небо и название.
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
  // знак дня в выбранном виде (21-mark): l — питание, r — спорт; [цвет, когда раскрасить] или несколько таких подряд: цвет сменяется
  const sv = (k, c) => '<svg viewBox="0 0 100 100">' + Mark.part(k, c) + '</svg>';
  const paint = (k, x) => (!x ? '' : (Array.isArray(x[0]) ? x : [x]).map(([c, t], i) => '<b' + at(t, i ? 'ch' : 'p') + '>' + sv(k, c) + '</b>').join(''));
  const day = (cx, cy, d, t, l, r) => '<div class="sp-day" style="' + xy(cx - d / 2, cy - d / 2) + ';--d:' + u(d) + '"' + at(t) + '>'
    + '<i>' + sv('l', '') + paint('l', l) + '</i><i>' + sv('r', '') + paint('r', r) + '</i></div>';
  // слой, который движется целиком: attr — data-beat (подпрыгнул), data-air (дышит), data-hug (придвинулся); (x, y) — вокруг какой точки
  const lay = (x, y, attr, html) => '<div class="sp-lay" style="transform-origin:' + u(x) + ' ' + u(y) + '" ' + attr + '>' + html + '</div>';
  // слова сцены: y — верх строки, t — когда появиться
  const words = (y, t, html) => '<div class="sp-word big" style="' + xy(0, y) + '" data-say="' + t + '">' + html + '</div>';
  // плашка: середина в точке (cx, cy)
  const chip = (cx, cy, t, html, cls) => '<div class="sp-at" style="' + xy(cx, cy) + '"><div class="sp-chip' + (cls ? ' ' + cls : '') + '"' + at(t) + '>' + html + '</div></div>';
  const emo = (e, name) => '<span class="emo">' + e + '</span>' + name;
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
  const WX = (i) => 27 + i * 41; // семь столбиков недели

  // рисунок: место и размер в единицах сцены, внутри — те же единицы
  const pic = (x, y, w, h, body, attr, cls) => '<svg class="sp-pic' + (cls ? ' ' + cls : '') + '" style="' + xy(x, y) + ';width:' + u(w) + ';height:' + u(h) + '" viewBox="0 0 ' + w + ' ' + h + '"' + (attr || '') + '>' + body + '</svg>';
  // летит вниз: t — когда, dur — сколько, dx и dy — куда (в единицах сцены)
  const drop = (x, y, s, t, dur, dx, dy, body) => pic(x, y, s, s, '<g transform="scale(' + s / 12 + ')">' + body + '</g>', ' data-drop="' + [t, dur, dx, dy].join() + '"');
  const FLAKE = '<path d="M6 1v10M1.700 3.500l8.600 5M10.300 3.500l-8.600 5" stroke="#EAF4FF" stroke-width="1.500" stroke-linecap="round" fill="none"/>';
  const snow = (list) => list.map(([x, y, s, t, dur, dx, dy]) => drop(x, y, s, t, dur, dx, dy, FLAKE)).join('');
  // облако: медленно плывёт вбок на dx единиц
  const cloud = (x, y, w, t, dx, o) => '<div class="sp-lay" data-sway="' + dx + '">' + pic(x, y, w, w * 0.41, '<path transform="scale(' + w / 64 + ')" fill="#CDBEF5" fill-opacity="' + (o || 0.3) + '" d="M14 25a10 10 0 0 1-1-19.900A15 15 0 0 1 41 6a10 10 0 0 1 10 5 7.200 7.200 0 0 1 1 14z"/>', at(t, 'f')) + '</div>';
  // ёлка в снегу: w × h, основание — внизу посередине
  const fir = (x, y, w, h, t) => pic(x - w / 2, y - h, w, h, '<g transform="scale(' + w / 80 + ' ' + h / 110 + ')"><path d="M36 96h8v14h-8z" fill="#5A4478"/>'
    + '<path d="M40 40Q50 74 78 98Q40 108 2 98Q30 74 40 40z" fill="#3E5F86"/><path d="M40 20Q48 48 70 70Q40 80 10 70Q32 48 40 20z" fill="#4A7096"/><path d="M40 2Q46 24 62 42Q40 51 18 42Q34 24 40 2z" fill="#5782A6"/>'
    + '<path d="M40 2Q44 17 52 29q-6 5-11 0q-7 7-13 2q-4 6-10 7Q34 24 40 2z" fill="#EEF3FF"/><path d="M26 47q-4 12-16 23q9 4 13-2q6 4 10-3q-7-8-7-18z" fill="#DCE6FB"/><path d="M20 77q-6 11-18 21q10 5 15-1q7 4 11-4q-8-7-8-16z" fill="#CBD8F3"/></g>', at(t, 'f'));

  // ---------- сцены ----------
  const SCENES = [
    { // 1. Питание и спорт: от плашек с оценками — стрелки к знаку дня, и его части по очереди берут их цвет
      name: 'Питание и спорт',
      html: () => day(150, 170, 112, 0.4, [C[8], 2.5], [C[6], 4.7])
        + chip(76, 42, 1.0, icon('food') + 'Питание<b class="n" style="background:' + C[8] + '">8</b>')
        + chip(224, 42, 3.2, icon('sport') + 'Спорт<b class="n" style="background:' + C[6] + '">6</b>')
        + arrows([arrow(70, 66, 114, 122, 16, C[8], 1.6, 0.8), arrow(230, 66, 186, 122, -16, C[6], 3.8, 0.8)])
        + gem('star', 52, 176, 20, 5.4, '#FFE08A') + gem('star', 250, 150, 15, 5.7, '#FFE08A') + gem('star', 242, 222, 11, 6.0, '#FFE08A'),
    },
    { // 2. Шкала: огонёк идёт по плашкам от кораллового к мятному, и знак дня на каждой берёт её цвет
      name: 'Шкала',
      html: () => {
        const X0 = 16, PW = 23.2, ST = 27.2, Y = 192, PH = 46;
        const PASS = [3.15, 3.5, 3.62, 3.72, 3.82, 3.93, 4.11, 4.6]; // на какой секунде огонёк на каждой плашке
        let s = lay(150, 60, 'data-beat="4.8"', day(150, 60, 108, 0.35, PASS.map((t, i) => [C[i + 1], t]), [C[7], 1.6]))
          + '<div class="sp-card" style="' + xy(4, 130) + ';width:' + u(292) + ';height:' + u(126) + '" data-f="0.3"></div>'
          + '<div class="sp-rh" style="' + xy(16, 144) + '" data-f="0.55">' + icon('food') + '<span>Питание</span></div>'
          + '<div class="sp-rv" style="right:' + u(18) + ';top:' + u(146) + ';color:' + C[8] + '" data-p="5.0"><i>очень хорошо</i><b>8</b></div>';
        for (let i = 1; i <= 10; i++) {
          s += '<div class="sp-pl" style="' + xy(X0 + (i - 1) * ST, Y) + ';width:' + u(PW) + ';height:' + u(PH) + ';background:' + C[i] + '"' + at(0.9 + (i - 1) * 0.13) + '>' + i + '</div>';
        }
        // выбранная плашка: поверх восьмой, появляется, когда огонёк остановился
        s += '<div class="sp-pl cur" style="' + xy(X0 + 7 * ST, Y) + ';width:' + u(PW) + ';height:' + u(PH) + ';background:' + C[8] + '" data-cur="4.75">8</div>';
        // огонёк: стоит на восьмой плашке, приезжает с первой (сдвиг — в долях своей ширины, чтобы не зависеть от размера экрана)
        return s + '<div class="sp-touch" style="' + xy(X0 + 7 * ST + PW / 2 - 13, Y + PH / 2 - 13) + '" data-touch="' + (7 * ST / 26 * 100).toFixed(1) + '"></div>'
          + gem('star', 52, 38, 20, 5.3, '#FFE08A') + gem('star', 246, 30, 24, 5.6, '#FFE08A') + gem('star', 34, 88, 12, 5.9, '#FFE08A') + gem('star', 266, 84, 15, 6.2, '#FFE08A');
      },
    },
    { // 3. Неделя: дни встают дугой и закрашиваются один за другим; после седьмого посередине загорается звезда
      name: 'Неделя',
      html: () => {
        const D = [[8, 6], [7, 0], [9, 8], [6, 5], [8, 7], [9, 0], [10, 9]], T = (i) => 1.0 + i * 0.62;
        return WD.map((w, i) => {
          const a = i * Math.PI / 6, x = 150 - 121 * Math.cos(a), y = 190 - 144 * Math.sin(a);
          return lay(x, y, 'data-beat="' + (6.6 + i * 0.09).toFixed(2) + '"', day(x, y, 46, 0.3 + i * 0.08, [C[D[i][0]], T(i)], [D[i][1] ? C[D[i][1]] : REST, T(i) + 0.26])
            + '<div class="sp-wd" style="' + xy(x - 16, y + 26) + '" data-f="' + (0.35 + i * 0.08).toFixed(2) + '">' + w + '</div>');
        }).join('')
          + '<div class="sp-glow" style="' + xy(80, 98) + ';width:' + u(140) + ';height:' + u(140) + '" data-p="5.7"></div>'
          + lay(150, 168, 'data-beat="7.3"', gem('star', 150, 168, 84, 5.6, '#FFE08A'))
          + gem('star', 104, 132, 14, 6.2, '#FFE08A') + gem('star', 198, 138, 18, 6.4, '#FFE08A') + gem('star', 112, 208, 12, 6.7, '#FFE08A') + gem('star', 192, 204, 10, 6.9, '#FFE08A');
      },
    },
    { // 4. День отдыха: луна, облака, от плашки «День отдыха» стрелка — внутри знак становится сиреневым и засыпает
      name: 'День отдыха',
      html: () => '<div class="sp-moon" style="' + xy(18, 8) + ';width:' + u(64) + ';height:' + u(64) + '" data-rise="0.5">' + icon('moon') + '</div>'
        + cloud(4, 74, 74, 0.9, 26) + cloud(214, 10, 60, 1.2, 20) + cloud(238, 178, 52, 1.5, -26, 0.2)
        + lay(150, 122, 'data-nap="6"', day(150, 122, 124, 0.5, [C[9], 2.2], [REST, 5.0]))
        + chip(150, 236, 3.4, icon('moon') + 'День отдыха', 'rest')
        + arrows([arrow(196, 212, 190, 178, 8, REST, 4.2, 0.6)])
        + gem('star', 96, 26, 13, 1.7, '#FFE08A') + gem('star', 196, 36, 17, 2.6, '#FFE08A') + gem('star', 52, 156, 15, 3.0, '#FFE08A') + gem('star', 262, 96, 12, 5.6, '#FFE08A') + gem('star', 34, 212, 11, 6.0, '#FFE08A') + gem('star', 270, 226, 14, 6.4, '#FFE08A'),
    },
    { // 5. Что влияло: факторы — стрелками к знаку дня, потом он раскрашивается
      name: 'Что влияло',
      html: () => day(150, 140, 84, 0.4, [C[5], 5.6], [C[3], 5.95])
        + chip(72, 40, 0.9, emo('🥱', 'Плохо спала'))
        + chip(240, 40, 2.4, emo('🤒', 'Болею'))
        + chip(150, 236, 3.9, emo('💼', 'Много работы'))
        + arrows([arrow(74, 62, 112, 110, 12, LILAC, 1.5, 0.7), arrow(238, 62, 190, 110, -12, LILAC, 3.0, 0.7), arrow(150, 214, 150, 190, 0, LILAC, 4.5, 0.6)]),
    },
    { // 6. Один день не решает: шесть зелёных дней придвигаются к одному коралловому, над ним — сердечко
      name: 'Один день не решает',
      html: () => [[8, 7], [9, 8], [8, 0], [2, 1], [9, 8], [8, 9], [9, 10]].map(([f, p], i) => lay(150, 98, 'data-hug="4.0,' + (3 - i) * 7 + '"',
        day(150 + (i - 3) * 43, 98, 35, 0.3 + i * 0.06, [C[f], 0.9 + i * 0.3], [p ? C[p] : REST, 1.0 + i * 0.3]))).join('')
        + lay(150, 50, 'data-beat="6.2,7.6"', gem('heart', 150, 50, 36, 4.6, '#FF9EC4'))
        + words(152, 5.1, 'Один день<br>ничего не решает')
        + gem('heart', 108, 40, 14, 5.6, '#FF9EC4') + gem('heart', 194, 34, 17, 5.9, '#FF9EC4'),
    },
    { // 7. Созвездие: звёзды цветами дней загораются одна за другой, между ними рисуются линии — получается сердечко
      name: 'Созвездие',
      html: () => {
        const P = [[150, 71], [173, 38], [211, 27], [245, 51], [249, 93], [226, 134], [189, 176], [150, 222], [111, 176], [74, 134], [51, 93], [55, 51], [89, 27], [127, 38]];
        const DAY = [8, 9, 7, 0, 8, 6, 9, 10, 8, 0, 5, 9, 8, 7], N = P.length, T = (i) => 0.6 + i * 0.44, f = (n) => n.toFixed(1);
        const line = P.map(([x, y], i) => { // от звезды к звезде, не касаясь их
          const [x2, y2] = P[(i + 1) % N], L = Math.hypot(x2 - x, y2 - y), k = 12 / L;
          return '<path d="M' + f(x + (x2 - x) * k) + ' ' + f(y + (y2 - y) * k) + 'L' + f(x2 - (x2 - x) * k) + ' ' + f(y2 - (y2 - y) * k) + '" data-w="' + f(T(i) + 0.3) + ',0.4"/>';
        });
        return lay(150, 130, 'data-beat="7.9,8.8"', pic(20, 0, 260, 260, '<path d="M' + P.map(([x, y]) => (x - 20) + ' ' + y).join('L') + 'z" fill="#FF9EC4" fill-opacity=".16" stroke="#FF9EC4" stroke-opacity=".16" stroke-width="16" stroke-linejoin="round"/>', at(7.5, 'on'))
          + '<svg class="sp-arr thin" viewBox="0 0 ' + SW + ' ' + SH + '">' + line.join('') + '</svg>'
          + P.map(([x, y], i) => '<div class="sp-star" style="' + xy(x - 14, y - 14) + ';--c:' + (DAY[i] ? C[DAY[i]] : REST) + '"' + at(+T(i).toFixed(2)) + '>' + gem('star', 14, 14, i % 7 === 0 ? 30 : 24, null, 'var(--c)') + '</div>').join(''));
      },
    },
    { // 8. Заметка: слова пишутся в карточке, а на картинке над ней в это же время встаёт солнце и по холмам бежит дорожка
      name: 'Заметка',
      html: () => {
        const text = 'Вышла на пробежку', T0 = 2.5, ST = 0.12;
        return '<div class="sp-land" style="' + xy(4, 0) + ';width:' + u(292) + ';height:' + u(154) + '" data-f="0.25">'
          + '<div class="sp-sun" style="' + xy(78, 40) + ';width:' + u(52) + ';height:' + u(52) + '" data-rise="1.0"></div>'
          + pic(0, 60, 292, 94, '<path d="M0 34Q48 4 104 24T206 14 292 26V94H0z" fill="#7C4F9F"/><path d="M0 54Q66 26 138 42T292 38V94H0z" fill="#5E3F93"/><path d="M0 74Q92 50 176 66T292 60V94H0z" fill="#46327F"/>')
          + '<svg class="sp-road" viewBox="0 0 292 154"><path stroke-width="9" d="M26 164C70 136 168 152 178 133" data-w="' + T0 + ',0.95"/><path stroke-width="6" d="M178 133C184 118 116 120 130 108" data-w="' + (T0 + 0.9) + ',0.6"/><path stroke-width="4" d="M130 108C140 99 186 101 178 92" data-w="' + (T0 + 1.45) + ',0.4"/><path stroke-width="2.600" d="M178 92C172 86 156 87 160 82" data-w="' + (T0 + 1.8) + ',0.3"/></svg>'
          + fir(38, 128, 30, 46, 0.7) + fir(62, 134, 22, 34, 0.85) + fir(236, 128, 24, 38, 0.95) + fir(266, 136, 32, 50, 1.1)
          + pic(176, 26, 34, 14, '<path d="M1 7q4-6 8 0 4-6 8 0M19 11q3-5 6.500 0 3-5 6.500 0" fill="none" stroke="#FFE9D2" stroke-width="1.800" stroke-linecap="round"/>', at(3.6, 'f')) + '</div>'
          + lay(246, 40, 'data-beat="6.2"', day(246, 40, 54, 4.7, [C[7], 5.1], [C[8], 5.6]))
          + '<div class="sp-note" style="' + xy(4, 166) + ';width:' + u(292) + ';height:' + u(90) + '" data-f="0.3"></div>'
          + '<div class="sp-rh" style="' + xy(16, 176) + '" data-f="0.55">' + icon('note') + '<span>Заметка</span></div>'
          + '<div class="sp-txt" style="' + xy(20, 217) + '" data-p="2.1">' + [...text].map((c, i) => '<i data-ch="' + (T0 + i * ST).toFixed(2) + '">' + (c === ' ' ? '&nbsp;' : c) + '</i>').join('')
          + '<b data-pen="' + T0 + ',' + (text.length * ST).toFixed(2) + '">' + icon('pencil') + '</b></div>';
      },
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
    { // 10. Какао вечером: за окном луна и снег, на подоконнике — кружка какао и свеча
      name: 'Какао вечером',
      html: () => '<div class="sp-win" style="' + xy(54, 0) + ';width:' + u(192) + ';height:' + u(136) + '" data-f="0.3">'
          + '<div class="sp-moon" style="' + xy(116, 14) + '" data-rise="0.9">' + icon('moon') + '</div>'
          + pic(0, 84, 192, 52, '<path d="M0 28Q50 4 104 22T192 12V52H0z" fill="#5E50A0"/><path d="M0 40Q56 22 116 36T192 28V52H0z" fill="#8C7CCB"/>')
          + fir(150, 122, 26, 42, 0.5) + fir(172, 126, 19, 30, 0.6) + fir(74, 116, 18, 28, 0.7)
          + snow([[8, -12, 10, 1.4, 4.2, 10, 160], [38, -12, 8, 2.3, 4.6, -8, 160], [66, -12, 11, 3.2, 4.3, 8, 160], [98, -12, 9, 1.9, 4.8, -10, 160], [136, -12, 10, 4.2, 4.4, -8, 160], [22, -12, 9, 4.9, 4.4, 8, 160], [166, -12, 8, 2.7, 4.6, 6, 160], [82, -12, 8, 5.6, 4.2, 6, 160], [6, -12, 10, 6.4, 4.4, 10, 160], [118, -12, 9, 7, 4.4, -8, 160], [50, -12, 11, 7.6, 4.4, 8, 160], [158, -12, 10, 6, 4.5, -8, 160], [100, -12, 8, 8.2, 4.4, -6, 160]])
          + '<i class="v"></i><i class="h"></i></div>'
        + '<div class="sp-sill" style="' + xy(36, 136) + ';width:' + u(228) + ';height:' + u(10) + '" data-f="0.45"></div>'
        + '<div class="sp-glow" style="' + xy(178, 66) + ';width:' + u(72) + ';height:' + u(72) + '" data-f="1.9"></div>'
        + pic(205, 104, 20, 32, '<rect x="3" y="13" width="14" height="19" rx="3.500" fill="#F3ECFF"/><path d="M10 0q6 6.500 0 12-6-5.500 0-12z" fill="#FFD27A"/>', at(1.7))
        + [[88, 2.6], [100, 3.1], [94, 4.6], [104, 5.2], [88, 6.4], [98, 7.0], [92, 8.2], [102, 8.7]].map(([x, t]) => pic(x, 50, 14, 38, '<path d="M7 37Q0 28 7 19T7 1" fill="none" stroke="#F3ECFF" stroke-width="3" stroke-linecap="round" stroke-opacity=".75"/>', ' data-steam="' + t + '"')).join('')
        + pic(76, 90, 62, 48, '<path d="M44 14h6a9 9 0 0 1 0 19h-7" fill="none" stroke="#E98AB0" stroke-width="5.500"/><path d="M4 6h42v24a15 15 0 0 1-15 15H19A15 15 0 0 1 4 30z" fill="#FF9EC4"/><path d="M4 6h10v30A15 15 0 0 1 4 30z" fill="#fff" fill-opacity=".2"/><ellipse cx="25" cy="7" rx="21" ry="5.500" fill="#FFC3DA"/><ellipse cx="25" cy="7.500" rx="17.500" ry="3.800" fill="#7A4A3E"/><path d="M25 35s-8-4.900-8-10.200a4.200 4.200 0 0 1 8-1.900 4.200 4.200 0 0 1 8 1.900C33 30.100 25 35 25 35z" fill="#fff" fill-opacity=".85"/>', at(1.2))
        + words(168, 4.4, 'Побыть с собой —<br>важное дело'),
    },
    { // 11. Дышим вместе: круги и знак дня растут на вдохе и сжимаются на выдохе
      name: 'Дышим вместе',
      html: () => [108, 88, 68].map((R, i) => '<div class="sp-air" style="' + xy(150 - R, 142 - R) + ';width:' + u(R * 2) + ';height:' + u(R * 2) + '" data-p="' + (0.4 + i * 0.4) + '"><i data-air="' + (0.21 - i * 0.07).toFixed(2) + '"></i></div>').join('')
        + '<div class="sp-word" style="' + xy(0, -4) + '" data-show="2.5,3.95,5.9,7.35">вдох</div><div class="sp-word" style="' + xy(0, -4) + '" data-show="4.2,5.6,7.6,8.7">выдох</div><div class="sp-word" style="' + xy(0, -4) + '" data-show="9">вот так</div>'
        + lay(150, 142, 'data-air="0,.8"', day(150, 142, 96, 0.9, [C[9], 1.3], [REST, 1.6]))
        + gem('heart', 26, 62, 18, 4.3, '#FF9EC4') + gem('heart', 272, 84, 14, 5.6, '#FF9EC4') + gem('star', 268, 226, 14, 3.2, '#FFE08A') + gem('star', 28, 214, 17, 6.0, '#FFE08A'),
    },
    { // 12. Круглый год: одно и то же дерево цветёт, зеленеет, желтеет и стоит в снегу и огоньках
      name: 'Круглый год',
      html: () => {
        const CROWN = 'M62 6C84 0 108 14 110 36C128 44 130 74 114 86C108 106 82 112 64 102C46 112 20 106 14 86C-2 74 0 44 18 36C20 14 42 0 62 6z';
        // крона: светлая сверху слева, тёмная снизу, внутри — мягкие комки листвы
        const crown = (t, hi, mid, lo, dots) => pic(86, 10, 128, 112, '<defs><radialGradient id="spc' + t * 10 + '" cx=".36" cy=".22" r=".9"><stop offset="0" stop-color="' + hi + '"/><stop offset=".5" stop-color="' + mid + '"/><stop offset="1" stop-color="' + lo + '"/></radialGradient></defs>'
          + '<path d="' + CROWN + '" fill="url(#spc' + t * 10 + ')"/>' + [[44, 30, 24], [84, 38, 23], [34, 66, 22], [74, 74, 25], [100, 68, 17]].map(([x, y, R]) => '<path d="M' + (x - R) + ' ' + (y + 5) + 'A' + R + ' ' + R + ' 0 0 1 ' + (x + R) + ' ' + (y + 3) + 'Q' + x + ' ' + (y - R * 0.5) + ' ' + (x - R) + ' ' + (y + 5) + 'z" fill="' + hi + '" opacity=".5"/>').join('') + dots, at(t));
        const many = (f) => [[30, 40], [58, 24], [90, 34], [104, 62], [76, 58], [44, 66], [24, 84], [64, 90], [94, 84]].map(([x, y], i) => f(x, y, i)).join('');
        const petal = '<ellipse cx="6" cy="6" rx="5" ry="3" transform="rotate(30 6 6)" fill="#FFB3D1"/>', leaf = (c) => '<path d="M1 11Q0 2 11 1Q11 11 1 11z" fill="' + c + '"/>';
        return '<div class="sp-rink" style="' + xy(20, 194) + ';width:' + u(260) + ';height:' + u(40) + '" data-f="0.2"></div>'
          + pic(120, 88, 60, 126, '<path d="M12 124Q22 116 23 84Q24 50 14 14L27 32Q31 20 44 8Q37 40 38 84Q39 116 50 124Q31 129 12 124z" fill="#7D5C98"/><path d="M29 34Q38 24 44 8Q37 40 38 84Q39 116 50 124Q40 127 32 126Q35 80 29 34z" fill="#5C4279"/>', at(0.3, 'f'))
          + crown(0.8, '#C4EAB0', '#8FCB8A', '#5FA77C', many((x, y) => '<g fill="#FFC2DA"><circle cx="' + x + '" cy="' + (y - 5) + '" r="4.500"/><circle cx="' + (x + 5) + '" cy="' + (y - 1) + '" r="4.500"/><circle cx="' + (x + 3) + '" cy="' + (y + 5) + '" r="4.500"/><circle cx="' + (x - 3) + '" cy="' + (y + 5) + '" r="4.500"/><circle cx="' + (x - 5) + '" cy="' + (y - 1) + '" r="4.500"/></g><circle cx="' + x + '" cy="' + y + '" r="3" fill="#FFE59A"/>'))
          + crown(2.3, '#8EDB9C', '#4FAE78', '#2F8468', many((x, y) => '<circle cx="' + x + '" cy="' + y + '" r="5.500" fill="#FF7B6B"/><circle cx="' + (x - 1.7) + '" cy="' + (y - 1.8) + '" r="1.600" fill="#FFD0C4"/>'))
          + crown(3.8, '#FFD27A', '#F2A154', '#CF6B4C', many((x, y, i) => '<path d="M' + (x - 6) + ' ' + (y + 6) + 'q-1-11 12-12q0 12-12 12z" fill="' + (i % 2 ? '#E8694F' : '#FFD27A') + '"/>'))
          + crown(5.3, '#FFFFFF', '#D5DFF8', '#9AA6DA', many((x, y, i) => '<circle cx="' + x + '" cy="' + y + '" r="9" fill="' + C[1 + i] + '" opacity=".28"/><circle cx="' + x + '" cy="' + y + '" r="5" fill="' + C[1 + i] + '"/>'))
          + gem('star', 150, 8, 32, 5.9, '#FFE08A')
          + [[84, 1.2, -14], [118, 1.5, 12], [164, 1.35, -8], [196, 1.7, 16], [104, 2.0, -20], [180, 2.2, 20]].map(([x, t, dx]) => drop(x, 96, 11, t, 2.2, dx, 100, petal)).join('')
          + [[80, 4.1, -16, '#E8694F'], [116, 4.4, 10, '#FFD27A'], [160, 4.2, -10, '#F2A154'], [198, 4.6, 16, '#E8694F'], [96, 4.9, -22, '#F2A154'], [188, 5.0, 22, '#FFD27A']].map(([x, t, dx, c]) => drop(x, 96, 12, t, 2.3, dx, 100, leaf(c))).join('')
          + words(228, 6.0, 'Рядом круглый год')
          + snow([[22, 10, 10, 5.5, 4.6, 12, 190], [58, -10, 8, 6.2, 4.6, 10, 200], [92, -14, 9, 7.0, 4.8, -10, 210], [208, -12, 10, 5.7, 4.6, -10, 200], [240, 0, 8, 6.6, 4.8, -8, 190], [272, 14, 10, 6.0, 4.8, -12, 180], [34, 20, 9, 7.6, 5, 8, 180], [72, 0, 10, 8.2, 5, -10, 200], [254, 10, 9, 7.4, 5, 8, 190], [222, -4, 8, 8.4, 5, 8, 190]]);
      },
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
    for (const n of $$('[data-air]', stage)) { // вдох и выдох, два раза; второе число — до какого размера сжимается
      const [d, k] = n.dataset.air.split(',').map(Number), lo = { transform: 'scale(' + (k || 0.62) + ')' }, hi = { transform: 'scale(1)' }, ez = 'cubic-bezier(.4, 0, .6, 1)';
      track(n, [[2.5 + d, lo, ez], [3.95 + d, hi], [4.2 + d, hi, ez], [5.6 + d, lo], [5.9 + d, lo, ez], [7.35 + d, hi], [7.6 + d, hi, ez], [9 + d, lo]]);
    }
    const EIO = 'ease-in-out', sc = (k) => ({ transform: 'scale(' + k + ')' }), ONE = { transform: 'none' };
    for (const n of $$('[data-beat]', stage)) { // подпрыгнул: на каждой из секунд
      const fr = [];
      for (const t of n.dataset.beat.split(',').map(Number)) fr.push([t, ONE, 'ease-out'], [t + 0.2, sc(1.12), EIO], [t + 0.42, sc(0.97), EIO], [t + 0.62, ONE]);
      track(n, fr);
    }
    for (const n of $$('[data-nap]', stage)) { const t = +n.dataset.nap; track(n, [[t, ONE, EIO], [t + 1, sc(1.045), EIO], [t + 2, ONE, EIO], [t + 3, sc(1.045), EIO], [t + 4, ONE]]); }
    for (const n of $$('[data-hug]', stage)) { // придвинулся на dx единиц
      const [t, dx] = n.dataset.hug.split(',').map(Number), go = (k) => ({ transform: 'translateX(' + (dx * k / SW * 100).toFixed(2) + '%)' });
      track(n, [[t, ONE, 'cubic-bezier(.5, 0, .2, 1)'], [t + 0.7, go(1.06), EIO], [t + 1, go(1)]]);
    }
    for (const n of $$('[data-sway]', stage)) track(n, [[0, ONE], [MS / 1000, { transform: 'translateX(' + (n.dataset.sway / SW * 100).toFixed(2) + '%)' }]]);
    for (const n of $$('[data-on]', stage)) { const t = +n.dataset.on; track(n, [[t, { opacity: 0 }, 'ease-out'], [t + 0.7, { opacity: 1 }]]); }
    for (const n of $$('[data-steam]', stage)) { const t = +n.dataset.steam; track(n, [[t, { opacity: 0, transform: 'translateY(34%) scaleY(.6)' }, 'ease-out'], [t + 0.7, { opacity: 0.8, transform: 'translateY(8%)' }], [t + 1.9, { opacity: 0, transform: 'translateY(-34%) scaleY(1.1)' }]]); }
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
  let done = off, ready = false, can = false, after = [], scene = 0;
  const L0 = Date.now(), WARM_MS = 1800; // L0 — страница открылась; дольше WARM_MS начала сцены не ждём
  let t0 = 0; // когда началась сцена (performance.now)
  function begin() {
    if (t0 || done) return;
    t0 = performance.now();
    el.classList.add('go');
    for (const a of anims) a.play();
  }
  // приложение нарисовано и кадры пошли ровно — начинаем
  let pl = 0, was = 0, even = 0;
  function warm(now) {
    if (t0 || done) return;
    even = pl && evenFrame(now - pl, was) ? even + 1 : 0;
    was = pl ? now - pl : 0; pl = now;
    if ((ready && even >= 2) || Date.now() - L0 > WARM_MS) begin();
    else requestAnimationFrame(warm);
  }
  function finish() {
    if (done) return;
    done = true;
    window.removeEventListener('resize', layout);
    document.removeEventListener('keydown', onKey, true);
    el.classList.add('out');
    document.documentElement.classList.remove('splashing');
    setTimeout(() => { el.remove(); anims = []; }, still ? 0 : 480);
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
  if (off) {
    if (el) el.remove();
  } else {
    const q = +(location.search.match(/[?&]scene=(\d+)\b/) || [])[1], was = store.get('splash', 0);
    const bag = was && typeof was === 'object' ? was : { left: [], last: +was - 1 }; // до версии 12 здесь лежал номер прошлой сцены
    if (q >= 1 && q <= SCENES.length) { scene = q; bag.last = q - 1; bag.left = (Array.isArray(bag.left) ? bag.left : []).filter((i) => i !== q - 1); } else scene = Core.draw(bag, SCENES.length) + 1;
    store.set('splash', bag);
    el.dataset.scene = scene;
    document.documentElement.classList.add('splashing'); // звёзды и знак дня под заставкой ждут
    if (still) el.classList.add('still');
    // с мышью и трекпадом — «Нажмите», на сенсорном экране — «Коснитесь»
    if (window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches) $('.sp-hint', el).textContent = 'Нажмите, чтобы начать';
    sky();
    $('.sp-stage', el).innerHTML = SCENES[scene - 1].html();
    layout();
    animate($('.sp-stage', el));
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
    get t0() { return t0; },
    names: SCENES.map((s) => s.name),
    ready() { ready = true; },
    after(fn) { if (done) fn(); else after.push(fn); },
    finish,
    // для проверок: остановить сцену на нужной миллисекунде
    seek(ms) {
      begin();
      for (const a of el.getAnimations({ subtree: true })) { try { a.pause(); a.currentTime = ms; } catch (e) { /* уже кончилась */ } }
    },
  };
})();
window.__splash = Splash;
