// Вымышленные записи для проверок и скриншотов: n дней назад от дня todayMs (миллисекунды), всегда одни и те же.
module.exports = function demo(n, todayMs, opt) {
  opt = opt || {};
  let seed = 7;
  const r = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const pad = (x) => String(x).padStart(2, '0');
  const doc = { v: 1, pet: { name: 'Мелли', u: 1 }, set: { cheer: 1, u: 1 }, groups: {}, factors: {}, days: {} };
  if (!opt.bare) {
    const G = [['gSleep01', 'Сон'], ['gFeel001', 'Самочувствие'], ['gLife001', 'Жизнь']];
    G.forEach(([id, name], i) => { doc.groups[id] = { id, name, o: i + 1, u: 1 }; });
    const F = [['fBadSleep', 'Плохо спала', '🥱', 'gSleep01', 'yn'], ['fGoodSlp1', 'Хороший сон', '😴', 'gSleep01', 'yn'], ['fSick0001', 'Болею', '🤒', 'gFeel001', 'yn'],
      ['fTired001', 'Устала', '😩', 'gFeel001', 'lv'], ['fPeriod01', 'Месячные', '🩸', 'gFeel001', 'yn'], ['fStress01', 'Стресс', '😣', 'gLife001', 'lv'], ['fWork0001', 'Много работы', '💼', 'gLife001', 'yn']];
    F.forEach(([id, name, emo, g, k], i) => { doc.factors[id] = { id, name, emo, g, k, o: i + 1, u: 1 }; });
  }
  const t = new Date(todayMs);
  for (let i = 1; i <= n; i++) {
    const d = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate() - i));
    const key = d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
    if (!opt.solid && r() < 0.08) continue;
    const bad = r() < 0.2;
    const x = { food: Math.max(1, Math.min(10, Math.round((bad ? 4 : 7.5) + (r() - 0.5) * 5))), sport: 0, rest: 0, f: {}, note: '', u: 2 };
    if (r() < 0.3) x.rest = 1; else x.sport = Math.max(1, Math.min(10, Math.round((bad ? 4 : 7) + (r() - 0.5) * 6)));
    if (opt.flat) { x.food = opt.flat; x.sport = opt.flat; x.rest = 0; }
    if (!opt.bare) {
      if (bad) x.f.fBadSleep = 1;
      if (r() < 0.15) x.f.fStress01 = 1 + Math.floor(r() * 3);
      if (r() < 0.1) x.f.fTired001 = 1 + Math.floor(r() * 3);
      if (i % 28 < 4) x.f.fPeriod01 = 1;
    }
    doc.days[key] = x;
  }
  return doc;
};
