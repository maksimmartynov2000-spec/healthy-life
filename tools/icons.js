// Рисует значок приложения — лунный зайчик на ночном небе.
// Запуск: node tools/icons.js   (нужен Playwright)
// Пишет: apple-touch-icon.png (180), icon-192.png, icon-512.png, icon-maskable-512.png
// Зайчик — тот же, что в приложении (src/js/20-art.js) со стилями из src/style.css.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..');
const art = fs.readFileSync(path.join(ROOT, 'src', 'js', '20-art.js'), 'utf8');
const bunny = vm.runInNewContext(art + '\nbunnySvg("joy still");', {});
const css = fs.readFileSync(path.join(ROOT, 'src', 'style.css'), 'utf8');

// k — во сколько раз рисунок меньше поля (у «маскируемого» значка края обрезаются — рисунок мельче)
function html(size, k) {
  const u = size / 512, w = 316 * k * u, h = w * 1.1;
  const star = (x, y, r, o) => '<i style="position:absolute;left:' + (256 + (x - 256) * k) * u + 'px;top:' + (256 + (y - 256) * k) * u + 'px;width:' + r * u + 'px;height:' + r * u + 'px;border-radius:50%;background:#fff;opacity:' + o + '"></i>';
  return '<style>' + css + 'html,body{margin:0;min-height:0;background:#1C1636}.b-sh{opacity:.7}</style>'
    + '<div style="position:relative;width:' + size + 'px;height:' + size + 'px;overflow:hidden;background:radial-gradient(120% 100% at 30% 0%, #5A46A8 0%, #35286B 42%, #1C1636 100%)">'
    + star(92, 120, 9, 0.8) + star(408, 300, 7, 0.6) + star(150, 60, 5, 0.5) + star(440, 180, 5, 0.45) + star(70, 300, 6, 0.5) + star(330, 64, 4, 0.5)
    + '<svg viewBox="0 0 40 40" style="position:absolute;left:' + (256 + 104 * k) * u + 'px;top:' + (256 - 196 * k) * u + 'px;width:' + 84 * k * u + 'px;height:' + 84 * k * u + 'px;fill:#FFE7B0"><path d="M33 24.5A14.5 14.5 0 0 1 15.5 7 14.5 14.5 0 1 0 33 24.5z"/></svg>'
    + '<div style="position:absolute;left:' + (size - w) / 2 + 'px;top:' + ((size - h) / 2 + 22 * k * u) + 'px;width:' + w + 'px;height:' + h + 'px">' + bunny + '</div></div>';
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const [file, size, k] of [['apple-touch-icon.png', 180, 1], ['icon-192.png', 192, 1], ['icon-512.png', 512, 1], ['icon-maskable-512.png', 512, 0.76]]) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(html(size, k));
    await page.screenshot({ path: path.join(ROOT, file), clip: { x: 0, y: 0, width: size, height: size } });
    console.log(file, size);
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
