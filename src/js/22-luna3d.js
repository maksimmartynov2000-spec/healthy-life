// 3D-Луня: кадры посчитаны заранее в Blender (tools/luna3d) и лежат сеткой в одном файле WebP на анимацию рядом
// с index.html. В приветствии она машет лапкой, в окне круглой серии прыгает (версия 4), в заставке — прыгает,
// засыпает и обнимает (версия 5). Кадр меняется сдвигом картинки-сетки в окне (только transform, 24 кадра
// в секунду), сам браузер ничего не считает. Пока файл не загрузился (или не загрузится) — плоская Луня.
// При «уменьшении движения» — без движения: в приветствии и окне серии первый кадр, в заставке — последний.
const L3D = {
  // src — файл; c × r — сетка кадров (по строкам слева направо); n — сколько кадров в деле (остальные — запас);
  // w × h — размер кадра (для пропорций); pause — сколько стоять между повторами, мс.
  // Для заставки: blink — кадры моргания [с, по]; act — кадр, с которого начинается действие.
  // k — во сколько раз окно выше места под Луню, dx — сдвиг вбок (доля ширины окна): чтобы 3D-Луня встала
  // на место плоской того же размера.
  jump: { src: 'luna-jump.webp', c: 5, r: 7, n: 34, w: 300, h: 335, pause: 700 },
  wave: { src: 'luna-wave.webp', c: 6, r: 8, n: 47, w: 300, h: 321, pause: 0 },
  hop: { src: 'luna-hop.webp', c: 5, r: 9, n: 45, w: 300, h: 321, blink: [3, 8], act: 12, k: 1.15 },
  sleep: { src: 'luna-sleep.webp', c: 7, r: 12, n: 84, w: 240, h: 275, act: 52, dx: 0.104 },
  hug: { src: 'luna-hug.webp', c: 5, r: 9, n: 45, w: 230, h: 332, blink: [3, 8], act: 12 },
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
// last — какой кадр стоит, пока ничего не играет (по умолчанию первый)
function l3dHtml(k, mood, last) {
  const a = L3D[k];
  const st = '--c:' + a.c + ';--r:' + a.r + ';--ar:' + a.w + '/' + a.h + (a.k ? ';--k:' + a.k : '') + (a.dx ? ';--dx:' + a.dx * 100 + '%' : '');
  return '<span class="l3d' + (l3dReady(k) ? ' on' : '') + '" data-l3d="' + k + '" style="' + st + '">'
    + '<span class="l3d-flat">' + bunnySvg(mood) + '</span>'
    + '<span class="l3d-box"><img alt="" src="' + a.src + '" draggable="false"' + (last ? ' style="transform:' + l3dAt(a, last) + '"' : '') + '></span></span>';
}

// показать кадры, когда загрузятся; then — элемент (null, если файл не загрузился)
function l3dMount(el) {
  if (!el) return Promise.resolve(null);
  return l3dLoad(el.dataset.l3d).then(() => { el.classList.add('on'); return el; }, () => null);
}

// кадр k: картинка — вся сетка; сдвинуть так, чтобы в окне был кадр k
function l3dAt(a, k) {
  const x = -(k % a.c) * 100 / a.c, y = -Math.floor(k / a.c) * 100 / a.r;
  return 'translate3d(' + +x.toFixed(4) + '%,' + +y.toFixed(4) + '%,0)';
}
// кадры подряд с from по to включительно, первый — на секунде t
function l3dRun(t, from, to) {
  const s = [];
  for (let k = from; k <= to; k++) s.push([t + (k - from) / L3D_FPS, k]);
  return s;
}
// анимация по расписанию: seq — [[секунда, кадр], …] по порядку; между отметками кадр держится; T — длина, с
function l3dAnim(el, seq, T, fill) {
  const a = L3D[el.dataset.l3d], im = el.querySelector('img');
  const kf = seq.map(([t, k]) => ({ offset: Math.max(0, Math.min(1, t / T)), transform: l3dAt(a, k), easing: 'step-end' }));
  if (kf[0].offset > 0) kf.unshift(Object.assign({}, kf[0], { offset: 0 }));
  if (kf[kf.length - 1].offset < 1) kf.push(Object.assign({}, kf[kf.length - 1], { offset: 1 }));
  return im.animate(kf, { duration: T * 1000, fill: fill || 'none' });
}

function l3dStop(el) {
  if (!el) return;
  clearTimeout(el._tm);
  (el._an || []).forEach((x) => x.cancel());
  el._an = null;
}

// проиграть все кадры: times — сколько раз (0 — пока элемент на странице), между повторами — pause.
// Между повторами и после — первый кадр (Луня стоит спокойно).
function l3dPlay(el, times) {
  if (!el || !el.classList.contains('on') || REDUCED()) return;
  const a = L3D[el.dataset.l3d], im = el.querySelector('img');
  if (!im || !im.animate) return;
  l3dStop(el);
  const an = l3dAnim(el, l3dRun(0, 0, a.n - 1), a.n / L3D_FPS);
  el._an = [an];
  an.onfinish = () => {
    if (!el._an || el._an[0] !== an) return;
    el._an = null;
    const left = times ? times - 1 : 1;
    if (left > 0 && el.isConnected) el._tm = setTimeout(() => { if (el.isConnected) l3dPlay(el, times ? left : 0); }, a.pause);
  };
}
