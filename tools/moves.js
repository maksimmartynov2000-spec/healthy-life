// Снимает движения Мелли в настоящей сцене «Сегодня» — с катком и облачком, — чтобы посмотреть их покадрово.
// Половина ошибок видна только так: жест спрятался за облачком, варежка закрыла лицо, макушку срезало краем.
// Запуск: node tools/moves.js                      — все движения, по 24 кадра (около минуты)
//         node tools/moves.js "axel hug" n=12 x=2  — только эти, по 12 кадров, вдвое крупнее
// Лист на каждое движение → .work/moves/<движение>.png. Все настройки — в tools/moves.md.
// Снимается собранный index.html: после правки в src сначала python3 tools/build.py. Приложение скрипт не меняет.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2), opt = Object.fromEntries(args.filter((a) => a.includes('=')).map((a) => [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)]));
const names = args.filter((a) => !a.includes('=')).join(' ').split(/\s+/).filter(Boolean);
const KNOWN = ['n', 'x', 'from', 'to', 'mood', 'say', 'side', 'wide', 'cols', 'size', 'hour', 'out', 'html', 'into', 'at'];
const extra = Object.keys(opt).filter((k) => !KNOWN.includes(k));
if (extra.length) { console.error('Не знаю настройку: ' + extra.join(', ') + '. Есть: ' + KNOWN.join(', ')); process.exit(1); }
const num = (k, d) => { const v = opt[k] === undefined ? d : +opt[k]; if (!Number.isFinite(v)) { console.error('Нужно число: ' + k + '=' + opt[k]); process.exit(1); } return v; };
const N = Math.max(1, Math.round(num('n', 24))), X = num('x', 1), COLS = Math.max(1, Math.round(num('cols', 12))), HOUR = num('hour', 14);
const OUT = path.resolve(ROOT, opt.out || '.work/moves'), HTML = path.resolve(ROOT, opt.html || 'index.html');
const [W, H] = (opt.size || '428x926').split('x').map(Number);
const SAY = opt.say || 'Хороший, ровный день. Держим курс.'; // две строки: сколько места облачко занимает обычно
const START = 1.2; // с какой секунды её жизни начинать: уже стоит спокойно и не моргает
const WORKERS = 3; // больше — процессор не успевает: 3D здесь рисует он

// с каким настроением движение бывает на оценку (как в Cheer.score); остальное — из самого приложения (React.topics)
const MOOD = { love: 'hug bighug comfort offer', care: 'sigh cheek slip sit', joy: 'axel leap turn swan spin clap hop dance glide like nod shrug yawn cocoa' };

async function today(browser) { // «Сегодня» без заставки: время, записи и день — вымышленные
  const page = await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: X, timezoneId: 'Asia/Makassar', locale: 'ru-RU' })).newPage();
  page.on('pageerror', (e) => { console.error('Ошибка на странице: ' + e.message); process.exitCode = 1; });
  await page.addInitScript((h) => {
    window.__now = new Date('2026-12-20T00:00:00+08:00').getTime() + h * 3600e3;
    window.__noSw = window.__noSplash = window.__noFit = window.__zefKeep = true;
    localStorage.setItem('bal:started', '1');
  }, HOUR);
  await page.goto('file://' + HTML);
  await page.waitForFunction(() => Zef.live, null, { timeout: 15000 });
  await page.waitForTimeout(400);
  return page;
}

(async () => {
  if (!fs.existsSync(HTML)) throw new Error('нет файла ' + HTML + ' — сначала python3 tools/build.py');
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  try {
    const first = await today(browser);
    const have = await first.evaluate(() => {
      const mood = {};
      for (const [acts, m] of Object.values(React.topics)) for (const a of acts) mood[a] = mood[a] || m;
      return { d: Object.fromEntries(Zef.acts.map((k) => [k, ZEF_ACTS[k].d])), mood, moods: Object.keys(ZEF_MOODS) };
    });
    for (const m in MOOD) for (const a of MOOD[m].split(' ')) have.mood[a] = m;
    const lost = names.filter((k) => !have.d[k]);
    if (lost.length) throw new Error('нет такого движения: ' + lost.join(', ') + '\nЕсть: ' + Object.keys(have.d).join(' '));
    if (opt.into && !have.d[opt.into]) throw new Error('нет такого движения: ' + opt.into);
    if (opt.mood && !have.moods.includes(opt.mood)) throw new Error('нет такого настроения: ' + opt.mood + '\nЕсть: ' + have.moods.join(' '));
    const list = names.length ? [...new Set(names)] : Object.keys(have.d).filter((k) => k !== 'ride'); // ride — только для заставки: едет вдоль шкалы
    const queue = list.slice();

    const work = async (page) => {
      const box = await page.locator('#tswipe .scene').boundingBox();
      const clip = { x: Math.round(box.x), y: Math.round(box.y), width: Math.round(opt.wide === '1' ? box.width : Math.min(box.width, 206)), height: Math.round(box.height) };
      const sheet = await page.context().newPage(); // сюда складываем кадры в один лист
      for (let k; (k = queue.shift());) {
        const from = num('from', 0), to = num('to', have.d[k] + 0.2), dt = N > 1 ? (to - from) / (N - 1) : 0, shots = [], AT = num('at', have.d[k] / 2);
        let cut = !opt.into; // into — чем прервать, at — на какой секунде
        await page.bringToFront();
        await page.evaluate(([k, mood, say, side, start]) => {
          SAY = { d: shownDay(), text: say }; document.querySelector('#say').textContent = nb(say); sayFit();
          Zef.run(); Zef.mount(document.querySelector('#tswipe .pet .zef'), { mood: 'idle', idle: false }); Zef.seek(start);
          Zef.play(k, { s: side }); if (mood !== 'idle') Zef.mood(mood);
        }, [k, opt.mood || have.mood[k] || 'idle', SAY, num('side', 1), START]);
        for (let i = 0; i < N; i++) {
          const t = from + i * dt;
          if (!cut && t >= AT) { cut = true; await page.evaluate(([t, k]) => { Zef.seek(t); Zef.play(k); }, [START + AT, opt.into]); }
          await page.evaluate((t) => Zef.seek(t), START + t);
          shots.push([t.toFixed(2), 'data:image/jpeg;base64,' + (await page.screenshot({ type: 'jpeg', quality: 90, clip })).toString('base64')]);
        }
        const cols = Math.min(COLS, N);
        await sheet.setViewportSize({ width: cols * clip.width, height: Math.ceil(N / cols) * clip.height });
        await sheet.setContent('<style>body{margin:0;background:#0F0C19;display:grid;grid-template-columns:repeat(' + cols + ',' + clip.width + 'px)}div{position:relative;height:' + clip.height + 'px}img{width:100%;height:100%;display:block}b{position:absolute;left:6px;top:4px;font:700 13px sans-serif;color:#FFFF78;text-shadow:0 0 3px #140A28,0 0 3px #140A28,0 0 3px #140A28}</style>'
          + shots.map(([t, src], i) => '<div><img src="' + src + '"><b>' + (i ? '' : k + ' ') + t + '</b></div>').join(''));
        await sheet.evaluate(() => Promise.all([...document.images].map((x) => x.decode())));
        await sheet.screenshot({ path: path.join(OUT, k + (opt.into ? '-' + opt.into : '') + '.png') });
      }
      await page.context().close();
    };
    const pages = [first, ...await Promise.all(Array.from({ length: Math.min(WORKERS, list.length) - 1 }, () => today(browser)))];
    await Promise.all(pages.map(work));
    console.log('движений: ' + list.length + ', кадров на каждое: ' + N + ' → ' + path.relative(process.cwd(), OUT) + '/');
  } finally { await browser.close(); }
})().catch((e) => { console.error(e.message); process.exit(1); });
