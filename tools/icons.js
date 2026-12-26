// Значки приложения: цветок дня — мятные лепестки и сиреневая серединка, как в приветствии. Рисует браузер из одного SVG.
// Запуск: node tools/icons.js — пересобрать apple-touch-icon.png, icon-192.png, icon-512.png, icon-maskable-512.png
const { chromium } = require('playwright');
const path = require('path');
const ROOT = path.join(__dirname, '..');
// лепесток: основание — в середине цветка (0, 0), верхушка — вверх; сначала задние четыре, потом передние
const PETAL = '<path d="M0 2C-15 -10 -23 -24 -23 -40A23 23 0 0 1 23 -40C23 -24 15 -10 0 2z" fill="url(#p)" stroke="#2B7F67" stroke-opacity=".45" stroke-width="1"/>';
const petals = [0, 90, 180, 270, 45, 135, 225, 315].map((a) => '<g transform="rotate(' + a + ')">' + PETAL + '</g>').join('');
// k — размер цветка: у «maskable» телефон сам обрезает края, поэтому цветок меньше
const svg = (k) => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 180" width="100%" height="100%" style="display:block"><defs>'
  + '<linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4A3594"/><stop offset="1" stop-color="#1D1440"/></linearGradient>'
  + '<linearGradient id="p" gradientUnits="userSpaceOnUse" x1="0" y1="-63" x2="0" y2="-10"><stop offset="0" stop-color="#B2F0D3"/><stop offset=".55" stop-color="#74D6A8"/><stop offset="1" stop-color="#2F8A70"/></linearGradient>'
  + '<radialGradient id="c" cx=".36" cy=".3" r=".8"><stop offset="0" stop-color="#EDE4FF"/><stop offset=".5" stop-color="#B9A2FA"/><stop offset="1" stop-color="#8A6CE6"/></radialGradient></defs>'
  + '<rect width="180" height="180" fill="url(#bg)"/><g transform="translate(90 90) scale(' + k + ')">' + petals + '<circle r="23.500" fill="#1B1040" opacity=".28"/><circle r="21.500" fill="url(#c)"/></g></svg>';
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ deviceScaleFactor: 1 });
  for (const [f, w, k] of [['apple-touch-icon.png', 180, 1], ['icon-192.png', 192, 1], ['icon-512.png', 512, 1], ['icon-maskable-512.png', 512, 0.86]]) {
    await p.setViewportSize({ width: w, height: w });
    await p.setContent('<body style="margin:0">' + svg(k) + '</body>');
    await p.screenshot({ path: path.join(ROOT, f) });
    console.log(f);
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
