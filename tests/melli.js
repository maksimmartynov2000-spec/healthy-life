// Плавность движений Мелли — без браузера и видеокарты: считается сама поза, шаг за шагом.
// Запуск: node tests/melli.js — в конце «Всё прошло» или что не так. node tests/melli.js <папка> — те же проверки на другой копии 20-moves.js и 21-zef.js.
const fs = require('fs'), path = require('path');
const DIR = process.argv[2] || path.join(__dirname, '..', 'src', 'js');
const HZ = 240, H = 1 / HZ, TAU = Math.PI * 2;
const hook = `
  api.t = { get P() { return P; }, get T() { return T; }, armAt, step: (d) => advance(d), get sq() { return sq; }, get bX() { return bX; }, get dent() { return dent; },
    get pad() { return pad; }, idle(v) { idleOn = v; },
    set(m) { host = { px: 112, ox: 92, oy: 220, W: 396, H: 260, o: {}, live: true, box: { classList: { add() {}, remove() {} }, getBoundingClientRect: () => ({ left: 0, top: 0, width: 396 }) }, frame: { isConnected: true } }; reset(); mood = m || 'idle'; idleOn = false; snap(); } };
  return api;
})();`;
const code = ['20-moves.js', '21-zef.js'].map((f) => fs.readFileSync(path.join(DIR, f), 'utf8')).join('\n').replace(/\n {2}return api;\n\}\)\(\);\s*$/, hook);
const { Zef, ACTS } = new Function('document', 'window', 'ZEF_STILL', 'REDUCED', 'requestAnimationFrame', 'cancelAnimationFrame', code + '\nreturn { Zef, ACTS: ZEF_ACTS };')(
  { visibilityState: 'hidden', addEventListener() {} }, {}, {}, () => false, () => 0, () => {});
const Z = Zef.t, ALL = Object.keys(ACTS);
let bad = 0, n = 0;
const ok = (c, name, why) => { n++; if (!c) { bad++; console.log('НЕ ТАК: ' + name + (why ? '\n   ' + why : '')); } };
const len = (a) => Math.hypot(...a);
// всё, что видно: поворот, место (без сдвига камеры), наклон, тело, варежки, коньки
const look = () => {
  const P = Z.P, a = (s) => Z.armAt(P, s).c;
  return { ry: [P.ry / 3], x: [P.x - Z.pad], y: [P.y], roll: [P.roll], body: [P.bx, P.bz, P.sq * 1.5], lh: a(-1), rh: a(1), f1: [P.f1x, P.f1y, P.f1z], f2: [P.f2x, P.f2y, P.f2z], dn: [P.dn] };
};
const vel = (a, b, k) => b[k].map((x, i) => { let d = x - a[k][i]; if (k === 'ry') d -= Math.round(d / (TAU / 3)) * TAU / 3; return d / H; });

// ---------- прервали посреди хода: скорость не обрывается и ничего не прыгает ----------
{
  const from = [['spin', 1.3], ['axel', 1.15], ['axel', 1.4], ['wave', 1.0], ['run', 1.2], ['dance', 3.0], ['leap', 1.2], ['swan', 1.0], ['glide', 1.4], ['stretch', 1.1], ['clap', 0.8]], into = ['nod', 'boop', 'wave', 'hug', 'spin', 'lift'], out = [];
  for (const [a, at] of from) for (const b of into) {
    if (a === b) continue;
    Z.set(); Zef.play(a);
    let p, q, c = look(), x = 0; const top = {};
    for (let i = 0; i < at * HZ; i++) { p = q; q = c; Z.step(H); c = look(); for (const k in c) top[k] = Math.max(top[k] || 0, len(vel(q, c, k))); }
    p = q; q = c; x = Z.P.x; Zef.play(b); Z.step(H); c = look();
    for (const k in c) { const v = vel(p, q, k), w = vel(q, c, k), e = len(v.map((s, i) => w[i] - s)); if (top[k] > 0.3 && e > 0.2 * top[k] + 0.05) out.push(a + '→' + b + ' ' + k + ' ' + (e / top[k]).toFixed(1)); }
    if (Math.abs(Z.P.x - x) > 0.03) out.push(a + '→' + b + ' прыгнула вбок на ' + Math.abs(Z.P.x - x).toFixed(2));
    for (let i = 0; i < 9 * HZ && Zef.act; i++) Z.step(H);
    if (Math.abs(Z.P.y) > 0.01 || Math.abs(Math.sin(Z.P.ry / 2)) > 0.03) out.push(a + '→' + b + ' не вернулась на место');
  }
  ok(!out.length, 'прервали движение — скорость не рвётся (' + out.length + ')', out.slice(0, 10).join('; '));
}
{ // частые касания подряд
  const list = ['boop', 'tickle', 'pat', 'scarf', 'five', 'muff', 'kick']; let worst = 0;
  Z.set(); for (let i = 0; i < 24; i++) Z.step(H);
  let q = look(), v0 = null;
  for (let i = 0; i < 6 * HZ; i++) { if (i % 40 === 0) Zef.play(list[(i / 40) % list.length]); Z.step(H); const c = look(), v = ['ry', 'x', 'body', 'roll', 'dn'].flatMap((k) => vel(q, c, k)); if (v0) worst = Math.max(worst, len(v.map((s, j) => s - v0[j]))); v0 = v; q = c; }
  ok(worst < 0.6, 'частые касания — без рывков', worst.toFixed(2));
}
// ---------- смена настроения: трогается с места плавно и не перелетает ----------
{
  Z.set('idle'); Zef.mood('cheer'); const a = Z.P.lr; Z.step(H); const v1 = (Z.P.lr - a) / H; let top = 0, hi = 0, was = Z.P.lr;
  for (let i = 0; i < 2 * HZ; i++) { Z.step(H); top = Math.max(top, (Z.P.lr - was) / H); was = Z.P.lr; hi = Math.max(hi, was); }
  ok(v1 < 0.15 * top && hi < 2.66 && was > 2.5, 'смена настроения — плавный старт, без перелёта', [v1, top, hi].map((x) => x.toFixed(2)).join(' '));
}
// ---------- ход в одну сторону не останавливается посреди пути ----------
{
  const rests = ['like', 'clap', 'slip', 'missed'], out = []; // «класс» показала и держит — это поза; хлопки, взмахи — поворот назад, а не остановка
  for (const k of ALL) {
    if (rests.includes(k)) continue;
    Z.set(); Zef.play(k); const tr = [look()];
    for (let i = 0; i < ACTS[k].d * HZ; i++) { Z.step(H); tr.push(look()); }
    for (const c of ['ry', 'x', 'lh', 'rh']) {
      const v = tr.slice(1).map((x, i) => vel(tr[i], x, c)), s = v.map(len), pk = Math.max(...s); if (pk < 0.4) continue;
      for (let i = 30; i < s.length - 30; i++) {
        if (s[i] !== Math.min(...s.slice(i - 12, i + 13))) continue;
        let a = i, b = i; for (let j = Math.max(0, i - 48); j < i; j++) if (s[j] > s[a]) a = j; for (let j = i + 1; j < Math.min(s.length, i + 48); j++) if (s[j] > s[b]) b = j;
        const lo = Math.min(s[a], s[b]); if (lo < 0.22 * pk || s[i] > 0.15 * lo) continue;
        if (v[a].reduce((q, x, j) => q + x * v[b][j], 0) / (s[a] * s[b]) > 0.6) { out.push(k + '.' + c + '@' + (i * H).toFixed(2)); i += 24; }
      }
    }
  }
  ok(!out.length, 'нет остановок посреди хода', out.join(' '));
}
// ---------- вращения: приземлилась — ещё докручивается по льду ----------
for (const [k, land] of [['axel', 1.79], ['turn', 1.17]]) {
  Z.set(); Zef.play(k); let was = 0, w = 0;
  for (let i = 0; i < (land + 0.02) * HZ; i++) { was = Z.P.ry; Z.step(H); w = Math.abs(Z.P.ry - was) / H; }
  ok(w > 1.5, k + ': поворот гаснет на льду, а не вместе с полётом', w.toFixed(2));
}
// ---------- держит позу — не застывает (дыхание не в счёт) ----------
{
  const out = [], limp = ['ride']; // ride — заставка: ждёт огонёк на шкале
  for (const k of ALL) {
    if (limp.includes(k)) continue;
    Z.set(); Zef.play(k); let run = 0, best = 0, q = null;
    for (let i = 0; i < ACTS[k].d * HZ; i++) { Z.step(H); const P = Z.P, c = [P.bx, P.bz, P.ry * 0.43, P.x - Z.pad, P.y, P.roll * 1.7, P.dn]; if (q && len(c.map((x, j) => (x - q[j]) / H)) < 0.022) best = Math.max(best, ++run); else run = 0; q = c; }
    if (best * H > 0.35) out.push(k + ' ' + (best * H).toFixed(2));
  }
  ok(!out.length, 'нет поз, замерших дольше 0,35 с (' + out.length + ')', out.join(', '));
}
// ---------- покой: полминуты без повторов ----------
{
  Z.set(); const sq = [], gaps = []; let last = 0, dir = 0;
  for (let i = 0; i < 40 * HZ; i++) { Z.step(H); sq.push(Z.P.sq); const j = sq.length - 1; if (j) { const d = Math.sign(sq[j] - sq[j - 1]); if (d < 0 && dir > 0) { if (last) gaps.push((i - last) * H); last = i; } dir = d || dir; } }
  ok(gaps.length > 7 && Math.max(...gaps) - Math.min(...gaps) > 0.4 && Math.min(...gaps) > 2.5, 'дыхание неровное, как у живой', gaps.map((x) => x.toFixed(1)).join(' '));
}
// ---------- разнобой рук и повторы ----------
{
  Z.set(); Zef.play('hop'); let l = 0, r = 0;
  for (let i = 0; i < 0.6 * HZ; i++) { Z.step(H); if (!l && Z.P.lr > 1.6) l = i * H; if (!r && Z.P.rr > 1.6) r = i * H; }
  ok(Math.abs(l - r) >= 0.035 && Math.abs(l - r) <= 0.095, 'руки поднимаются не кадр в кадр', (Math.abs(l - r) * 1000).toFixed(0) + ' мс');
  const one = () => { Zef.play('wave'); let t = 0, top = 0; while (Zef.act) { Z.step(H); t += H; top = Math.max(top, Z.P.lr); } for (let i = 0; i < HZ; i++) Z.step(H); return [t, top]; };
  Z.set(); const a = [one(), one(), one(), one()];
  ok(new Set(a.map((x) => x[0].toFixed(2))).size > 2 && a.every((x) => Math.abs(x[0] / a[0][0] - 1) < 0.075), 'повтор движения — чуть иначе', a.map((x) => x.map((y) => y.toFixed(2)).join('/')).join(' '));
}
// ---------- повторы и прерывания: коньки на льду, варежки не в теле, в конце — на месте ----------
{
  const out = new Set(), see = (k) => { const s = Zef.stats(); if (s.ice < -0.012) out.add(k + ': конёк подо льдом'); if (s.deep > 0.02) out.add(k + ': варежка в теле ' + s.deep.toFixed(2)); if (![s.x, s.y, s.ry, s.sq, s.bx].every(Number.isFinite)) out.add(k + ': числа сломались'); };
  for (const k of ALL) {
    if (k === 'ride') continue;
    Z.set();
    for (let j = 0; j < 3; j++) { Zef.play(k); for (let i = 0; i < 9 * 60 && Zef.act; i++) { Z.step(1 / 60 / 2); Z.step(1 / 60 / 2); see(k + ' ×' + (j + 1)); } }
    for (let i = 0; i < 60; i++) Z.step(1 / 60);
    if (Math.abs(Z.P.x - Z.pad) > 0.05 || Math.abs(Z.P.y) > 0.01 || Math.abs(Math.sin(Z.P.ry / 2)) > 0.03) out.add(k + ': не вернулась на место');
    Z.set(); Zef.play(k); for (let i = 0; i < ACTS[k].d * 60; i++) Z.step(1 / 120); Zef.play('nod'); for (let i = 0; i < 120; i++) { Z.step(1 / 120); see(k + '→nod'); }
  }
  ok(!out.size, 'повторы и прерывания: коньки на льду, варежки не в теле, вернулась на место', [...out].join('; '));
}
// ---------- палец: откликается сразу, отпускает мягко ----------
{
  Z.set(); for (let i = 0; i < HZ; i++) Z.step(H);
  const top = () => [Z.dent.x, Z.bX.x]; let a = top(); Zef.press(92, 120); for (let i = 0; i < 12; i++) Z.step(H);
  ok(len(top().map((x, i) => x - a[i])) > 0.03, 'за 50 мс после касания видно, что проминается', top().join(' '));
  for (let i = 0; i < HZ / 2; i++) Z.step(H); const v = Z.sq.v; Zef.release(); Z.step(H);
  ok(Math.abs(Z.sq.v - v) < 0.35, 'отпустили — расправляется мягко', String(Z.sq.v - v));
}
console.log(bad ? 'Ошибок: ' + bad + ' из ' + n : 'Всё прошло (' + n + ' проверок)');
process.exit(bad ? 1 : 0);
