// Большой живой знак дня — на «Сегодня», в приветствии, в плашке сверху, в окне первой отметки, в настройках. Форма — в 21-mark.
// Поставила оценку — от плашки к знаку летит капля её цвета, и он раскрывается: у цветка один за другим распускаются
// лепестки, кольцо растёт, сердечко раскрывается. Пустая часть — тёмная, с бледным значком (вилка, гантель).
// Двигаются только transform и opacity (у колец — ещё штрих); при «уменьшении движения» цвет меняется сразу.
const Orb = (() => {
  const calm = (el) => REDUCED() || !el.animate;
  const VB = '<svg viewBox="0 0 100 100">';
  const PETALS = [0, 2, 4, 6, 1, 3, 5, 7]; // сначала задние лепестки, потом передние
  // часть k (l — питание, r — спорт) цвета c; '' — пустая
  function body(look, k, c) {
    if (look === 'flower') return k === 'l' ? PETALS.map((i) => '<i class="ptl" style="--a:' + i * 45 + 'deg"></i>').join('') : '<i class="co"></i>';
    if (look === 'heart') { const d = Mark.path(Mark.shape('heart', k, c), 50, 50); return VB + '<path d="' + d + '" fill="var(--c)"/><path d="' + d + '" fill="url(#mkHi)"/></svg>'; }
    const r = Mark.RING[k], L = 2 * Math.PI * r, on = L * Mark.sweep(k, c ? Mark.level(c) : 10) / 360;
    return VB + '<circle cx="50" cy="50" r="' + r + '" stroke-width="' + Mark.W + '" transform="rotate(-90 50 50)"' + (c ? ' stroke-dasharray="' + on.toFixed(1) + ' ' + (L * 2).toFixed(0) + '" data-n="' + on.toFixed(1) + '"' : '') + '/></svg>';
  }
  const layer = (look, k, c) => '<b style="--c:' + c + '">' + body(look, k, c) + '</b>';
  // x — день (или {food, sport, rest}), cls — вид: mini — в плашке и настройках, big — приветствие и окно серии
  function html(x, cls) {
    const h = Core.halves(x), look = Mark.look;
    const half = (k, c, ic) => '<i class="oh ' + k + (c ? ' on' : '') + '" data-c="' + c + '"><s>' + body(look, k, '') + '</s>' + icon(ic) + (c ? layer(look, k, c) : '') + '</i>';
    return '<span class="orb lk-' + look + (cls ? ' ' + cls : '') + '" data-look="' + look + '" style="--l:' + (h.l || 'transparent') + ';--r:' + (h.r || 'transparent') + '"><u></u>' + half('l', h.l, 'food') + half('r', h.r, 'sport') + '</span>';
  }
  const say = (x) => 'День: питание — ' + (x.food || 'нет оценки') + ', спорт — ' + (x.rest ? 'день отдыха' : x.sport || 'нет оценки');

  // ---------- движение ----------
  let run = null, runEl = null; // одно движение за раз: новое начинается с того места, где застало прежнее
  function move(el, frames, o) {
    if (calm(el)) return null;
    if (run && runEl === el && run.playState === 'running') { frames[0] = Object.assign({}, frames[0], { transform: getComputedStyle(el).transform }); run.cancel(); }
    runEl = el;
    run = el.animate(frames, o);
    return run;
  }
  const S = (k, offset, easing) => Object.assign({ transform: k ? 'scale(' + k + ')' : 'none' }, offset === undefined ? null : { offset }, easing ? { easing } : null);
  const MOVES = {
    // подпрыгнул
    joy: () => [[{ transform: 'none', easing: 'ease-out' }, { transform: 'translate3d(0,3px,0) scale(1.05,.94)', offset: 0.16, easing: 'cubic-bezier(.2, .7, .4, 1)' }, { transform: 'translate3d(0,-14px,0) scale(.97,1.04)', offset: 0.42, easing: 'cubic-bezier(.6, 0, .8, .4)' },
      { transform: 'translate3d(0,2px,0) scale(1.04,.96)', offset: 0.68, easing: 'ease-out' }, { transform: 'scale(.985,1.015)', offset: 0.84, easing: 'ease-in-out' }, { transform: 'none' }], 820],
    // мягко, будто вздохнул
    soft: () => [[S(0, 0, 'ease-in-out'), S(1.06, 0.45, 'ease-in-out'), S(0, 1)], 1800],
    // чуть качнулся: «вижу»
    nod: () => [[S(0, 0, 'ease-out'), S(1.035, 0.4, 'ease-in-out'), S(0, 1)], 420],
    // топнул
    shake: () => [[{ transform: 'none' }, { transform: 'rotate(-5deg)', offset: 0.15 }, { transform: 'rotate(4.500deg)', offset: 0.35 }, { transform: 'rotate(-3deg)', offset: 0.55 }, { transform: 'rotate(1.500deg)', offset: 0.77 }, { transform: 'none' }], 720],
    // вдох и медленный выдох, два раза
    breathe: () => { const e = 'cubic-bezier(.4, 0, .6, 1)'; return [[S(0, 0, e), S(0.9, 0.08, e), S(1.1, 0.27, e), S(1.1, 0.31, e), S(0.9, 0.53, e), S(1.1, 0.72, e), S(1.1, 0.76, e), S(0, 1)], 9000]; },
  };
  MOVES.heart = MOVES.soft; MOVES.party = MOVES.joy;
  function react(el, kind) {
    if (!el || calm(el)) return;
    const [frames, duration] = (MOVES[kind] || MOVES.nod)();
    move(el, frames, { duration });
  }

  // куда падает капля: у цветка и сердечка — в середину, у колец — в начало кольца
  const AIM = { rings: { l: 0.1, r: 0.285 }, heart: { l: 0.5, r: 0.5 }, flower: { l: 0.5, r: 0.5 } };
  // капля цвета летит от плашки к знаку по дуге; возвращает, через сколько мс долетит (0 — лететь некуда)
  const inView = (r, top) => r.width > 0 && r.top >= top && r.bottom <= window.innerHeight - 40;
  function fly(from, el, k, c) {
    const layerEl = $('#sparks');
    if (!from || !layerEl) return 0;
    const a = from.getBoundingClientRect(), b = el.getBoundingClientRect();
    if (!inView(a, 0) || !inView(b, 30)) return 0;
    const x = a.left + a.width / 2, y = a.top + a.height / 2, dx = b.left + b.width / 2 - x, dy = b.top + b.height * AIM[el.dataset.look][k] - y;
    const ms = Math.round(Math.min(520, 300 + Math.hypot(dx, dy) * 0.32));
    const p = document.createElement('i');
    p.className = 'dropf';
    p.style.left = x + 'px'; p.style.top = y + 'px';
    p.innerHTML = '<b style="background:' + c + '"></b>';
    layerEl.appendChild(p);
    // вбок и вверх — с разной плавностью: получается дуга
    p.animate([{ transform: 'none' }, { transform: 'translate3d(' + dx + 'px,0,0)' }], { duration: ms, easing: 'cubic-bezier(.55, .05, .8, .6)', fill: 'forwards' });
    const v = p.firstChild.animate([{ transform: 'scale(.5)', opacity: 0.4 }, { transform: 'translate3d(0,' + dy * 0.3 + 'px,0) scale(1.1)', opacity: 1, offset: 0.25 }, { transform: 'translate3d(0,' + dy + 'px,0) scale(.8)', opacity: 1 }], { duration: ms, easing: 'cubic-bezier(.25, .5, .5, 1)', fill: 'forwards' });
    v.onfinish = v.oncancel = () => p.remove();
    return ms - 30;
  }
  const go = (n, frames, duration, delay, easing) => n.animate(frames, { duration, delay: delay || 0, easing, fill: 'backwards' });
  const SPRING = 'cubic-bezier(.3, 1.45, .5, 1)';
  // часть раскрывается; возвращает последнее движение
  function rise(look, k, b, delay) {
    if (look === 'flower' && k === 'l') { // лепестки — по кругу, один за другим
      let last;
      for (const p of $$('.ptl', b)) {
        const a = parseFloat(p.style.getPropertyValue('--a')), x = go(p, [{ transform: 'rotate(' + (a - 70) + 'deg) scale(.08)', opacity: 0 }, { opacity: 1, offset: 0.3 }, { transform: 'rotate(' + a + 'deg) scale(1)', opacity: 1 }], 620, (delay || 0) + a / 45 * 42, SPRING);
        if (a === 315) last = x;
      }
      return last;
    }
    if (look === 'rings') {
      const r = $('circle', b), n = +r.dataset.n;
      return go(r, [{ strokeDashoffset: n, opacity: 0 }, { strokeDashoffset: n * 0.96, opacity: 1, offset: 0.06 }, { strokeDashoffset: 0, opacity: 1 }], 820, delay, 'cubic-bezier(.35, .1, .2, 1)');
    }
    return go(b.firstElementChild, [{ transform: 'scale(.1)', opacity: 0 }, { opacity: 1, offset: 0.3 }, { transform: 'none', opacity: 1 }], k === 'l' ? 620 : 520, delay, SPRING);
  }
  // часть закрывается и исчезает
  function fold(look, k, b, delay) {
    const o = (d) => ({ duration: 300, delay: (delay || 0) + d, easing: 'cubic-bezier(.5, 0, .8, .5)', fill: 'forwards' });
    let a;
    if (look === 'flower' && k === 'l') {
      for (const p of $$('.ptl', b)) {
        const g = parseFloat(p.style.getPropertyValue('--a')), x = p.animate([{ transform: 'rotate(' + g + 'deg) scale(1)', opacity: 1 }, { transform: 'rotate(' + (g + 50) + 'deg) scale(.1)', opacity: 0 }], o(g / 45 * 18));
        if (g === 315) a = x;
      }
    } else if (look === 'rings') { const r = $('circle', b); a = r.animate([{ strokeDashoffset: 0, opacity: 1 }, { strokeDashoffset: +r.dataset.n * 0.9, opacity: 0 }], o(0)); }
    else a = b.firstElementChild.animate([{ transform: 'none', opacity: 1 }, { transform: 'scale(.1)', opacity: 0 }], o(0));
    a.onfinish = a.oncancel = () => b.remove();
  }
  // привести знак к оценкам дня. o: from — откуда летит капля, soft — без прыжка (низкая оценка). Возвращает, когда долетит (мс)
  function set(el, x, o) {
    if (!el) return 0;
    o = o || {};
    const h = Core.halves(x), quick = calm(el), look = el.dataset.look;
    let wait = 0, up = false;
    for (const [k, c] of [['l', h.l], ['r', h.r]]) {
      const i = $('.oh.' + k, el);
      if (i.dataset.c === c) continue;
      i.dataset.c = c;
      if (c && !quick) wait = fly(o.from, el, k, c);
      i.classList.toggle('on', !!c);
      const old = $$('b', i), glow = () => el.style.setProperty('--' + k, i.dataset.c || 'transparent');
      if (quick) { old.forEach((b) => b.remove()); if (c) i.insertAdjacentHTML('beforeend', layer(look, k, c)); glow(); continue; }
      if (!c) { glow(); old.forEach((b) => fold(look, k, b)); continue; } // оценку сняли
      up = true;
      i.insertAdjacentHTML('beforeend', layer(look, k, c));
      const a = rise(look, k, i.lastElementChild, wait);
      if (look === 'rings') old.forEach((b) => fold(look, k, b, wait)); // новое кольцо бывает короче прежнего
      else a.onfinish = () => old.forEach((b) => b.remove());
      setTimeout(glow, wait + 200);
    }
    if (up) {
      if (o.soft) move(el, [S(0, 0, 'ease-in-out'), S(1.05, 0.45, 'ease-in-out'), S(0, 1)], { duration: 1300, delay: wait });
      else move(el, [S(0, 0, 'ease-out'), S(0.95, 0.14, 'ease-in-out'), S(1.075, 0.42, 'ease-in-out'), S(0.98, 0.68, 'ease-in-out'), S(0, 1)], { duration: 760, delay: wait });
    }
    return wait;
  }
  // раскрыть заново: приложение открыли, приветствие, плашка сверху. only — одна часть (l или r)
  function refill(el, delay, only) {
    if (!el || calm(el)) return;
    ['l', 'r'].forEach((k, n) => { if (only && only !== k) return; const b = $('.oh.' + k + ' b:last-of-type', el); if (b) rise(el.dataset.look, k, b, (delay || 0) + (only ? 0 : n * 260)); });
  }
  // середина знака на экране; null — не видно
  function spot(el) {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return inView(r, 30) ? [r.left + r.width / 2, r.top + r.height / 2] : null;
  }
  return { html, say, set, react, refill, spot, get el() { return $('#tswipe .orb'); }, get moving() { return !!run && run.playState === 'running'; }, kinds: Object.keys(MOVES) };
})();
