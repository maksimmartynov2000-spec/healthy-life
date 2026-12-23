// На что ещё отвечает Мелли: заметка (по словам, см. 12-topics), факторы дня, касания, время суток, долгая разлука.
// Ненавязчиво: одно и то же подряд не повторяет, дни старше вчерашнего — молча, выключается тем же переключателем, что и поздравления.
const React = (() => {
  // тема: чем отвечает (по очереди) и какое настроение остаётся на несколько секунд
  const T = {
    dark: [['bighug'], 'love'], loss: [['bighug', 'comfort'], 'love'], kin: [['comfort', 'offer'], 'care'], hungry: [['cocoa'], 'care'],
    period: [['tummy', 'cocoa'], 'care'], over: [['comfort', 'offer'], 'care'], sick: [['wrap', 'sneeze'], 'care'], pain: [['comfort', 'cheek'], 'care'],
    sad: [['bighug', 'offer'], 'love'], angry: [['huff'], 'care'], worry: [['breathe'], 'calm'], nosleep: [['rubeyes', 'yawn'], 'calm'], tired: [['droop', 'comfort'], 'care'],
    party: [['party'], 'joy'], love: [['kiss'], 'joy'], gift: [['wow'], 'joy'], skate: [['axel', 'swan'], 'joy'], run: [['run'], 'joy'], yoga: [['stretch'], 'joy'],
    workout: [['lift'], 'joy'], walk: [['snow'], 'joy'], pet: [['aww'], 'joy'], gladsleep: [['stretch'], 'joy'], trip: [['glide', 'wow'], 'joy'], music: [['dance'], 'joy'],
    film: [['cocoa'], 'joy'], friends: [['wave', 'aww'], 'joy'], yum: [['yum'], 'joy'], cozy: [['cocoa', 'warm'], 'joy'], study: [['read'], 'joy'], home: [['wipe'], 'joy'],
    work: [['wipe'], 'joy'], joy: [['clap', 'hop'], 'joy'],
  };
  // чем занимается сама в такой день — вперемешку с обычными мелочами
  const DAYS = {
    dark: ['cocoa', 'warm'], loss: ['cocoa', 'warm'], kin: ['cocoa', 'warm'], hungry: ['cocoa'],
    sick: ['wrap', 'sneeze', 'cocoa'], pain: ['cocoa', 'warm'], period: ['tummy', 'cocoa', 'warm'], nosleep: ['yawn', 'doze', 'rubeyes'], tired: ['yawn', 'droop', 'warm'],
    worry: ['breathe'], sad: ['cocoa', 'warm'], work: ['wipe'], gladsleep: ['stretch', 'hum'],
  };
  const QUIET = ['dark', 'loss', 'kin', 'sick', 'pain', 'period', 'nosleep', 'tired', 'sad'];
  const turn = {}, said = {};
  let plateAt = 0;
  const act = (k) => { const l = T[k][0]; turn[k] = ((turn[k] === undefined ? Math.floor(Math.random() * l.length) : turn[k]) + 1) % l.length; return l[turn[k]]; };
  const can = (d) => !!DOC.set.cheer && canEdit(d) && Core.diff(d, todayStr()) >= -1;
  function answer(d, topic) {
    const t = T[topic], a = act(topic), text = phrase('n_' + topic, d !== todayStr());
    said[topic] = Date.now();
    Cheer.say(text, d, { mood: t[1], act: a });
  }

  // ---------- факторы ----------
  function factor(d, f) {
    if (!can(d)) return;
    const k = Topics.of(f.name), seen = Cheer.seen();
    if (!k) { if (seen) Zef.play('nod'); return; } // незнакомый фактор — просто кивнёт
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
    if (Cheer.busy()) return; // дописала и сразу поставила оценку — на оценку уже ответила
    if (k) answer(d, k); else Cheer.say(phrase('jot', d !== todayStr()), d, { mood: 'joy', act: 'jot' });
  }
  function noteType(d, t) { clearTimeout(tm); tm = setTimeout(() => note(d, t, true), 3200); }
  // дописала: клавиатура уезжает, экран встаёт на место — и тогда ответ
  function noteDone(d, t) { clearTimeout(tm); tm = setTimeout(() => note(d, t, false), 420); }

  // ---------- касания ----------
  const ZONE = { hand: ['five', 'tapHand'], scarf: ['scarf', 'tapScarf'], top: ['pat', 'tapTop'], muff: ['muff', 'tapMuff'], face: ['boop', 'tapFace'], belly: ['tickle', 'tapBelly'], legs: ['kick', 'tapLegs'] };
  let taps = [];
  // куда попал палец — тем и отвечает; тронули много раз подряд — закружилась голова. Возвращает вид фразы
  function touch(e) {
    const t = Date.now(), z = e && (e.clientX || e.clientY) ? Zef.zone(e.clientX, e.clientY) : null;
    if (Zef.act === 'dizzy') return '';
    taps = taps.filter((x) => t - x < 5000); taps.push(t);
    if (taps.length >= 7) { taps = []; Zef.play('dizzy'); return 'tapDizzy'; }
    const r = z ? ZONE[z.k] : [['wave', 'wink', 'hop'][t % 3], 'tap'];
    Zef.play(r[0], { s: z ? z.s : 1 });
    return r[1];
  }

  // ---------- время ----------
  // чем занята на открытом дне: по факторам и заметке, по часам
  function temper(d) {
    const x = Core.dayOf(DOC, d), h = now().getHours(), idle = [], keys = new Set();
    for (const id of Object.keys(x.f)) if (DOC.factors[id]) keys.add(Topics.of(DOC.factors[id].name));
    keys.add(Topics.of(x.note));
    for (const k of keys) if (DAYS[k]) idle.push(...DAYS[k]);
    if (d === todayStr()) { if (h >= 22 || h < 5) idle.push('yawn', 'doze'); else if (h < 10) idle.push('stretch'); }
    const quiet = QUIET.some((k) => keys.has(k));
    if (!quiet && moodOf(d, x) === 'joy') idle.push('dance', 'clap', 'hum');
    return { idle: [...new Set(idle)], calm: quiet };
  }
  // здоровается: появилась, а потом — по времени суток; давно не было отметок — радуется встрече
  function hello(first) {
    const d = shownDay(), today = todayStr(), h = now().getHours();
    Zef.play(first);
    if (d !== today || !DOC.set.cheer) return;
    const last = Object.keys(DOC.days).filter((x) => x <= today && Core.rated(DOC.days[x])).sort().pop();
    if (last && Core.diff(today, last) >= 4 && store.get('missed', '') !== today) {
      store.set('missed', today);
      const text = phrase('missed');
      SAY = { d, text };
      sayText(text, true);
      Zef.then('missed', 0.05);
    } else if (h >= 22 || h < 5) Zef.then('doze', 0.8);
    else if (h < 10) Zef.then('stretch', 0.6);
  }
  return { factor, noteOpen, noteType, noteDone, touch, temper, hello, topics: T, days: DAYS, zones: ZONE };
})();
