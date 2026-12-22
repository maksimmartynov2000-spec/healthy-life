// Поздравления и поддержка: фраза персонажа после оценки, искры из-под пальца, окно за круглую серию.
// Ненавязчиво: только за сегодня и вчера, не чаще раза в 20 секунд на одну оценку; выключается в настройках.
const Cheer = (() => {
  const last = {};
  // на каждую оценку — своё движение, в двух вариантах; 0 — день отдыха
  const REACT = [['yawn', 'cocoa'], ['hug', 'bighug'], ['comfort', 'offer'], ['sigh', 'cheek'], ['slip', 'sit'], ['nod', 'shrug'], ['glide', 'like'], ['hop', 'dance'], ['spin', 'clap'], ['turn', 'swan'], ['axel', 'leap']];
  const flip = {};
  const reactTo = (v) => { flip[v] = flip[v] === undefined ? (Math.random() < 0.5 ? 0 : 1) : 1 - flip[v]; return REACT[v][flip[v]]; };
  let scoredAt = 0;
  const COLORS = ['#B79CFF', '#FF9EC4', '#FFD98A', '#8FE3C0', '#FFFFFF', '#FFC9A3'];
  const HEART = '<svg viewBox="-6 -6 12 12"><path fill="#FF9EC4" d="M0 3.800C-3.100 .700-6-1.200-6-3.900A3.100 3.100 0 0 1 0-5.100 3.100 3.100 0 0 1 6-3.900C6-1.200 3.100 .700 0 3.800z"/></svg>';
  const STAR = (c) => '<svg viewBox="-6 -6 12 12"><path fill="' + c + '" d="M0-6 1.600-1.600 6 0 1.600 1.600 0 6-1.600 1.600-6 0-1.600-1.600z"/></svg>';

  // искры из точки (x, y): type — confetti (праздник), spark (хорошо), heart (поддержка)
  function burst(x, y, type, n) {
    const layer = $('#sparks');
    if (!layer || REDUCED() || !layer.animate) return;
    n = n || (type === 'confetti' ? 26 : type === 'spark' ? 10 : 7);
    for (let i = 0; i < n; i++) {
      const p = document.createElement('i');
      p.className = 'pt ' + type;
      const c = COLORS[i % COLORS.length];
      let frames, ms;
      if (type === 'confetti') {
        p.style.background = c;
        if (i % 3 === 0) p.style.borderRadius = '50%';
        const a = rnd(-Math.PI * 0.95, -Math.PI * 0.05), r = rnd(70, 190), dx = Math.cos(a) * r, up = Math.sin(a) * r, rot = rnd(-540, 540);
        frames = [
          { transform: 'translate3d(0,0,0) scale(.4) rotate(0deg)', opacity: 1 },
          { transform: 'translate3d(' + dx * 0.75 + 'px,' + up + 'px,0) scale(1) rotate(' + rot * 0.5 + 'deg)', opacity: 1, offset: 0.38, easing: 'ease-in' },
          { transform: 'translate3d(' + dx + 'px,' + (up + rnd(120, 260)) + 'px,0) scale(.9) rotate(' + rot + 'deg)', opacity: 0 },
        ];
        ms = rnd(1100, 1700);
      } else if (type === 'spark') {
        p.innerHTML = STAR(i % 2 ? '#FFE08A' : '#D9C8FF');
        const a = rnd(0, Math.PI * 2), r = rnd(34, 84), s = rnd(0.7, 1.4);
        frames = [
          { transform: 'translate3d(0,0,0) scale(.2) rotate(0deg)', opacity: 0 },
          { transform: 'translate3d(' + Math.cos(a) * r * 0.7 + 'px,' + Math.sin(a) * r * 0.7 + 'px,0) scale(' + s + ') rotate(60deg)', opacity: 1, offset: 0.45 },
          { transform: 'translate3d(' + Math.cos(a) * r + 'px,' + Math.sin(a) * r + 'px,0) scale(.3) rotate(120deg)', opacity: 0 },
        ];
        ms = rnd(650, 950);
      } else {
        p.innerHTML = HEART;
        const dx = rnd(-46, 46), s = rnd(0.7, 1.3);
        frames = [
          { transform: 'translate3d(0,0,0) scale(.3)', opacity: 0 },
          { transform: 'translate3d(' + dx * 0.5 + 'px,-34px,0) scale(' + s + ')', opacity: 1, offset: 0.3 },
          { transform: 'translate3d(' + dx + 'px,' + -rnd(90, 150) + 'px,0) scale(' + s * 0.9 + ')', opacity: 0 },
        ];
        ms = rnd(1200, 1700);
      }
      p.style.left = x + 'px'; p.style.top = y + 'px';
      layer.appendChild(p);
      const an = p.animate(frames, { duration: ms, delay: type === 'heart' ? i * 70 : rnd(0, 60), easing: 'cubic-bezier(.2, .7, .3, 1)', fill: 'both' });
      an.onfinish = an.oncancel = () => p.remove();
    }
  }
  const centerOf = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };

  // плашка сверху — когда персонажа на экране не видно
  // Мелли в плашке живая: холст на это время переезжает сюда, потом возвращается на «Сегодня»
  let islTm = 0, dropTm = 0;
  const STILL = { love: 'love', care: 'care', calm: 'care' };
  function island(text, o) {
    const el = $('#island');
    if (!el) return;
    clearTimeout(dropTm); clearTimeout(islTm);
    const old = $('.zef', el);
    if (old) Zef.drop(old);
    el.innerHTML = '<span class="isl-pet" data-zefbox>' + Zef.html(STILL[o.mood] || 'joy') + '</span><p>' + esc(nb(text)) + '</p>';
    el.style.marginTop = window.visualViewport ? Math.max(0, window.visualViewport.offsetTop) + 'px' : ''; // открыта клавиатура — экран сдвинут
    if (o.act) Zef.mount($('.zef', el), { mood: o.mood || 'joy', idle: false, act: o.act });
    const go = () => el.classList.add('on');
    if (el.classList.contains('on')) go(); else requestAnimationFrame(() => requestAnimationFrame(go)); // сначала приготовить, потом двигать
    islTm = setTimeout(hideIsland, Math.max(2600 + text.length * 55, o.act ? 4600 : 0));
  }
  ACT.island = () => hideIsland();
  function hideIsland() {
    const el = $('#island');
    clearTimeout(islTm);
    if (!el || !el.classList.contains('on')) return;
    el.classList.remove('on');
    clearTimeout(dropTm);
    dropTm = setTimeout(() => { const z = $('.zef', el); if (z) Zef.drop(z); }, 420);
  }

  // видно ли Мелли с её облачком (учитываем и клавиатуру)
  function seen() {
    const p = $('#tswipe .say'), r = p ? p.getBoundingClientRect() : null, v = window.visualViewport;
    const top = v ? v.offsetTop : 0, h = v ? v.height : window.innerHeight;
    return !!r && r.top >= top + 50 && r.bottom <= top + h - 40;
  }
  // сказать фразу и показать движение: на «Сегодня», а если Мелли не видно — плашкой сверху. o: {mood, act}
  function say(text, d, o) {
    if (text) { SAY = { d, text }; sayText(text, true); }
    if (seen()) {
      hideIsland();
      const z = $('#tswipe .pet .zef');
      if (z && Zef.at !== z) { Zef.drop(Zef.at); petMount(); } // была в плашке — сразу обратно
      petMood(o.mood, 5200);
      if (o.act) Zef.play(o.act);
    } else if (text) island(text, o);
    else if (o.act) Zef.play(o.act);
  }

  // ---------- круглые серии ----------
  let mileTm = 0;
  const SHOW = { first: [[0.25, 'party'], [5.8, 'wave']], log: [[0.25, 'axel'], [4.2, 'clap'], [6.9, 'wave']], food: [[0.25, 'spin'], [3.6, 'dance'], [7.5, 'like']], sport: [[0.25, 'leap'], [4.1, 'lift']] };
  function closeMile() {
    const el = $('.mile');
    clearTimeout(mileTm);
    if (!el) return;
    el.classList.remove('on');
    setTimeout(() => { Zef.drop($('.zef', el)); el.remove(); }, REDUCED() ? 0 : 280);
  }
  ACT['mile-ok'] = closeMile;
  function mileShow(m) {
    const t = MILE_TEXT[m.kind];
    if (!t || $('.mile') || SHEETS.length) return;
    const title = t[0].replace('{n}', m.n).replace('{w}', t[2] ? Core.plural(m.n, t[2]) : '');
    const el = document.createElement('div');
    el.className = 'mile';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.innerHTML = '<div class="mile-bg" data-a="mile-ok"></div><div class="mile-card" data-zefbox><div class="mile-pet" data-zpet>' + Zef.html('joy') + '</div>'
      + '<h2>' + esc(nbText(title)) + '</h2><p>' + esc(nbText(t[1])) + '</p><button type="button" class="btn pri wide" data-a="mile-ok">Ура!</button></div>';
    document.body.appendChild(el);
    el.offsetWidth;
    el.classList.add('on');
    hideIsland();
    // Мелли выступает, пока окно открыто
    if (Zef.mount($('.zef', el), { mood: 'joy', idle: false })) Zef.script(SHOW[m.kind] || SHOW.log);
    const ok = $('.btn', el);
    if (ok) ok.focus({ preventScroll: true }); // с клавиатуры: стрелки и Enter — уже окну, а не шкале под ним
    setTimeout(() => { const pet = $('.mile-pet', el); if (pet) { const [x, y] = centerOf(pet); burst(x, y, 'confetti', 44); } }, 180);
    mileTm = setTimeout(closeMile, 9000);
  }
  function mileCheck(k, d, first) {
    const m = first ? { kind: 'first', n: 1 } : Core.milestone(DOC, d, k === 'food' ? ['food', 'log'] : k === 'sport' ? ['sport', 'log'] : ['log']);
    if (!m) return false;
    const seen = store.get('miles', []), key = m.kind + ':' + m.n + ':' + (m.kind === 'first' ? '' : d);
    if (seen.includes(key)) return false;
    seen.push(key);
    while (seen.length > 60) seen.shift();
    store.set('miles', seen);
    setTimeout(() => mileShow(m), REDUCED() ? 200 : 900);
    return true;
  }

  // после оценки: k — food или sport, v — оценка (0, если день отдыха), el — откуда летят искры
  function score(k, d, v, rest, el, first) {
    if (!DOC.set.cheer) return;
    if (Core.diff(d, todayStr()) < -1) return; // старые дни заполняют молча
    const key = d + ':' + k, t = Date.now();
    // окно за серию — только после неплохой оценки: рядом со словами поддержки «Ура!» было бы не к месту
    const mile = (rest || v >= 5) && mileCheck(rest ? 'rest' : k, d, first);
    scoredAt = t;
    const how = { mood: rest || v >= 5 ? 'joy' : v < 3 ? 'love' : 'care', act: reactTo(rest ? 0 : v) }; // отвечает на каждую оценку, даже если фраза та же
    const kind = Core.cheerKind(k, v, rest);
    if (last[key] && last[key].kind === kind && t - last[key].t < 20000) { say('', d, how); return; } // оценку поправили — второй раз то же самое не говорим
    last[key] = { t, kind };
    const text = phrase(kind, d !== todayStr());
    say(text, d, how);
    if (el && !mile) { const [x, y] = centerOf(el); requestAnimationFrame(() => burst(x, y, rest ? 'spark' : v >= 8 ? 'confetti' : v >= 5 ? 'spark' : 'heart')); } // искры — следующим кадром: касание отвечает сразу
  }
  return { score, say, seen, busy: () => Date.now() - scoredAt < 1500, burst, island, mileShow, closeMile };
})();
