// Значки приложения: кружок дня — мятная и сиреневая половинки. Рисует браузер из одного SVG.
// Запуск: node tools/icons.js — пересобрать apple-touch-icon.png, icon-192.png, icon-512.png, icon-maskable-512.png
const { chromium } = require('playwright');
const path = require('path');
const ROOT = path.join(__dirname, '..');
// k — размер кружка: у «maskable» телефон сам обрезает края, поэтому кружок меньше
const svg = (k) => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 180" width="100%" height="100%" style="display:block"><defs>'
  + '<linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4A3594"/><stop offset="1" stop-color="#1D1440"/></linearGradient>'
  + '<linearGradient id="l" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#A6EBC9"/><stop offset="1" stop-color="#5CC79A"/></linearGradient>'
  + '<linearGradient id="r" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#D9C8FF"/><stop offset="1" stop-color="#9A7DF0"/></linearGradient></defs>'
  + '<rect width="180" height="180" fill="url(#bg)"/><g transform="translate(90 90) scale(' + k + ') translate(-90 -90)"><path d="M86 36A54 54 0 0 0 86 144z" fill="url(#l)"/><path d="M94 36A54 54 0 0 1 94 144z" fill="url(#r)"/></g></svg>';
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
