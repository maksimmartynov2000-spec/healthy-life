// Тесты ядра: даты, оценки и цвета, журнал (очистка, объединение копий), факторы, серии, ночь, фразы.
// Запуск: node tests/core.js — в конце «Всё прошло» или список того, что не сошлось.
const { Core, Topics, PHRASES, MILE_TEXT } = require('./load.js');
let bad = 0, n = 0;
const J = (x) => JSON.stringify(x);
function eq(a, b, name) { n++; if (J(a) !== J(b)) { bad++; console.log('НЕ СОШЛОСЬ: ' + name + '\n   получили ' + J(a) + '\n   ждали    ' + J(b)); } }
function ok(c, name) { eq(!!c, true, name); }

// ---------- даты ----------
eq(Core.addDays('2026-12-31', 1), '2027-01-01', 'следующий день через год');
eq(Core.addDays('2024-03-01', -1), '2024-02-29', 'високосный февраль');
eq(Core.diff('2026-12-20', '2026-12-13'), 7, 'разница дней');
eq(Core.weekday('2026-12-20'), 6, '20.12.2026 — воскресенье');
eq(Core.weekday('2026-12-19'), 5, '19.12.2026 — суббота');
eq(Core.weekStart('2026-12-20'), '2026-12-14', 'неделя с понедельника');
eq(Core.addMonths('2026-01-31', 1), '2026-02-28', 'месяц вперёд с 31-го');
eq(Core.addMonths('2026-01-15', -2), '2025-11-15', 'месяцы назад через год');
eq(Core.monthLen('2024-02'), 29, 'дней в феврале 2024');
eq(Core.monthLen('2026-12'), 31, 'дней в декабре');
ok(Core.isDate('2026-12-20') && !Core.isDate('2026-02-30') && !Core.isDate('20.12.2026') && !Core.isDate(5), 'проверка даты');
eq(Core.localDate(new Date(2026, 11, 5, 23, 59)), '2026-12-05', 'дата по времени устройства');
eq(Core.dayWd('2026-12-19'), '19 декабря (сб)', 'дата с днём недели');
eq(Core.dateText('2025-03-01', '2026-12-20'), '1 марта 2025', 'год показывается, если он другой');
eq(Core.dateText('2026-03-01', '2026-12-20'), '1 марта', 'этот год не показывается');
eq([1, 2, 5, 11, 21, 22, 25, 111].map((x) => Core.plural(x, ['день', 'дня', 'дней'])), ['день', 'дня', 'дней', 'дней', 'день', 'дня', 'дней', 'дней'], 'число и слово');
// каждый день десяти лет: вперёд-назад и дни недели по порядку
{
  let d = '2020-01-01', wd = Core.weekday(d), fine = true;
  for (let i = 0; i < 3660; i++) {
    const nx = Core.addDays(d, 1);
    if (Core.addDays(nx, -1) !== d || Core.diff(nx, d) !== 1 || Core.weekday(nx) !== (wd + 1) % 7 || !Core.isDate(nx)) { fine = false; break; }
    d = nx; wd = (wd + 1) % 7;
  }
  ok(fine, 'десять лет дней подряд');
}

// ---------- оценки ----------
eq([0, 1, 10, 11, -1, 5.5, '7', null].map(Core.score), [0, 1, 10, 0, 0, 0, 0, 0], 'оценка — целое от 1 до 10');
eq(Core.SCALE.length, 11, 'десять цветов шкалы');
ok(new Set(Core.SCALE.slice(1)).size === 10 && Core.SCALE.slice(1).every((c) => /^#[0-9A-F]{6}$/.test(c)), 'цвета шкалы разные');
ok(!Core.SCALE.includes(Core.REST), 'цвет отдыха не совпадает со шкалой');
eq(Core.halves({ food: 8, sport: 0, rest: 1 }), { l: Core.SCALE[8], r: Core.REST }, 'цвета дня: питание и отдых');
eq(Core.halves({ food: 0, sport: 3, rest: 0 }), { l: '', r: Core.SCALE[3] }, 'цвета дня: только спорт');
eq(Core.halves(undefined), { l: '', r: '' }, 'цвета пустого дня');
ok(Core.rated({ food: 0, sport: 0, rest: 1 }) && !Core.rated({ food: 0, sport: 0, rest: 0 }) && !Core.rated(undefined), 'есть ли оценка');
ok(Core.hasData({ food: 0, sport: 0, rest: 0, f: { a: 1 }, note: '' }) && Core.hasData({ food: 0, sport: 0, rest: 0, f: {}, note: 'x' }) && !Core.hasData(Core.emptyDay()), 'есть ли записи');
eq([['food', 9, 0], ['food', 8, 0], ['food', 7, 0], ['food', 5, 0], ['food', 4, 0], ['sport', 1, 0], ['sport', 0, 1], ['sport', 10, 0]].map((a) => Core.cheerKind(...a)), ['foodHi', 'foodHi', 'foodMid', 'foodMid', 'foodLo', 'sportLo', 'rest', 'sportHi'], 'какие фразы подходят оценке');

// ---------- журнал: очистка ----------
{
  const c = Core.clean(null);
  eq(c, Core.blank(), 'пустой журнал из ничего');
  eq(Core.clean('мусор'), Core.blank(), 'пустой журнал из мусора');
  const dirty = {
    v: 1, pet: { name: '  Пушинка  ', u: 5 }, set: { cheer: 0, u: 2 }, extra: 1,
    groups: { g001: { id: 'g001', name: 'Сон', o: 1, u: 1 }, 'bad id': { name: 'x' }, g002: { name: '   ', o: 2 } },
    factors: {
      f001: { name: 'Плохо спала', emo: '🥱😴', g: 'g001', k: 'yn', o: 1, u: 1 },
      f002: { name: 'Стресс', emo: '', g: 'нет такой', k: 'lv', o: 2, u: 1 },
      f003: { name: '', k: 'yn' },
      f004: { name: 'Убранный', k: 'lv', d: 1, o: 3, u: 1 },
    },
    days: {
      '2026-12-01': { food: 8, sport: 6, rest: 1, f: { f001: 3, f002: 7, f004: 2, nope: 1, f003: 1 }, note: 'привет', u: 9 },
      '2026-12-02': { food: 11, sport: '5', f: { f002: 2 }, note: 5 },
      '2026-13-01': { food: 5 }, 'не дата': { food: 5 }, '2026-12-03': null,
    },
  };
  const x = Core.clean(dirty);
  eq(x.pet, { name: 'Пушинка', u: 5 }, 'имя персонажа из прежних версий бережём');
  eq(x.set, { cheer: 0, u: 2 }, 'настройка поздравлений');
  eq(Object.keys(x.groups), ['g001'], 'остались только правильные группы');
  eq(Object.keys(x.factors), ['f001', 'f002', 'f004'], 'остались только факторы с названием');
  eq(x.factors.f001.emo, '🥱', 'значок — один знак');
  eq(x.factors.f002.g, '', 'несуществующая группа сброшена');
  eq(x.factors.f004.d, 1, 'убранный фактор помнится');
  eq(x.days['2026-12-01'], { food: 8, sport: 0, rest: 1, f: { f001: 3, f002: 1, f004: 2 }, note: 'привет', u: 9 }, 'день: отдых без оценки спорта, сила факторов в пределах');
  eq(x.days['2026-12-02'], { food: 0, sport: 0, rest: 0, f: { f002: 2 }, note: '', u: 0 }, 'день: плохие оценки сброшены');
  eq(Object.keys(x.days), ['2026-12-01', '2026-12-02'], 'плохие даты отброшены');
  eq(Core.clean(x), x, 'повторная очистка ничего не меняет');
  ok(!('pet' in Core.clean({ pet: { name: '' } })) && !('pet' in Core.blank()) && !('pet' in Core.clean({ pet: 5 })), 'имени нет — и записи о нём нет');
  eq(Core.firstGlyph('👨‍👩‍👧 семья'), '👨‍👩‍👧', 'составной значок целиком');
}

// ---------- объединение копий ----------
{
  const a = Core.blank(), b = Core.blank();
  a.factors.f001 = { id: 'f001', name: 'Сон', emo: '', g: '', k: 'yn', o: 1, u: 10 };
  b.factors.f001 = { id: 'f001', name: 'Плохой сон', emo: '', g: '', k: 'yn', o: 1, u: 20 };
  b.factors.f002 = { id: 'f002', name: 'Стресс', emo: '', g: '', k: 'lv', o: 2, u: 5 };
  a.days['2026-12-01'] = { food: 5, sport: 5, rest: 0, f: { f001: 1 }, note: 'a', u: 100 };
  b.days['2026-12-01'] = { food: 9, sport: 0, rest: 1, f: {}, note: 'b', u: 50 };
  a.days['2026-12-02'] = { food: 3, sport: 0, rest: 0, f: {}, note: '', u: 10 };
  b.days['2026-12-02'] = { food: 0, sport: 0, rest: 0, f: { f002: 3 }, note: '', u: 30 };
  b.days['2026-12-03'] = { food: 7, sport: 7, rest: 0, f: {}, note: '', u: 1 };
  a.pet = { name: 'А', u: 1 }; b.pet = { name: 'Б', u: 2 };
  const m = Core.merge(a, b), m2 = Core.merge(b, a);
  eq(m, m2, 'объединение не зависит от порядка');
  eq(m.factors.f001.name, 'Плохой сон', 'фактор: побеждает более поздняя правка');
  ok(m.factors.f002, 'новый фактор добавился');
  eq(m.days['2026-12-01'].food, 5, 'день: побеждает более поздняя правка (a)');
  eq(m.days['2026-12-02'], b.days['2026-12-02'], 'день: побеждает более поздняя правка (b), даже если оценку сняли');
  ok(m.days['2026-12-03'], 'новый день добавился');
  eq(m.pet.name, 'Б', 'имя: более позднее');
  eq([Core.merge({ pet: { name: 'А', u: 1 } }, {}).pet, Core.merge({}, { pet: { name: 'Б', u: 0 } }).pet, Core.merge({}, {}).pet], [{ name: 'А', u: 1 }, { name: 'Б', u: 0 }, undefined], 'имя есть только в одной копии — не теряется');
  eq(Core.merge(m, a), m, 'повторное вливание ничего не меняет');
  // один и тот же фактор завели на двух устройствах — после объединения он один, отметки обоих на месте
  const one = Core.clean({ groups: { gAAA1: { id: 'gAAA1', name: 'Сон', o: 1, u: 1 } }, factors: { fAAA1: { id: 'fAAA1', name: 'Плохо спала', emo: '🥱', g: 'gAAA1', k: 'yn', o: 1, u: 1 } }, days: { '2026-12-01': { food: 5, f: { fAAA1: 1 }, u: 1 } } });
  const two = Core.clean({ groups: { gBBB1: { id: 'gBBB1', name: 'сон ', o: 1, u: 2 } }, factors: { fBBB1: { id: 'fBBB1', name: 'плохо спала', emo: '😴', g: 'gBBB1', k: 'lv', o: 1, u: 2 } }, days: { '2026-12-02': { food: 6, f: { fBBB1: 3 }, u: 1 } } });
  const j = Core.merge(one, two);
  const byId = (d) => JSON.stringify(d, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v));
  eq(byId(Core.merge(two, one)), byId(j), 'одинаковые факторы: порядок объединения не важен');
  eq([Core.factors(j).length, Object.values(j.groups).filter((g) => !g.d).length], [1, 1], 'одинаковые факторы и группы с двух устройств — по одному');
  eq([j.days['2026-12-01'].f, j.days['2026-12-02'].f], [{ fAAA1: 1 }, { fAAA1: 3 }], 'отметки обоих устройств — у одного фактора');
  eq(j.factors.fAAA1.g, 'gAAA1', 'и он в своей группе');
  eq([Core.merge(j, two), Core.merge(j, one)], [j, j], 'и дальше объединять можно сколько угодно');
  eq(Core.mergeStats(one, two).newFactors, 0, 'такой же фактор новым не считается');
  eq(Core.merge(a, Core.blank()), Core.clean(a), 'вливание пустой копии ничего не меняет');
  // вид дня: только из трёх известных; при объединении не теряется
  eq(['flower', 'rings', 'heart', 'half', 5, undefined].map((look) => Core.clean({ set: { cheer: 0, look, u: 3 } }).set), [{ cheer: 0, u: 3, look: 'flower' }, { cheer: 0, u: 3, look: 'rings' }, { cheer: 0, u: 3, look: 'heart' }, { cheer: 0, u: 3 }, { cheer: 0, u: 3 }, { cheer: 0, u: 3 }], 'вид дня: незнакомый отбрасывается');
  const la = { set: { cheer: 1, look: 'heart', u: 5 } }, lb = { set: { cheer: 0, u: 9 } }, lc = { set: { cheer: 1, look: 'rings', u: 7 } };
  eq([Core.merge(la, lb).set, Core.merge(lb, la).set], [{ cheer: 0, u: 9, look: 'heart' }, { cheer: 0, u: 9, look: 'heart' }], 'вид дня выбран на одном устройстве — остаётся');
  eq([Core.merge(la, lc).set.look, Core.merge(lc, la).set.look], ['rings', 'rings'], 'вид дня: побеждает выбранный позже');
  const st = Core.mergeStats(a, b);
  eq(st, { days: 3, newDays: 1, changed: 1, factors: 2, newFactors: 1, from: '2026-12-01', to: '2026-12-03' }, 'что изменится при восстановлении');
  eq(Core.mergeStats(m, a).newDays + Core.mergeStats(m, a).changed + Core.mergeStats(m, a).newFactors, 0, 'после объединения менять нечего');
  eq(J(a.days['2026-12-01']), J({ food: 5, sport: 5, rest: 0, f: { f001: 1 }, note: 'a', u: 100 }), 'объединение не портит исходник');
}

// ---------- факторы ----------
{
  const d = Core.blank();
  d.groups = { g2: { id: 'g2', name: 'Жизнь', o: 2, u: 1 }, g1: { id: 'g1', name: 'Сон', o: 1, u: 1 }, g3: { id: 'g3', name: 'Пустая', o: 3, u: 1 }, g4: { id: 'g4', name: 'Убрана', o: 4, u: 1, d: 1 } };
  d.factors = {
    a: { id: 'a', name: 'Стресс', emo: '', g: 'g2', k: 'lv', o: 3, u: 1 }, b: { id: 'b', name: 'Плохо спала', emo: '', g: 'g1', k: 'yn', o: 1, u: 1 },
    c: { id: 'c', name: 'Без группы', emo: '', g: '', k: 'yn', o: 2, u: 1 }, e: { id: 'e', name: 'Из убранной', emo: '', g: 'g4', k: 'yn', o: 5, u: 1 }, x: { id: 'x', name: 'Убран', emo: '', g: 'g1', k: 'yn', o: 0, u: 1, d: 1 },
  };
  eq(Core.layout(d).map((p) => [p.group ? p.group.name : null, p.items.map((f) => f.id)]), [['Сон', ['b']], ['Жизнь', ['a']], [null, ['c', 'e']]], 'факторы по группам, пустые группы скрыты');
  eq(Core.layout(d, true).map((p) => (p.group ? p.group.name : null)), ['Сон', 'Жизнь', 'Пустая', null], 'все группы, вместе с пустыми');
  eq(Core.nextOrder(d.factors), 6, 'номер по порядку для нового');
  d.days = { '2026-12-01': { food: 1, sport: 1, rest: 0, f: { a: 2 }, note: '', u: 1 }, '2026-12-02': { food: 1, sport: 1, rest: 0, f: { b: 1 }, note: '', u: 1 }, '2026-12-05': { food: 0, sport: 0, rest: 0, f: { a: 3, b: 1 }, note: '', u: 1 } };
  eq(Core.factorDays(d, 'a'), { '2026-12-01': 2, '2026-12-05': 3 }, 'дни с фактором');
  eq(Core.factorDays(d, 'нет'), {}, 'дни с несуществующим фактором');
}

// ---------- серии ----------
{
  const d = Core.blank();
  const day = (date, food, sport, rest) => { d.days[date] = { food, sport, rest: rest ? 1 : 0, f: {}, note: '', u: 1 }; };
  day('2026-12-10', 8, 8); day('2026-12-11', 7, 0, 1); day('2026-12-12', 9, 7); day('2026-12-13', 6, 0, 1); day('2026-12-14', 7, 9); day('2026-12-15', 0, 0, 1);
  eq(Core.streakLog(d, '2026-12-15'), 6, 'дней подряд с оценкой');
  eq(Core.streakLog(d, '2026-12-16'), 0, 'нет оценки — серии нет');
  eq(Core.streakFood(d, '2026-12-12'), 3, 'питание 7+ подряд');
  eq(Core.streakFood(d, '2026-12-14'), 1, 'питание: шестёрка рвёт серию');
  eq(Core.streakFood(d, '2026-12-15'), 0, 'питание: день без оценки');
  eq(Core.streakSport(d, '2026-12-14'), 3, 'тренировки 7+ подряд, отдых не рвёт и не считается');
  eq(Core.streakSport(d, '2026-12-15'), 0, 'серия тренировок не заканчивается днём отдыха');
  eq(Core.milestone(d, '2026-12-12', ['food', 'log']), { kind: 'food', n: 3 }, 'круглая серия: питание');
  day('2026-12-09', 8, 4);
  eq(Core.streakSport(d, '2026-12-14'), 3, 'слабая тренировка рвёт серию');
  eq(Core.milestone(d, '2026-12-14', ['sport', 'log']), { kind: 'sport', n: 3 }, 'круглая серия: спорт');
  eq(Core.milestone(d, '2026-12-15', ['log']), { kind: 'log', n: 7 }, 'круглая серия: неделя отметок');
  eq(Core.milestone(d, '2026-12-13', ['food', 'sport']), null, 'некруглая серия — ничего');
  eq(Core.ratedCount(d), 7, 'всего дней с оценкой');
  ok(Object.values(Core.MILESTONES).every((a) => a.every((x, i) => i === 0 || x > a[i - 1])), 'пороги серий идут по возрастанию');
}

// ---------- после полуночи ----------
eq(Core.nightDate(new Date(2026, 11, 20, 0, 5)), '2026-12-19', 'в 0:05 — вчерашний день');
eq(Core.nightDate(new Date(2026, 11, 20, 3, 59)), '2026-12-19', 'в 3:59 — вчерашний день');
eq(Core.nightDate(new Date(2026, 11, 20, 4, 0)), '', 'в 4:00 — уже сегодня');
eq(Core.nightDate(new Date(2026, 11, 20, 23, 59)), '', 'вечером — сегодня');
eq(Core.nightDate(new Date(2027, 0, 1, 1, 0)), '2026-12-31', 'в новогоднюю ночь — 31 декабря');

// ---------- о чём заметка ----------
for (const [t, k] of [
  ['Болит голова', 'pain'], ['Страшно устала', 'tired'], ['было страшно', 'worry'], ['голова болит с утра', 'pain'], ['Не болит голова', null], ['голова перестала болеть', null], ['боль прошла', null],
  ['Устала', 'tired'], ['не устала', null], ['очень устала, но день рождения был чудесный', 'tired'], ['Плохо спала', 'nosleep'], ['Хороший сон', 'gladsleep'],
  ['Болею', 'sick'], ['Месячные', 'period'], ['Стресс', 'worry'], ['Много работы', 'work'], ['не выспалась', 'nosleep'],
  ['выспалась', 'gladsleep'], ['наконец-то выспалась!', 'gladsleep'], ['пробежка 5 км', 'run'], ['не пошла на пробежку', null], ['пропустила тренировку', null],
  ['тренировка в зале', 'workout'], ['день рождения у мамы', 'party'], ['сегодня др', null], ['ела йогурт', null], ['йога утром', 'yoga'],
  ['больше воды', null], ['большой день', null], ['болтали с подругой', 'friends'], ['бесплатно', null], ['бегемот', null],
  ['купила платье', 'gift'], ['море и закат', 'walk'], ['гуляли по пляжу', 'walk'], ['кот смешной', 'pet'], ['который час', null],
  ['смотрели фильм', 'film'], ['вкусный торт', 'yum'], ['пили какао под пледом', 'cozy'], ['читала книгу', 'study'], ['убралась дома', 'home'],
  ['работала до ночи', 'work'], ['счастлива', 'joy'], ['рада', 'joy'], ['не рада', null], ['люблю', 'love'],
  ['свидание', 'love'], ['плакала', 'sad'], ['грустно', 'sad'], ['обидно', 'sad'], ['бесит всё', 'angry'],
  ['злая', 'angry'], ['злаки', null], ['переживаю', 'worry'], ['боюсь экзамена', 'worry'], ['каток', 'skate'],
  ['на коньках', 'skate'], ['переела вечером', 'over'], ['сорвалась на сладкое', 'over'], ['тренировка сорвалась', null], ['голова прошла', null],
  ['поезд', 'trip'], ['отпуск!!!', 'trip'], ['танцевала', 'music'], ['', null], ['asdf', null],
  ['купила билеты', 'gift'], ['температура 38', 'sick'], ['температура прошла', null], ['нет сил', 'tired'], ['без сил', 'tired'],
  ['не было сил', 'tired'], ['завтрак овсянка', null], ['паста', null], ['вода 2 литра', null], ['10000 шагов', 'walk'],
  ['хорошо', 'joy'], ['нехорошо', null], ['мама приехала', 'friends'], ['папка', null], ['ничего не болит', null],
  ['другая', null], ['гости', 'friends'], ['Спала плохо', 'nosleep'], ['почти не спала', 'nosleep'], ['стирка и уборка', 'home'],
  ['Кофе с подругой', 'friends'], ['давление', null], ['чай', 'cozy'], ['начала курс английского', 'study'], ['Прогуляла тренировку', null],
  ['прогулялась', 'walk'], ['зала', 'workout'], ['сорвалась на мужа', 'angry'], ['спокойно', 'joy'], ['вместо тренировки кино', 'film'],
  ['тренировка отменилась', null], ['весь день болит живот', 'pain'], ['живот больше не болит, ура!', 'joy'], ['ни капли не устала', null], ['ходила к врачу', null],
  ['долго не могла уснуть', 'nosleep'], ['день рождения подруги', 'party'], ['дня рождения не было', null], ['новый год на море', 'party'], ['смотрела на закат', 'walk'],
  ['ездили на море, устала', 'tired'], ['ПОБЕГАЛА В ПАРКЕ', 'run'], ['сделала зарядку', 'workout'], ['растяжка перед сном', 'yoga'], ['потанцевали с мужем', 'music'],
  ['🏃‍♀️', null], ['обычный день', null], ['стресс на работе', 'worry'], ['работы не было', null],
  ['умер дедушка', 'loss'], ['дедушка умер от болезни', 'loss'], ['похороны', 'loss'], ['кот умер', 'loss'], ['умерла от смеха', null], ['умираю от смеха', null],
  ['не хочу жить', 'dark'], ['иногда хочется умереть', 'dark'], ['больше не хочу жить', 'dark'], ['не хочу жить в общежитии', null], ['не хочу так жить', 'sad'],
  ['мама заболела', 'kin'], ['у кота температура', 'kin'], ['мама в больнице', 'kin'], ['болит голова, мама приехала', 'pain'], ['переживаю за маму', 'worry'],
  ['ничего не ела', 'hungry'], ['сегодня почти ничего не ела с утра', 'hungry'], ['ничего не ела после шести', null], ['ничего не ела сладкого', null], ['не ела сладкое', null], ['интервальное голодание', null],
  ['развод', 'sad'], ['ненавижу себя', 'sad'], ['всё плохо', 'sad'], ['ужасно устала', 'tired'], ['страшно вкусно', 'yum'], ['было страшно', 'worry'], ['подруга не пришла', null],
]) eq(Topics.of(t), k, 'тема заметки: «' + t + '»');
eq(['Плохо спала', 'Хороший сон', 'Болею', 'Устала', 'Месячные', 'Стресс', 'Много работы'].map(Topics.of), ['nosleep', 'gladsleep', 'sick', 'tired', 'period', 'worry', 'work'], 'готовые факторы приложение понимает');
eq([['', 'привет'], ['Устала', 'Устала. Болит голова'], ['бег', 'бегала'], ['море и сон', 'море, кафе и сон'], ['x y', 'x'], ['день', 'день']].map((a) => Topics.added(...a)), ['привет', '. Болит голова', 'бегала', ', кафе', '', ''], 'что дописали в заметке');
ok(['dark', 'loss', 'kin', 'sad', 'hungry'].every((k) => PHRASES['n_' + k].every((x) => !/ура|молод|здорово|круто|!$/i.test(x))), 'на тяжёлое — без веселья и восклицаний');
ok(Topics.keys.every((k) => PHRASES['n_' + k]) && Object.keys(PHRASES).filter((k) => k.startsWith('n_')).every((k) => Topics.keys.includes(k.slice(2))), 'у каждой темы заметки есть фразы, лишних нет');
{
  const long = 'слово за словом и так далее '.repeat(80), t = Date.now();
  for (let i = 0; i < 20; i++) Topics.of(long);
  ok(Date.now() - t < 1500, 'длинная заметка разбирается быстро');
}

// ---------- фразы без повторов ----------
{
  let s = 1;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (const size of [1, 2, 3, 7, 10]) {
    const bag = {}, seq = [];
    for (let i = 0; i < size * 40; i++) seq.push(Core.draw(bag, size, rnd));
    let fine = seq.every((x) => Number.isInteger(x) && x >= 0 && x < size);
    for (let i = 1; i < seq.length && size > 1; i++) if (seq[i] === seq[i - 1]) fine = false;
    for (let i = 0; i + size <= seq.length; i += size) if (new Set(seq.slice(i, i + size)).size !== size) fine = false;
    ok(fine, 'мешок из ' + size + ': без повторов подряд, каждая фраза по разу за круг');
  }
  const bag = { left: [99, -1, 'x', 2], last: 0 };
  ok([0, 1, 2].includes(Core.draw(bag, 3, rnd)), 'испорченный мешок не ломает выбор');
  const b2 = { left: [5, 6] };
  ok(Core.draw(b2, 3, rnd) < 3, 'мешок от длинного списка подходит короткому');
}
for (const [k, list] of Object.entries(PHRASES)) {
  ok(Array.isArray(list) && list.length >= 4, 'фраз «' + k + '» не меньше четырёх');
  ok(list.every((t) => typeof t === 'string' && t.trim() === t && t.length >= 8 && t.length < 150), 'фразы «' + k + '» не пустые и короче 150 знаков');
  ok(new Set(list).size === list.length, 'фразы «' + k + '» не повторяются');
  ok(list.every((t) => !/\s{2}|\s[.,!?]/.test(t)), 'фразы «' + k + '» без лишних пробелов');
}
for (const k of ['foodHi', 'foodMid', 'foodLo', 'sportHi', 'sportMid', 'sportLo', 'rest', 'tap', 'missed', 'jot']) ok(PHRASES[k], 'есть набор фраз «' + k + '»');
for (const k of ['first', 'log', 'food', 'sport']) ok(MILE_TEXT[k] && MILE_TEXT[k][0] && MILE_TEXT[k][1] && (k === 'first' || MILE_TEXT[k][2].length === 3), 'есть текст серии «' + k + '»');
// в женском роде и на «ты»: без «молодец был», «сделал» и обращения на «вы»
ok(Object.values(PHRASES).flat().every((t) => !/\b(Вы|вы|вам|вас|ваш\S*)\b/.test(t) && !/(сделал|пришёл|устал|справился|отметил)([ .,!—]|$)/.test(t)), 'фразы на «ты» и в женском роде');
{
  // говорит приложение, а не персонаж: без «я», «обнимаю», имени и вещей прежней Мелли («коньки» — только в ответ на её катание)
  const all = Object.entries(PHRASES).flatMap(([k, l]) => l.map((t) => [k, t])).concat(Object.values(MILE_TEXT).map((t) => ['серия', t[0] + ' ' + t[1]]));
  const I = /(^|[^а-яё])(я|мне|меня|мной|мой|моя|моё|мои|обнимаю|горжусь|радуюсь|люблю|надеюсь|держу|посылаю|зеваю|бегу)([^а-яё]|$)/i, THING = /шарф|варежк|наушник|макушк|зефир|маршмел|мелли|каток|\{name\}/i;
  eq(all.filter(([, t]) => I.test(t) || THING.test(t)), [], 'во фразах нет персонажа');
  eq(all.filter(([k, t]) => /коньк/i.test(t) && k !== 'n_skate'), [], 'коньки — только в ответ на катание');
}
// дни серии для окна
{
  const doc = Core.blank(), day = (x) => Object.assign(Core.emptyDay(), x);
  for (const [d, x] of [['2026-12-14', { food: 8 }], ['2026-12-15', { sport: 8 }], ['2026-12-16', { rest: 1 }], ['2026-12-17', { sport: 9 }], ['2026-12-18', { rest: 1 }], ['2026-12-19', { sport: 7 }]]) doc.days[d] = day(x);
  eq(Core.streakDays(doc, { kind: 'log', n: 3 }, '2026-12-19'), ['2026-12-17', '2026-12-18', '2026-12-19'], 'дни серии: по порядку');
  eq(Core.streakDays(doc, { kind: 'sport', n: 3 }, '2026-12-19'), ['2026-12-15', '2026-12-17', '2026-12-19'], 'дни тренировок: отдых пропущен');
  eq(Core.streakDays(doc, { kind: 'log', n: 100 }, '2026-12-19', 5).length, 5, 'длинная серия — только последние дни');
}

// ---------- отметка времени правки ----------
{
  const t = Date.UTC(2026, 11, 20, 6), DAY = 86400000;
  ok(Core.stamp && Core.stamp(0, t) === t && Core.stamp(undefined, t) === t && Core.stamp(t - 5, t) === t, 'обычная правка — время по часам');
  ok(Core.stamp && Core.stamp(t, t) === t + 1 && Core.stamp(t + 2 * DAY, t) === t + 2 * DAY + 1, 'часы раньше спешили — отметка всё равно позже прежней');
  const st = Core.stamp || ((w, n) => n), D = '2026-12-20', day = (food, u) => ({ food, sport: 0, rest: 0, f: {}, note: '', u }), doc = (x) => Object.assign(Core.blank(), { days: { [D]: x } });
  // телефон спешил на два дня, поставили 3; часы поправили, исправили на 9
  const old = doc(day(3, t + 2 * DAY)), fixed = doc(day(9, st(t + 2 * DAY, t)));
  eq([Core.merge(fixed, old).days[D].food, Core.merge(old, fixed).days[D].food], [9, 9], 'прежняя копия не возвращает исправленную оценку, порядок объединения не важен');
  // второе устройство с верными часами: запись с будущей датой пришла к нему из копии и правится там
  const two = Core.merge(doc(day(5, t - DAY)), old);
  eq(two.days[D].food, 3, 'на втором устройстве победила более поздняя отметка');
  two.days[D].food = 7; two.days[D].u = st(two.days[D].u, t + 1000);
  eq([Core.merge(old, two).days[D].food, Core.merge(two, old).days[D].food], [7, 7], 'правка на втором устройстве побеждает на обоих');
  // записи с двух устройств с обычными отметками складываются как раньше; дни из будущего не пропадают
  const a = doc(day(6, t)), b = doc(day(8, t + 60000));
  a.days['2027-02-01'] = day(4, t + 40 * DAY);
  const m = Core.merge(a, b);
  eq([m.days[D].food, m.days['2027-02-01'].food, m.days['2027-02-01'].u], [8, 4, t + 40 * DAY], 'обычное объединение прежнее, запись с будущей датой цела');
}

// ---------- копия в облаке ----------
{
  const DAY = 86400000, t0 = Date.UTC(2026, 11, 20, 6);
  ok(Core.hash('') === Core.hash('') && Core.hash('a') !== Core.hash('b') && /^[0-9a-z]+$/.test(Core.hash('проверка')), 'отпечаток: одинаковый для одинакового, разный для разного');
  ok(Core.hash(JSON.stringify({ a: 1, b: [2, 3] })) === Core.hash(JSON.stringify({ a: 1, b: [2, 3] })), 'отпечаток журнала повторяется');
  ok(Core.cloudDue(null, t0, 'h1', true) && Core.cloudDue({}, t0, 'h1', true), 'первая копия — сразу');
  ok(!Core.cloudDue(null, t0, 'h1', false), 'пустой журнал не сохраняется');
  ok(!Core.cloudDue({ at: t0, hash: 'h1' }, t0 + 30 * DAY, 'h1', true), 'записи не менялись — копия не нужна и через месяц');
  ok(!Core.cloudDue({ at: t0, hash: 'h1' }, t0 + 6 * DAY + 23 * 3600000, 'h2', true), 'записи менялись, но недели не прошло — рано');
  ok(Core.cloudDue({ at: t0, hash: 'h1' }, t0 + 7 * DAY, 'h2', true), 'записи менялись и прошла неделя — пора');
  ok(Core.cloudDue({ at: t0, hash: 'h1' }, t0 - 8 * DAY, 'h2', true), 'часы перевели назад больше чем на неделю — пора');
  ok(Core.WEEK_MS === 7 * DAY, 'неделя — семь суток');
  const IP = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15', MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15';
  ok(Core.devKind(IP, 5) === 'iPhone' && Core.devKind(MAC, 0) === 'Mac' && Core.devKind(MAC, 5) === 'iPad' && Core.devKind('Mozilla/5.0 (Linux; Android 14)', 5) === 'Android' && Core.devKind('', 0) === 'Компьютер', 'вид устройства: iPhone, Mac, iPad (называет себя Mac), Android, компьютер');
  ok(Core.copyName('iPhone', 'aB3dE9') === 'iphone-aB3dE9.json' && Core.copyName('Компьютер', 'x/../y') === 'pc-xy.json' && /^[a-z]+-[A-Za-z0-9]*\.json$/.test(Core.copyName('iPad', '../../etc')), 'имя копии — только буквы и цифры');
  const a = Core.blank(), b = Core.blank();
  a.days['2026-12-01'] = Object.assign(Core.emptyDay(), { food: 7, u: 100 });
  a.days['2026-12-02'] = Object.assign(Core.emptyDay(), { food: 3, u: 100 });
  b.days['2026-12-02'] = Object.assign(Core.emptyDay(), { food: 9, u: 200 });
  b.days['2026-12-03'] = Object.assign(Core.emptyDay(), { sport: 6, u: 100 });
  const m = Core.mergeAll([a, b]);
  ok(m.days['2026-12-01'].food === 7 && m.days['2026-12-02'].food === 9 && m.days['2026-12-03'].sport === 6, 'копии с двух устройств складываются: по дню побеждает более поздняя правка');
  ok(Object.keys(Core.mergeAll([]).days).length === 0 && JSON.stringify(Core.mergeAll([a]).days) === JSON.stringify(Core.clean(a).days), 'ни одной копии — пустой журнал, одна — она сама');
}

// значки — нужного размера; в приложении не осталось прежнего персонажа
{
  const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
  for (const [f, w] of [['apple-touch-icon.png', 180], ['icon-192.png', 192], ['icon-512.png', 512], ['icon-maskable-512.png', 512]]) {
    const b = fs.readFileSync(path.join(root, f));
    eq([b.readUInt32BE(16), b.readUInt32BE(20)], [w, w], 'размер значка ' + f);
  }
  for (const f of ['index.html', 'manifest.webmanifest']) ok(!/Мелли|маршмеллоу|\bZef\b|\bzef\b/i.test(fs.readFileSync(path.join(root, f), 'utf8')), 'прежнего персонажа нет: ' + f);
}

console.log(bad ? '\nНе сошлось: ' + bad + ' из ' + n : 'Всё прошло (' + n + ' проверок)');
process.exit(bad ? 1 : 0);
