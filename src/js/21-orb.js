// «Кружок дня» — большой кружок из двух половинок, как в календаре: слева питание, справа спорт.
// Поставила оценку — от плашки к кружку летит капля её цвета, половинка наполняется снизу вверх, кружок пружинит.
// Пустая половинка — с бледным значком. Двигаются только transform и opacity; при «уменьшении движения» цвет меняется сразу.
const Orb = (() => {
  const WAVE = '<svg viewBox="0 0 120 12" preserveAspectRatio="none"><path d="M0 12V6Q15 0 30 6T60 6 90 6 120 6V12z"/></svg>';
  const layer = (c) => '<b style="--c:' + c + '">' + WAVE + '</b>';
  const calm = (el) => REDUCED() || !el.animate;
  // x — день (или {food, sport, rest}), cls — вид: mini — в плашке и настройках, big — приветствие и окно серии
  function html(x, cls) {
    const h = Core.halves(x);
    const half = (k, c, ic) => '<i class="oh ' + k + (c ? ' on' : '') + '" data-c="' + c + '">' + icon(ic) + (c ? layer(c) : '') + '</i>';
    return '<span class="orb' + (cls ? ' ' + cls : '') + '" style="--l:' + (h.l || 'transparent') + ';--r:' + (h.r || 'transparent') + '"><u></u>' + half('l', h.l, 'food') + half('r', h.r, 'sport') + '</span>';
  }
  const say = (x) => 'Кружок дня: питание — ' + (x.food || 'нет оценки') + ', спорт — ' + (x.rest ? 'день отдыха' : x.sport || 'нет оценки');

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

  // капля цвета летит от плашки к половинке по дуге; возвращает, через сколько мс долетит (0 — лететь некуда)
  const inView = (r, top) => r.width > 0 && r.top >= top && r.bottom <= window.innerHeight - 40;
  function fly(from, half, c) {
    const layerEl = $('#sparks');
    if (!from || !layerEl) return 0;
    const a = from.getBoundingClientRect(), b = half.getBoundingClientRect();
    if (!inView(a, 0) || !inView(b, 30)) return 0;
    const x = a.left + a.width / 2, y = a.top + a.height / 2, dx = b.left + b.width / 2 - x, dy = b.top + b.height * 0.6 - y;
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
  const RISE = 'translate3d(0,114%,0)';
  function rise(b, delay) {
    const o = { duration: 640, delay: delay || 0, fill: 'backwards' };
    b.firstElementChild.animate([{ transform: 'translate3d(-50%,0,0)' }, { transform: 'none' }], o);
    return b.animate([{ transform: RISE }, { transform: 'none' }], Object.assign({ easing: 'cubic-bezier(.35, .55, .3, 1)' }, o));
  }
  // привести кружок к оценкам дня. o: from — откуда летит капля, soft — без прыжка (низкая оценка). Возвращает, когда долетит (мс)
  function set(el, x, o) {
    if (!el) return 0;
    o = o || {};
    const h = Core.halves(x), quick = calm(el);
    let wait = 0, up = false;
    for (const [k, c] of [['l', h.l], ['r', h.r]]) {
      const i = $('.oh.' + k, el);
      if (i.dataset.c === c) continue;
      i.dataset.c = c;
      if (c && !quick) wait = fly(o.from, i, c);
      i.style.setProperty('--w', c && !quick ? wait + 260 + 'ms' : '0s'); // блик загорается вместе с цветом, а не раньше
      i.classList.toggle('on', !!c);
      const old = $$('b', i), glow = () => el.style.setProperty('--' + k, i.dataset.c || 'transparent');
      if (quick) { old.forEach((b) => b.remove()); if (c) i.insertAdjacentHTML('beforeend', layer(c)); glow(); continue; }
      if (!c) { // оценку сняли — цвет уходит вниз
        glow();
        for (const b of old) { const a = b.animate([{ transform: 'none' }, { transform: RISE }], { duration: 340, easing: 'cubic-bezier(.5, 0, .8, .5)', fill: 'forwards' }); a.onfinish = a.oncancel = () => b.remove(); }
        continue;
      }
      up = true;
      i.insertAdjacentHTML('beforeend', layer(c));
      const a = rise(i.lastElementChild, wait);
      a.onfinish = () => old.forEach((b) => b.remove());
      setTimeout(glow, wait + 200);
    }
    if (up) {
      if (o.soft) move(el, [S(0, 0, 'ease-in-out'), S(1.05, 0.45, 'ease-in-out'), S(0, 1)], { duration: 1300, delay: wait });
      else move(el, [S(0, 0, 'ease-out'), S(0.95, 0.14, 'ease-in-out'), S(1.075, 0.42, 'ease-in-out'), S(0.98, 0.68, 'ease-in-out'), S(0, 1)], { duration: 760, delay: wait });
    }
    return wait;
  }
  // наполнить заново: приложение открыли, приветствие, плашка сверху. only — одна половинка (l или r)
  function refill(el, delay, only) {
    if (!el || calm(el)) return;
    ['l', 'r'].forEach((k, n) => { if (only && only !== k) return; const b = $('.oh.' + k + ' b:last-of-type', el); if (b) rise(b, (delay || 0) + (only ? 0 : n * 180)); });
  }
  // середина половинки (l, r) или всего кружка на экране; null — не видно
  function spot(el, k) {
    if (!el) return null;
    const r = (k ? $('.oh.' + k, el) : el).getBoundingClientRect();
    return inView(r, 30) ? [r.left + r.width / 2, r.top + r.height / 2] : null;
  }
  return { html, say, set, react, refill, spot, get el() { return $('#tswipe .orb'); }, get moving() { return !!run && run.playState === 'running'; }, kinds: Object.keys(MOVES) };
})();
