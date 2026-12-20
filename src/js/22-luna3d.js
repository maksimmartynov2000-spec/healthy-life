// 3D-Луня (версия 4): кадры посчитаны заранее в Blender (tools/luna3d) и лежат сеткой в одном файле WebP рядом
// с index.html. В окне круглой серии она прыгает, в приветствии машет лапкой. Кадры меняются сдвигом ленты
// (только transform, 24 кадра в секунду), сам браузер ничего не считает. Пока файл не загрузился (или не
// загрузится) — плоская Луня. При «уменьшении движения» — первый кадр, без движения.
// Первый кадр каждой ленты — Луня стоит спокойно: на нём анимация начинается и заканчивается.
const L3D = {
  // src — файл; c × r — сетка кадров (по строкам слева направо); n — сколько кадров в деле (остальные — запас);
  // w × h — размер кадра (для пропорций); pause — сколько стоять между повторами, мс
  jump: { src: 'luna-jump.webp', c: 5, r: 7, n: 34, w: 300, h: 335, pause: 700 },
  wave: { src: 'luna-wave.webp', c: 6, r: 8, n: 47, w: 300, h: 321, pause: 0 },
};
const L3D_FPS = 24;
const l3dImg = {};

function l3dLoad(k) {
  if (!l3dImg[k]) {
    const im = new Image();
    const s = { ready: false };
    s.p = new Promise((ok, no) => { im.onload = ok; im.onerror = no; im.src = L3D[k].src; })
      .then(() => (im.decode ? im.decode().catch(() => {}) : 0))
      .then(() => { s.ready = true; });
    s.p.catch(() => {});
    l3dImg[k] = s;
  }
  return l3dImg[k].p;
}
const l3dReady = (k) => !!(l3dImg[k] && l3dImg[k].ready);

// разметка: плоская Луня, а поверх неё — окно в сетку кадров. Класс on — кадры загружены и видны.
function l3dHtml(k, mood) {
  const a = L3D[k];
  return '<span class="l3d' + (l3dReady(k) ? ' on' : '') + '" data-l3d="' + k + '" style="--c:' + a.c + ';--r:' + a.r + ';--ar:' + a.w + '/' + a.h + '">'
    + '<span class="l3d-flat">' + bunnySvg(mood) + '</span>'
    + '<span class="l3d-box"><span class="l3d-r"><img alt="" src="' + a.src + '" draggable="false"></span></span></span>';
}

// показать кадры, когда загрузятся; then — элемент (null, если файл не загрузился)
function l3dMount(el) {
  if (!el) return Promise.resolve(null);
  return l3dLoad(el.dataset.l3d).then(() => { el.classList.add('on'); return el; }, () => null);
}

function l3dStop(el) {
  if (!el) return;
  clearTimeout(el._tm);
  (el._an || []).forEach((x) => x.cancel());
  el._an = null;
}

// проиграть ленту: times — сколько раз (0 — пока элемент на странице), между повторами — pause
function l3dPlay(el, times) {
  if (!el || !el.classList.contains('on') || REDUCED()) return;
  const a = L3D[el.dataset.l3d], r = el.querySelector('.l3d-r'), im = el.querySelector('img');
  if (!r || !im || !r.animate) return;
  l3dStop(el);
  // строки едут вверх, кадры в строке — влево; обе ленты шагами, на одних часах. Последние кадры сетки
  // (запас до полной строки) не показываются: анимация кончается на кадре n и сбрасывается на первый.
  const fr = 1000 / L3D_FPS, row = a.c * fr, all = a.n * fr;
  const rows = r.animate([{ transform: 'translate3d(0,0,0)' }, { transform: 'translate3d(0,-100%,0)' }],
    { duration: row * a.r, easing: 'steps(' + a.r + ', end)' });
  const cols = im.animate([{ transform: 'translate3d(0,0,0)' }, { transform: 'translate3d(-100%,0,0)' }],
    { duration: row, iterations: a.r, easing: 'steps(' + a.c + ', end)' });
  [rows, cols].forEach((x) => { x.currentTime = 0; });
  el._an = [rows, cols];
  el._tm = setTimeout(() => {
    l3dStop(el);
    const left = times ? times - 1 : 1;
    if (left > 0 && el.isConnected) el._tm = setTimeout(() => { if (el.isConnected) l3dPlay(el, times ? left : 0); }, a.pause);
  }, all);
}
