// На что ещё отвечает приложение: заметка (по словам, см. 12-topics), факторы дня, касание кружка, долгая разлука.
// Ненавязчиво: одно и то же подряд не повторяет, дни старше вчерашнего — молча, выключается тем же переключателем, что и поздравления.
const React = (() => {
  // тема: как при этом ведёт себя кружок (движения — в 21-orb): soft — мягко, heart — мягко и с сердечками, breathe — вдох и выдох,
  // shake — топнул, joy — подпрыгнул с искрами, party — с конфетти. На самое тяжёлое — только тихо
  const T = {
    dark: 'soft', loss: 'soft', kin: 'soft', hungry: 'soft', period: 'soft', over: 'heart', sick: 'soft', pain: 'soft', sad: 'heart', angry: 'shake', worry: 'breathe', nosleep: 'soft', tired: 'soft',
    party: 'party', love: 'heart', gift: 'joy', skate: 'joy', run: 'joy', yoga: 'breathe', workout: 'joy', walk: 'joy', pet: 'heart', gladsleep: 'joy', trip: 'joy', music: 'joy',
    film: 'joy', friends: 'heart', yum: 'joy', cozy: 'soft', study: 'joy', home: 'joy', work: 'soft', joy: 'joy',
  };
  const said = {};
  let plateAt = 0;
  const can = (d) => !!DOC.set.cheer && canEdit(d) && Core.diff(d, todayStr()) >= -1;
  function answer(d, topic) {
    said[topic] = Date.now();
    Cheer.say(phrase('n_' + topic, d !== todayStr()), d, { act: T[topic] });
  }

  // ---------- факторы ----------
  function factor(d, f) {
    if (!can(d)) return;
    const k = Topics.of(f.name), seen = Cheer.seen();
    if (!k) { if (seen) Orb.react(Orb.el, 'nod'); return; } // незнакомый фактор — кружок просто качнётся
    if (said[k] && Date.now() - said[k] < 20000) return;
    if (!seen) { if (Date.now() - plateAt < 40000) return; plateAt = Date.now(); } // отмечает несколько подряд — плашкой не мелькаем
    answer(d, k);
  }

  // ---------- заметка ----------
  let was = null, tm = 0; // {d, t}: что было в заметке, когда отвечали в прошлый раз
  function noteOpen(d, t) { if (!was || was.d !== d) was = { d, t }; }
  // sure — только если слова знакомые (она ещё пишет, просто задумалась)
  function note(d, t, sure) {
    clearTimeout(tm); tm = 0;
    if (!was || was.d !== d || was.t.trim() === t.trim()) return;
    const add = Topics.added(was.t, t);
    let k = Topics.of(add);
    const all = Topics.of(t);
    if (k && !all) k = null; // «не» и «болит» дописаны по отдельности
    if (!k && all && all !== Topics.of(was.t)) k = all;
    if (sure && !k) return;
    was = { d, t };
    if (!add || !can(d) || TAB !== 'today' || shownDay() !== d || SHEETS.length) return;
    if (Cheer.busy()) return; // дописала и сразу поставила оценку — на оценку уже ответили
    if (k) answer(d, k); else Cheer.say(phrase('jot', d !== todayStr()), d, { act: 'nod' });
  }
  function noteType(d, t) { clearTimeout(tm); tm = setTimeout(() => note(d, t, true), 3200); }
  // дописала: клавиатура уезжает, экран встаёт на место — и тогда ответ
  function noteDone(d, t) { clearTimeout(tm); tm = setTimeout(() => note(d, t, false), 420); }

  // ---------- приложение открыли ----------
  // кружок наполняется цветом дня; давно не было отметок — приветливое слово (раз в день)
  function hello(first) {
    const d = shownDay(), today = todayStr();
    if (first) Orb.refill(Orb.el, 260);
    if (d !== today || !DOC.set.cheer) return;
    const last = Object.keys(DOC.days).filter((x) => x <= today && Core.rated(DOC.days[x])).sort().pop();
    if (!last || Core.diff(today, last) < 4 || store.get('missed', '') === today) return;
    store.set('missed', today);
    const text = phrase('missed');
    SAY = { d, text };
    sayText(text, true);
  }
  return { factor, noteOpen, noteType, noteDone, hello, topics: T };
})();
