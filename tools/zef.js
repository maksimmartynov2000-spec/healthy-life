// Снимает Мелли с её же 3D-модели (src/js/21-zef.js): готовые картинки настроений и значки приложения.
// Запуск: node tools/zef.js          — картинки (src/js/19-stills.js) и значки
//         node tools/zef.js stills   — только картинки;   node tools/zef.js icons — только значки
//         node tools/zef.js strip "axel spin" 10 — раскадровка движений: 10 кадров на каждое → .work/strip.png
//         node tools/zef.js sheet "idle@0 act:axel@1.4 …" — лист кадров для себя → .work/zef.png (настроение или act:движение @ секунда)
// После правки модели — запустить обязательно: картинка стоит на месте живой Мелли, пока та не запустилась,
// и должна совпадать с её первым кадром (следит tools/check.js, раздел zef).
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..');
const MOODS = ['idle', 'joy', 'cheer', 'love', 'care', 'sleep'];
const src = ['20-moves.js', '21-zef.js'].map((f) => fs.readFileSync(path.join(ROOT, 'src', 'js', f), 'utf8')).join('\n');
const what = process.argv[2] || 'all';

// снять кадр: поле W × H точек, рамка Мелли — px точек в единице, лёд под ней в точке (ox, oy)
async function shot(page, o) {
  return page.evaluate(async (o) => {
    const box = document.createElement('div');
    box.dataset.zefbox = '';
    box.style.cssText = 'position:absolute;left:0;top:0;width:' + o.W + 'px;height:' + o.H + 'px';
    const F = window.__FRAME, w = F.w * o.px, h = F.h * o.px;
    box.innerHTML = '<span class="zef" style="position:absolute;width:' + w + 'px;height:' + h + 'px;left:' + (o.ox - w / 2) + 'px;top:' + (o.oy + F.g * o.px - h) + 'px"></span>';
    document.body.appendChild(box);
    const el = box.firstChild;
    if (!Zef.mount(el, { mood: o.mood || 'idle', idle: false })) throw new Error('не запустилась: ' + Zef.err);
    if (o.act) Zef.play(o.act, {});
    if (!Zef.seek(o.t || 0)) throw new Error('не нарисовалась: ' + Zef.err);
    const cv = box.querySelector('canvas'), out = document.createElement('canvas'), k = o.k || 1;
    if (Math.abs(cv.width - o.W) > 2 || Math.abs(cv.height - o.H) > 2) throw new Error('холст урезан: ' + cv.width + '×' + cv.height + ' вместо ' + o.W + '×' + o.H);
    out.width = Math.round(o.W * k); out.height = Math.round(o.H * k);
    const c = out.getContext('2d');
    c.imageSmoothingQuality = 'high';
    if (o.bg) o.bg.forEach((g) => { // фон значка: радиальный градиент [x, y, r, [доля, цвет]…] в долях поля
      const r = c.createRadialGradient(g[0] * out.width, g[1] * out.height, 0, g[0] * out.width, g[1] * out.height, g[2] * out.width);
      g[3].forEach(([p, col]) => r.addColorStop(p, col));
      c.fillStyle = r; c.fillRect(0, 0, out.width, out.height);
    });
    c.drawImage(cv, 0, 0, out.width, out.height);
    const url = out.toDataURL(o.type || 'image/webp', o.q || 0.86);
    Zef.drop(el);
    box.remove();
    return url;
  }, o);
}

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1300, height: 1300 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => { console.error(e.message); process.exitCode = 1; });
  await page.setContent('<body style="margin:0"></body>');
  await page.evaluate((s) => {
    window.__noFit = true; // снимаем во всю чёткость: подбор числа точек — только для телефона
    window.__zefKeep = 1; window.REDUCED = () => false;
    const el = document.createElement('script');
    el.textContent = 'const ZEF_STILL = {};\n' + s + '\nwindow.Zef = Zef; window.__FRAME = FRAME;';
    document.head.appendChild(el);
  }, src);

  if (what === 'all' || what === 'stills') {
    const F = await page.evaluate(() => window.__FRAME), PX = 400; // точек в единице; в файл — вдвое меньше: края ровнее
    let out = '// Готовые картинки Мелли: сняты с её 3D-модели командой node tools/zef.js — руками не править.\nconst ZEF_STILL = {\n', kb = 0;
    for (const mood of MOODS) {
      const url = await shot(page, { mood, W: F.w * PX, H: F.h * PX, px: PX, ox: F.w / 2 * PX, oy: (F.h - F.g) * PX, k: 0.5 });
      out += '  ' + mood + ": '" + url + "',\n";
      kb += url.length / 1024;
    }
    fs.writeFileSync(path.join(ROOT, 'src', 'js', '19-stills.js'), out + '};\n');
    console.log('картинки:', MOODS.length, 'шт.,', Math.round(kb), 'КБ');
  }
  if (what === 'all' || what === 'icons') {
    // крупно лицо и шарф: на экране «Домой» значок — около сантиметра
    for (const [file, size, k] of [['apple-touch-icon.png', 180, 1], ['icon-192.png', 192, 1], ['icon-512.png', 512, 1], ['icon-maskable-512.png', 512, 0.8]]) {
      const S = 1024, px = 700 * k;
      const url = await shot(page, { mood: 'joy', W: S, H: S, px, ox: S * 0.5, oy: S * 0.5 + 1.42 * px, k: size / S, type: 'image/png',
        bg: [[0.32, 0, 1.15, [[0, '#8069DA'], [0.45, '#4A3A94'], [1, '#1F1840']]], [0.5, 0.5, 0.52, [[0, 'rgba(255,214,240,.34)'], [1, 'rgba(255,214,240,0)']]]] });
      fs.writeFileSync(path.join(ROOT, file), Buffer.from(url.split(',')[1], 'base64'));
      console.log(file, size);
    }
  }
  if (what === 'sheet') {
    const items = (process.argv[3] || 'idle joy cheer love sleep').split(/\s+/), H = +(process.argv[4] || 300);
    await page.setViewportSize({ width: 1500, height: 900 });
    const urls = [];
    for (const it of items) {
      const [k, t] = it.split('@'), a = k.startsWith('act:'), px = H / 2.35;
      urls.push([it, await shot(page, { mood: a ? 'idle' : k, act: a ? k.slice(4) : '', t: +t || 0, W: H * 0.95, H, px, ox: H * 0.475, oy: H - 0.35 * px, type: 'image/png' })]);
    }
    await page.setContent('<body style="margin:8px;background:#1C1636;color:#cbb8ff;font:13px sans-serif;display:flex;flex-wrap:wrap;gap:6px">' + urls.map(([n, u]) => '<div style="background:#2A2052;border-radius:12px;padding:4px">' + n + '<br><img src="' + u + '"></div>').join('') + '</body>');
    fs.mkdirSync(path.join(ROOT, '.work'), { recursive: true });
    await page.screenshot({ path: path.join(ROOT, '.work', 'zef.png'), fullPage: true });
    console.log('.work/zef.png');
  }
  if (what === 'strip') { // раскадровка движений: по строке на движение
    const items = (process.argv[3] || '').split(/\s+/).filter(Boolean), N = +(process.argv[4] || 10), H = +(process.argv[5] || 210), WD = 1.06, rows = [];
    await page.setViewportSize({ width: Math.round(N * (H * WD + 4) + 16), height: 900 });
    const D = await page.evaluate(() => { const o = {}; for (const k in ZEF_ACTS) o[k] = ZEF_ACTS[k].d; return o; });
    for (const it of items) {
      const [k, mood] = it.split('/'), px = H / 2.5;
      let r = '';
      for (let i = 0; i < N; i++) {
        const t = D[k] * (i + 0.5) / N;
        r += '<div><i>' + t.toFixed(2) + '</i><img src="' + await shot(page, { mood: mood || 'idle', act: k, t, W: H * WD, H, px, ox: H * WD / 2, oy: H - 0.3 * px, type: 'image/png' }) + '"></div>';
      }
      rows.push('<h4>' + it + ' · ' + D[k] + ' с</h4><section>' + r + '</section>');
    }
    await page.setContent('<style>body{margin:8px;background:#1C1636;color:#cbb8ff;font:13px sans-serif}h4{margin:6px 0 2px}section{display:flex;gap:4px}div{background:#2A2052;position:relative}i{position:absolute;font:10px sans-serif}img{display:block}</style>' + rows.join(''));
    await page.screenshot({ path: path.join(ROOT, '.work', 'strip' + (process.argv[6] || '') + '.png'), fullPage: true });
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
