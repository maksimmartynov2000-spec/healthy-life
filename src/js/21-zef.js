// Мелли — маршмеллоу-девочка на коньках: меховые наушники, полосатый шарф, варежки, большие глаза с веками и бровями.
// Настоящая 3D-модель, рисуется вживую на видеочипе (WebGL 2), без библиотек. Движения — в 20-moves.js.
// Тело мягкое: пружинит, гнётся от движения и сминается под пальцем; шарф — цепочка звеньев с весом и инерцией.
// На странице один холст: Zef.mount(рамка, поле) переносит его туда, где Мелли сейчас нужна живой. Во всех остальных
// местах, до запуска видеочипа, без WebGL 2 и при «уменьшении движения» — готовая картинка (19-stills.js),
// снятая с этой же модели (tools/zef.js), поэтому замена картинки на живую Мелли не видна.
//
// Мир: x — вправо, y — вверх, z — к зрителю; лёд — y = 0, рост вместе с коньками около 1,85.
// Рамка (.zef) — FRAME.w × FRAME.h единиц, Мелли стоит в ней по центру, лёд — на FRAME.g от низа.
const FRAME = { w: 1.9, h: 2.15, g: 0.27 };

const Zef = (() => {
  const { TAU, clamp, mix, S, bump, outB, BH, BR, HIP, FACE, SCARF, SHOULDER, front } = ZefMath;
  const MUFF = [BR + 0.045, FACE - 0.03]; // середина наушника: вбок и вверх по телу
  const KNOT = [0.215, SCARF - 0.012]; // узел шарфа

  // ---------- сетки: x y z, нормаль, u v, материал ----------
  // материалы: 0 — тело, 1 — шарф, 2 — ботинок, 3 — белый мех, 4 — сталь, 5 — подошва, 6 — мех наушников, 7 — атлас (дужка),
  // 8 — варежка, 9 — манжета, 10… — предметы: 10 + номер краски из PA (шейдер)
  function grid(nu, nv, fn, mat, out) { // поверхность fn(u, v) → [x, y, z]; нормали считаем по соседям
    const V = out.v, I = out.i, base = V.length / 9, e = 1e-3;
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        const u = i / nu, v = j / nv, p = fn(u, v);
        const v0 = clamp(v, 0.004, 0.996), q = fn(u, v0), a = fn(u + e, v0), b = fn(u, v0 + e);
        const ax = a[0] - q[0], ay = a[1] - q[1], az = a[2] - q[2], bx = b[0] - q[0], by = b[1] - q[1], bz = b[2] - q[2];
        let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
        const l = Math.hypot(nx, ny, nz) || 1;
        nx /= l; ny /= l; nz /= l;
        V.push(p[0], p[1], p[2], nx, ny, nz, u, v, mat);
      }
    }
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const a = base + j * (nu + 1) + i, b = a + nu + 1;
        I.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
    return out;
  }
  const sgp = (x, k) => Math.sign(x) * Math.pow(Math.abs(x), k);
  const cpw = (x, k) => Math.pow(Math.max(0, x), k);
  // эллипсоид: k < 1 — квадратнее; put — куда поставить
  const ell = (m, c, r, mat, nu, nv, k, put) => grid(nu, nv, (u, v) => {
    const th = u * TAU, a = (v - 0.5) * Math.PI, q = cpw(Math.cos(a), k || 1);
    const p = [c[0] + q * Math.sin(th) * r[0], c[1] + sgp(Math.sin(a), k || 1) * r[1], c[2] + q * Math.cos(th) * r[2]];
    return put ? put(p) : p;
  }, mat, m);
  // кольцо вокруг оси y
  const torus = (m, y0, R0, a, b, mat, nu, nv, fluff) => grid(nu, nv, (u, v) => {
    const th = u * TAU, ph = v * TAU, k = fluff ? 1 + fluff[0] * Math.sin(th * fluff[1]) : 1, r = R0 + Math.cos(ph) * a * k;
    return [Math.sin(th) * r, y0 + Math.sin(ph) * b * k, Math.cos(th) * r];
  }, mat, m);

  function bodyMesh() {
    const m = { v: [], i: [] };
    grid(60, 48, (u, v) => { // широкая зефирка: прямые бока, мягкие углы, чуть уже кверху и в поясе
      const th = u * TAU, a = (v - 0.5) * Math.PI, c = cpw(Math.cos(a), 0.29), y = BH / 2 * (1 + sgp(Math.sin(a), 0.46));
      const t = y / BH, r = BR * c * (1.012 - 0.03 * t - 0.03 * Math.exp(-Math.pow((t - 0.56) / 0.2, 2)) + 0.006 * Math.sin(th * 3 + t * 5) + 0.005 * Math.sin(th * 2 - t * 9));
      return [Math.sin(th) * r, y + 0.012 * c * Math.sin(th * 2 + 0.6) * S(t, 0.9, 1), Math.cos(th) * r];
    }, 0, m);
    // что видно в отражении: только низ тела — выше оно уже погасло
    let low = 0;
    while (low < m.i.length && Math.max(m.v[m.i[low] * 9 + 1], m.v[m.i[low + 2] * 9 + 1]) < 0.56) low += 60 * 6;
    m.low = [[0, low]];
    // шарф: один толстый виток, спереди чуть ниже
    grid(80, 16, (u, v) => {
      const th = u * TAU, ph = v * TAU, f = 1 + 0.035 * Math.sin(th * 5 + 1) + 0.02 * Math.sin(th * 9), rr = BR + 0.004 + Math.cos(ph) * 0.064 * f;
      return [Math.sin(th) * rr, SCARF + Math.sin(ph) * 0.083 * f - 0.022 * Math.cos(th) + 0.018 * Math.sin(th), Math.cos(th) * rr];
    }, 1, m);
    const n0 = m.v.length; // узел: u сдвинут на 2 — цвет без полосок
    const kz = Math.sqrt(BR * BR - KNOT[0] * KNOT[0]) + 0.062;
    ell(m, [KNOT[0], KNOT[1], kz], [0.074, 0.092, 0.062], 1, 18, 12, 0.85);
    for (let k = n0; k < m.v.length; k += 9) m.v[k + 6] += 2;
    // наушники: пушистые шары по бокам и дужка над макушкой
    const tufts = Array.from({ length: 46 }, (_, i) => { const y = 1 - 2 * (i + 0.5) / 46, r = Math.sqrt(1 - y * y), a = i * 2.399963; return [Math.cos(a) * r, y, Math.sin(a) * r]; }); // завитки меха: поровну по шару
    for (const s of [-1, 1]) {
      grid(44, 28, (u, v) => {
        const th = u * TAU, a = (v - 0.5) * Math.PI, c = Math.cos(a), n = [c * Math.sin(th), Math.sin(a), c * Math.cos(th)];
        let h = 0; for (const q of tufts) h = Math.max(h, 1 - 5.2 * ((n[0] - q[0]) ** 2 + (n[1] - q[1]) ** 2 + (n[2] - q[2]) ** 2));
        const k = 0.90 + 0.15 * Math.sqrt(Math.max(0, h));
        return [s * (MUFF[0] + 0.058) + n[0] * 0.108 * k, MUFF[1] + n[1] * 0.172 * k, n[2] * 0.165 * k + 0.012];
      }, 6, m);
      ell(m, [s * (MUFF[0] - 0.02), MUFF[1], 0.008], [0.035, 0.105, 0.1], 7, 18, 10, 0.7); // чашка под мехом
    }
    grid(56, 12, (u, v) => { // дужка: полуэллипс от наушника к наушнику, сечение — плоская лента
      const a = Math.PI * u, ph = v * TAU, rx = MUFF[0] + 0.045, ry = BH + 0.075 - MUFF[1];
      const c = Math.cos(a), n = Math.sin(a), sq = 0.86, X = -sgp(c, sq) * rx, Y = MUFF[1] + sgp(n, sq) * ry;
      let nx = -c / rx, ny = n / ry; const l = Math.hypot(nx, ny); nx /= l; ny /= l;
      return [X + nx * Math.cos(ph) * 0.027, Y + ny * Math.cos(ph) * 0.027, Math.sin(ph) * 0.052];
    }, 7, m);
    return m;
  }
  function bootMesh() {
    const m = { v: [], i: [] };
    ell(m, [0, 0.215, -0.035], [0.092, 0.118, 0.096], 2, 20, 12, 0.6); // голенище
    ell(m, [0, 0.157, 0.05], [0.094, 0.078, 0.162], 2, 22, 12, 0.8); // стопа
    ell(m, [0, 0.092, 0.035], [0.092, 0.02, 0.172], 5, 22, 8, 0.6); // подошва
    grid(26, 10, (u, v) => { // меховая опушка
      const th = u * TAU, ph = v * TAU, k = 1 + 0.1 * Math.sin(th * 9), r = 0.084 + Math.cos(ph) * 0.036 * k;
      return [Math.sin(th) * r, 0.322 + Math.sin(ph) * 0.036 * k, -0.035 + Math.cos(th) * r * 1.04];
    }, 3, m);
    ell(m, [0, 0.062, -0.075], [0.014, 0.034, 0.026], 4, 10, 8, 0.7);
    ell(m, [0, 0.062, 0.105], [0.014, 0.034, 0.026], 4, 10, 8, 0.7);
    grid(28, 8, (u, v) => { // лезвие: спереди загнуто вверх
      const z = -0.165 + u * 0.4, up = Math.pow(clamp((z - 0.13) / 0.105, 0, 1), 2) * 0.05 + Math.pow(clamp((-0.13 - z) / 0.035, 0, 1), 2) * 0.012;
      const ph = v * TAU, w = Math.sqrt(clamp(Math.min(u, 1 - u) * 14, 0.02, 1));
      return [Math.sin(ph) * 0.011 * w, 0.018 + up + Math.cos(ph) * 0.0175 * w, z];
    }, 4, m);
    return m;
  }
  function mittMesh() { // варежка: начало — запястье, +y — вдоль руки, большой палец — в сторону +x
    const m = { v: [], i: [] };
    torus(m, 0.012, 0.047, 0.026, 0.036, 9, 20, 10);
    ell(m, [0, 0.128, 0], [0.079, 0.108, 0.056], 8, 20, 14, 0.82, (p) => [p[0] * (0.86 + 1.1 * (p[1] - 0.03)), p[1], p[2]]);
    const c = Math.cos(-0.72), s = Math.sin(-0.72);
    ell(m, [0, 0.05, 0], [0.034, 0.066, 0.036], 8, 14, 10, 0.85, (p) => [0.052 + c * p[0] - s * p[1], 0.068 + s * p[0] + c * p[1], p[2]]);
    return m;
  }
  // предметы в варежках; краски — номера в PA: 0 сиреневый, 1 кремовый, 2 ягодный, 3 какао, 4 тесто, 5 сталь, 6 страницы, 7 жёлтый
  const PROPS = {
    mug(m) { // кружка какао с сердечком
      grid(28, 8, (u, v) => { const th = u * TAU, r = 0.098 - 0.012 * Math.pow(1 - v, 3); return [Math.sin(th) * r, -0.105 + v * 0.21, Math.cos(th) * r]; }, 11, m);
      torus(m, 0.105, 0.092, 0.011, 0.011, 11, 28, 8);
      grid(28, 3, (u, v) => { const th = u * TAU; return [Math.sin(th) * 0.09 * (1 - v), 0.078 + 0.004 * v, Math.cos(th) * 0.09 * (1 - v)]; }, 13, m);
      ell(m, [0, -0.1, 0], [0.084, 0.012, 0.084], 11, 20, 6, 0.6);
      grid(20, 8, (u, v) => { const a = -1.5 + 3 * u, ph = v * TAU, R1 = 0.055 + Math.cos(ph) * 0.016; return [0.088 + Math.cos(a) * R1, Math.sin(a) * R1 * 1.15, Math.sin(ph) * 0.016]; }, 11, m);
      grid(24, 5, (u, v) => { // сердечко на боку
        const a = u * TAU, k = v * 0.0027, x = 16 * Math.pow(Math.sin(a), 3) * k, y = (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * k;
        return [x, y - 0.008, Math.sqrt(0.099 * 0.099 - x * x) + 0.004 * (1 - v * v)];
      }, 12, m);
    },
    cake(m) { // кексик со свечкой
      grid(36, 6, (u, v) => { const th = u * TAU, r = (0.078 + 0.03 * v) * (1 + 0.045 * Math.cos(th * 14)); return [Math.sin(th) * r, -0.11 + v * 0.12, Math.cos(th) * r]; }, 12, m);
      ell(m, [0, -0.108, 0], [0.074, 0.008, 0.074], 12, 20, 5, 0.6);
      torus(m, 0.028, 0.07, 0.05, 0.04, 11, 30, 10, [0.06, 8]); torus(m, 0.078, 0.045, 0.042, 0.036, 11, 26, 10, [0.06, 7]); ell(m, [0, 0.12, 0], [0.042, 0.042, 0.042], 11, 16, 10);
      ell(m, [0, 0.185, 0], [0.012, 0.055, 0.012], 17, 10, 8, 0.5);
    },
    bell(m) { // гантелька: лежит вдоль x
      const cyl = (x0, x1, r, mat, k) => grid(22, 8, (u, v) => { const th = u * TAU, a = (v - 0.5) * Math.PI, c = cpw(Math.cos(a), k); return [(x0 + x1) / 2 + sgp(Math.sin(a), k) * (x1 - x0) / 2, -Math.sin(th) * r * c, Math.cos(th) * r * c]; }, mat, m);
      cyl(-0.13, 0.13, 0.02, 15, 0.4);
      for (const s of [-1, 1]) { cyl(s < 0 ? -0.16 : 0.09, s < 0 ? -0.09 : 0.16, 0.078, 10, 0.35); cyl(s < 0 ? -0.2 : 0.15, s < 0 ? -0.15 : 0.2, 0.056, 12, 0.4); }
    },
    pen(m) { // карандаш: лежит вдоль y, грифелем вниз
      const rod = (y0, y1, r0, r1, mat) => grid(16, 4, (u, v) => { const th = u * TAU, r = mix(r0, r1, v); return [Math.sin(th) * r, mix(y0, y1, v), Math.cos(th) * r]; }, mat, m);
      rod(-0.13, -0.118, 0.002, 0.007, 13); rod(-0.118, -0.085, 0.007, 0.018, 14); rod(-0.085, 0.10, 0.018, 0.018, 17); rod(0.10, 0.118, 0.020, 0.020, 15); ell(m, [0, 0.125, 0], [0.019, 0.022, 0.019], 12, 14, 8);
    },
    book(m) { // раскрытая книга: обложкой к зрителю, страницами к Мелли
      for (const s of [-1, 1]) {
        const c = Math.cos(0.36 * s), n = Math.sin(0.36 * s), put = (p) => [c * p[0] + n * p[2], p[1], -n * p[0] + c * p[2]];
        ell(m, [s * 0.098, 0, 0], [0.104, 0.142, 0.01], 12, 24, 10, 0.22, put);
        ell(m, [s * 0.094, 0, -0.018], [0.09, 0.126, 0.013], 16, 24, 10, 0.24, put);
      }
      grid(24, 5, (u, v) => { const a = u * TAU, k = v * 0.0028; const x = 0.098 + 16 * Math.pow(Math.sin(a), 3) * k, y = (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * k, c = Math.cos(0.36), n = Math.sin(0.36); return [c * x + n * 0.012, y, -n * x + c * 0.012]; }, 11, m);
    },
  };
  function tubeMesh() { // труба с круглыми концами: форму задаёт шейдер по трём точкам (руки и ножки)
    const m = { v: [], i: [] }, NU = 14, rows = [];
    for (let j = 0; j <= 5; j++) { const a = -Math.PI / 2 + j / 5 * Math.PI / 2; rows.push([0, Math.sin(a), Math.cos(a)]); }
    for (let j = 1; j <= 9; j++) rows.push([j / 10, 0, 1]);
    for (let j = 0; j <= 5; j++) { const a = j / 5 * Math.PI / 2; rows.push([1, Math.sin(a), Math.cos(a)]); }
    rows.forEach((r) => { for (let i = 0; i <= NU; i++) { const th = i / NU * TAU; m.v.push(r[0], r[1], r[2], Math.sin(th), Math.cos(th), 0, i / NU, r[0], 0); } });
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < NU; i++) { const a = j * (NU + 1) + i, b = a + NU + 1; m.i.push(a, a + 1, b, a + 1, b + 1, b); }
    return m;
  }
  // ---------- шейдеры ----------
  const f3 = (x) => x.toFixed(3);
  const VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec2 uv; layout(location=3) in float mat;
uniform mat4 uP, uM; uniform highp int uMode; uniform vec4 uB; uniform vec4 uPk; uniform vec3 uPn;
uniform vec3 uA, uC, uE; uniform vec2 uR; uniform float uRefl; uniform vec4 uMf;
out vec3 vW, vN, vO; out vec2 vUv; flat out float vM;
const float H=${f3(BH)};
vec3 D(vec3 q){
  if(mat>5.5&&mat<7.5){ // наушники: подпрыгивают и отстают в повороте; дужка тянется следом
    float k=mat<6.5?1.:smoothstep(H+.05,${f3(MUFF[1])},q.y); float s=sign(q.x);
    q.y+=(uMf.x+s*uMf.y)*k; q.x+=s*uMf.z*k; q.z+=s*uMf.w*k;
  }
  float t=clamp(q.y/H,0.,1.1);
  vec3 dd=q-uPk.xyz; q+=uPn*uPk.w*exp(-dot(dd,dd)/.06);
  float s=uB.x, b=1./sqrt(s);
  q.xz*=1.+(b-1.)*(1.3-.7*abs(1.7*t-.62)); q.y*=s;
  float a=uB.w*t, c=cos(a), z=sin(a); q.xz=vec2(c*q.x+z*q.z,-z*q.x+c*q.z);
  q.xz+=uB.yz*t*t; q.y-=dot(uB.yz,uB.yz)*t*t*t*.42;
  return q;
}
void main(){
  vec3 q=p, m=n; vO=p; vUv=uv; vM=mat;
  if(uMode==1){
    vec3 a=normalize(abs(n.y)<.9?cross(vec3(0,1,0),n):cross(vec3(1,0,0),n)), b=cross(n,a);
    q=D(p); m=normalize(cross(D(p+a*.004)-q,D(p+b*.004)-q));
  } else if(uMode==2){
    float t=p.x; vec3 c=mix(mix(uA,uC,t),mix(uC,uE,t),t);
    vec3 T=normalize(mix(uC-uA,uE-uC,t)+1e-5);
    vec3 X=normalize(cross(abs(T.z)<.9?vec3(0,0,1):vec3(1,0,0),T)), Y=cross(T,X);
    float r=mix(uR.x,uR.y,t); vec3 o=X*n.x+Y*n.y;
    q=c+T*p.y*r+o*p.z*r; m=normalize(o*p.z+T*p.y);
  }
  vec4 w=uM*vec4(q,1.); vN=mat3(uM)*m;
  if(uRefl>.5){ w.y=-w.y; vN.y=-vN.y; }
  vW=w.xyz; gl_Position=uP*w;
}`;
  const FS = `#version 300 es
precision highp float;
in vec3 vW, vN, vO; in vec2 vUv; flat in float vM; out vec4 o;
uniform highp int uMode; uniform vec3 uEye; uniform vec4 uF1, uF2, uF3, uF4; uniform float uRefl, uAlpha, uRd; uniform vec4 uTint;
const float H=${f3(BH)}, R=${f3(BR)}, YF=${f3(FACE)}, YS=${f3(SCARF)};
const vec3 PA[8]=vec3[8](vec3(.64,.50,1.),vec3(1.,.93,.88),vec3(.93,.34,.51),vec3(.46,.27,.24),vec3(.97,.78,.55),vec3(.72,.74,.86),vec3(1.,.96,.94),vec3(1.,.86,.50));
float h21(vec2 q){ q=fract(q*vec2(123.34,456.21)); q+=dot(q,q+45.32); return fract(q.x*q.y); }
float ns(vec2 q){ vec2 i=floor(q), f=fract(q); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float sg(vec2 p, vec2 a, vec2 b, float r0, float r1){ vec2 q=p-a, c=b-a; float k=clamp(dot(q,c)/dot(c,c),0.,1.); return length(q-c*k)-mix(r0,r1,k); }
float PX; // размер точки экрана на поверхности: по нему сглаживаем края рисунка
float cov(float d){ return 1.-smoothstep(-PX*.75,PX*.75,d); }
float ell(vec2 q, vec2 r){ float k=length(q/r); return (k-1.)*min(r.x,r.y); }
// дужка: k > 0 — концами вверх (улыбка), k < 0 — домиком
float arc(vec2 q, float w, float k, float th){
  float kk=.14*w; k=abs(k)<kk?(k<0.?-kk:kk):k; float r=(w*w+k*k)/(2.*abs(k)), s=sign(k); q.y*=s; q.y+=s*k*.5;
  vec2 c=vec2(0.,r); float an=asin(clamp(w/r,-1.,1.)); vec2 v=q-c; float a=atan(v.x,-v.y);
  vec2 e=c+r*vec2(sin(an),-cos(an)); e.x*=sign(q.x);
  return (abs(a)<an?abs(length(v)-r):length(q-e))-th;
}
// веко: x — от середины глаза к виску (−1…1), up — насколько опущено верхнее (0 — распахнуто, 1 — закрыто), jo — прищур от радости
const float EW=.093, ES=1.19;
float lidTop(float x, float up, float jo){
  float A=1.-x*x; float t=.080*pow(max(A,0.),.72)-.012*x, u=-.050*A+.004*x, j=.050*A-.012;
  return mix(mix(t,u,up),j,jo*jo);
}
vec3 eye(vec3 c, vec2 e, float sx, float up, float jo, vec2 g, vec3 ink){
  e/=ES; PX/=ES;
  float x=clamp(e.x/EW,-1.,1.), L=lidTop(x,up,jo), B=-.082*sqrt(max(0.,1.-x*x));
  float J=.050*(1.-x*x)-.012; B=mix(B,J,jo); B=mix(B,L,smoothstep(.72,1.,up)); 
  // веко: чуть розовее кожи, до складки
  float cr=.112*pow(max(1.-x*x*.86,0.),.6)-.014*x;
  c=mix(c,vec3(.975,.74,.82),(.50-.18*up)*cov(e.y-cr)*smoothstep(L-.006,L+.004,e.y)*step(abs(e.x),EW)*(1.-.8*jo));
  float in1=min(L-e.y,e.y-B);
  if(abs(e.x)<EW&&in1>-.004){
    float a=cov(-in1);
    vec3 w=mix(vec3(1.02,1.,1.03),vec3(.80,.72,.92),smoothstep(.040,.0,L-e.y)*.8); // белок с тенью от века
    vec2 q=vec2(e.x*sx,e.y)-g; float r=length(q);
    vec3 ir=mix(vec3(.70,.52,1.),vec3(.30,.16,.56),smoothstep(-.05,.035,q.y));
    ir=mix(ir,vec3(.22,.11,.40),smoothstep(.050,.063,r)*.8);                      // ободок
    w=mix(w,ir,cov(r-.0645));
    w=mix(w,vec3(.13,.06,.20),cov(r-.0345));
    w=mix(w,vec3(.83,.70,1.),.75*cov(ell(q-vec2(.006,-.040),vec2(.026,.010))));     // отсвет снизу
    w=mix(w,vec3(1.),cov(length(q-vec2(-.022,.025))-.0175));
    w=mix(w,vec3(1.),.9*cov(length(q-vec2(.024,-.017))-.0085));
    c=mix(c,w,a);
  }
  // ресничный край: к виску толще; три реснички
  float x1=clamp(e.x/EW,-1.02,1.03), h=.02, dL=(lidTop(x1+h,up,jo)-lidTop(x1-h,up,jo))/(2.*h*EW), th=mix(.0060,.0118,smoothstep(-1.,.7,x1));
  vec2 el=vec2(e.x-x1*EW,e.y-lidTop(x1,up,jo)); float dl=abs(e.x)<EW*1.02?abs(el.y)/sqrt(1.+dL*dL):length(el);
  float d=dl-th; float k=max(up,jo*.75);
  vec2 dr=mix(vec2(.80,.60),vec2(.93,-.36),smoothstep(.25,.9,k)), dq=mix(vec2(.52,.85),vec2(.70,-.72),smoothstep(.25,.9,k)); dr=mix(dr,vec2(.95,.28),jo); dq=mix(dq,vec2(.80,.62),jo);
  vec2 a1=vec2(EW*.97,lidTop(.97,up,jo)), a2=vec2(EW*.80,lidTop(.80,up,jo)), a3=vec2(EW*.55,lidTop(.55,up,jo));
  d=min(d,sg(e,a1,a1+dr*.050,.0088,.0024)); d=min(d,sg(e,a2,a2+mix(dr,dq,.55)*.043,.0074,.0022)); d=min(d,sg(e,a3,a3+mix(dr,dq,.95)*.034,.0062,.0020)*mix(1.,1.,k));
  c=mix(c,ink,cov(d)); PX*=ES; return c;
}
vec3 lit(vec3 base, vec3 sh, vec3 N, vec3 V, float gl, float sp){
  const vec3 L1=vec3(-.46,.72,.52), L2=vec3(.8,-.12,.35);
  float d=dot(N,L1), k=smoothstep(-.6,.98,d);
  vec3 c=base*mix(sh,vec3(1.,.985,.97),k);
  c+=base*vec3(.07,.045,.13)*max(dot(N,L2),0.);
  float f=pow(1.-clamp(dot(N,V),0.,1.),2.6);
  c+=vec3(.55,.47,.85)*f*(.10+.27*smoothstep(-.2,.9,N.y+.45*N.x));
  c+=vec3(1.,.97,.95)*pow(max(dot(N,normalize(L1+V)),0.),gl)*sp;
  return c;
}
float knit(vec2 q){ // косички вязки; мелкие — сглаживаем, чтобы не рябило
  float w=max(fwidth(q.x),fwidth(q.y)); vec2 f=fract(q); float v=abs(fract(f.y+abs(f.x-.5)*1.1)-.5)*2.;
  float s=smoothstep(.05,.75,v)*(.55+.45*sin(3.1416*f.x)); return mix(s,.62,smoothstep(.25,.7,w));
}
void main(){
  if(uMode==3){ // тень на льду
    float r=length(vO.xz); float a=smoothstep(1.,.0,r); a=a*a*uTint.a*uAlpha; o=vec4(uTint.rgb*a,a); return;
  }
  PX=max(max(length(dFdx(vO)),length(dFdy(vO))),1e-4);
  vec3 N=normalize(vN), V=normalize(uEye-vW);
  vec3 c; float y=vO.y;
  if(vM<.5){
    vec3 base=vec3(1.03,.985,.975), sh=vec3(.79,.61,.78);
    float ao=1.;
    if(uMode==1){
      float th=atan(vO.x,vO.z), rr=length(vO.xz)/R;
      float n1=ns(vec2(th*2.2+4.,y*7.)), n2=ns(vO.xz*7.+3.);
      // поджаренная макушка: карамель стекает волнами, посередине темнее
      float ed=H*.905-.030*sin(th*3.+.7)-.026*sin(th*5.-1.1)-.012*sin(th*9.), t1=smoothstep(ed-.012,ed+.012,y);
      float t2=smoothstep(-.012,.014,y-ed-.052-.018*sin(th*4.+2.)), cap=smoothstep(.93,.995,y/H)*(1.-smoothstep(.35,1.05,rr+.25*(n2-.5)));
      base=mix(base,vec3(.990,.800,.555),t1); base=mix(base,vec3(.925,.640,.370),t2*.92); base=mix(base,vec3(.80,.49,.26),cap*.5);
      sh=mix(sh,vec3(.84,.58,.54),t1);
      ao*=1.-.10*(1.-smoothstep(0.,.030,abs(y-ed+.010)))*(1.-t1);                     // лёгкая тень под карамелью
      ao*=1.-.40*exp(-pow((y-YS+.02)/.125,2.));                                         // под шарфом
      ao*=.84+.16*smoothstep(-.02,.20,y);
      float md=length(vec2((y-${f3(MUFF[1])})/.20,vO.z/.20)); ao*=1.-.28*smoothstep(1.35,.6,md)*smoothstep(.55,.95,abs(vO.x)/R); // у наушников
      base*=1.+.02*(ns(vec2(th*30.,y*60.))-.5);
    }
    c=lit(base,sh,N,V,24.,.17)*mix(vec3(.80,.60,.76),vec3(1.),ao);
    if(uMode==1){ // лицо: нарисовано прямо на теле и гнётся вместе с ним
      vec2 q=vec2(atan(vO.x,vO.z)*R,y-YF);
      if(vO.z>0.&&abs(q.x)<.50&&abs(q.y)<.30){
        vec3 ink=vec3(.185,.085,.235); float sx=sign(q.x), ax=abs(q.x);
        float ck=length((vec2(ax-.272,q.y+.142))/vec2(.070,.045));
        c=mix(c,vec3(1.,.52,.64),smoothstep(1.,.40,ck)*uF3.z*.88);
        vec2 e=vec2(ax-.170,q.y); float up=sx<0.?uF1.x:uF1.y, jo=sx<0.?uF1.z:uF1.w;
        if(ax>.02&&ax<.385&&abs(e.y)<.165) c=eye(c,e,sx,up,jo,uF3.xy-vec2(sx*uF3.w,0.),ink);
        // брови: подняты (uF4.x левая, uF4.y правая), внутренние концы вверх — жалеет, вниз — сердится (uF4.z)
        vec2 b=e-vec2(-.004,.166+(sx<0.?uF4.x:uF4.y)-.010*abs(uF4.z)); float ba=-uF4.z*.52; b=mat2(cos(ba),-sin(ba),sin(ba),cos(ba))*b;
        float bt=.0118*(1.-.45*smoothstep(.0,.05,abs(b.x)));
        c=mix(c,vec3(.655,.455,.600),cov(arc(b,.052,-.022+.010*abs(uF4.z),bt)));
        // рот
        vec2 m=vec2(q.x-uF3.x*.35,q.y+.152-uF3.y*.35); float mr=uF4.w; m=mat2(cos(mr),-sin(mr),sin(mr),cos(mr))*m;
        float mo=uF2.y, oo=uF2.z; m.y+=.0065*sin(m.x*105.)*uF2.w;
        if(mo<.99&&oo<.99) c=mix(c,ink,cov(arc(m,.034+.011*uF2.x,.030*uF2.x*(1.-uF2.w),.0090))*(1.-smoothstep(.0,.5,mo))*(1.-smoothstep(.0,.35,oo)));
        if(mo>.01){
          float w=.060, hh=.082*mo; vec2 z=m-vec2(0.,.022);
          float d=max(ell(z,vec2(w,hh)),z.y-.35*z.x*z.x/w)-.004;
          vec3 mc=mix(vec3(.47,.12,.27),vec3(1.,.50,.60),cov(ell(z-vec2(0.,-hh*1.02),vec2(.043,hh*.5))));
          c=mix(c,mc,cov(d)*smoothstep(.0,.3,mo));
        }
        if(oo>.01) c=mix(c,vec3(.47,.12,.27),cov(ell(m,vec2(.019+.013*oo,.025*oo+.003)))*smoothstep(.0,.3,oo));
      }
    }
  } else if(vM<1.5){
    vec3 A=vec3(.640,.480,.985), B=vec3(1.,.945,.92);
    vec2 q; float st, fr=0.;
    if(uMode==4){ q=vec2(vUv.x*7.,vUv.y*15.); st=smoothstep(.47,.50,abs(fract(vUv.y*2.6+.30)-.5)*2.); fr=smoothstep(.86,.87,vUv.y);
      if(fr>.5&&abs(fract(vUv.x*8.)-.5)>.33) discard; }
    else if(vUv.x>1.5){ q=vec2(vUv.x*16.,vUv.y*7.); st=0.; }
    else { q=vec2(vUv.x*44.,vUv.y*7.); float s1=fract(vUv.x*11.+.06*sin(vUv.y*6.283)+.25); st=smoothstep(.0,.03,s1)*(1.-smoothstep(.5,.53,s1)); }
    vec3 b=mix(A,B,fr>.5?0.:st); float k=fr>.5?.9:knit(q.yx);
    c=lit(b,mix(vec3(.62,.46,.80),vec3(.80,.66,.84),st),N,V,14.,.05)*(.72+.36*k);
  } else if(vM<2.5){
    c=lit(vec3(.925,.355,.525),vec3(.58,.32,.55),N,V,46.,.5);
    float lace=smoothstep(.034,.027,abs(vO.x))*smoothstep(.06,.09,vO.z)*step(vO.z,.18)*step(.16,vO.y);
    c=mix(c,vec3(1.,.95,.97),lace*step(.45,fract(vO.z*32.)));
  } else if(vM<3.5){
    c=lit(vec3(1.,.97,.98)*(.90+.16*ns(vUv*vec2(60.,16.))),vec3(.74,.60,.80),N,V,8.,.04);
  } else if(vM<4.5){
    float e=.5+.5*N.y; vec3 s=mix(vec3(.34,.34,.52),vec3(.93,.95,1.),smoothstep(.25,.95,e));
    c=s+vec3(1.)*pow(max(dot(N,normalize(vec3(-.46,.72,.52)+V)),0.),30.)*.9+.18*pow(1.-abs(dot(N,V)),2.);
  } else if(vM<5.5) c=lit(vec3(.72,.22,.40),vec3(.55,.30,.50),N,V,10.,.05);
  else if(vM<6.5){ // мех: мягкие завитки (в сетке) и мелкий пух
    float s=ns(vO.zy*95.+ns(vO.yz*30.)*3.)*.6+ns(vO.yx*70.)*.4, f=pow(1.-clamp(dot(N,V),0.,1.),1.4);
    c=lit(mix(vec3(.755,.640,1.),vec3(.850,.765,1.),s),vec3(.72,.60,.90),N,V,5.,.02)+vec3(.12,.10,.15)*f;
  } else if(vM<7.5) c=lit(vec3(.610,.445,.975),vec3(.56,.42,.80),N,V,42.,.5);
  else if(vM<8.5) c=lit(vec3(.750,.620,1.),vec3(.62,.48,.82),N,V,14.,.05)*(.84+.20*knit(vec2(vUv.y*9.,vUv.x*22.)));
  else if(vM<9.5) c=lit(vec3(1.,.935,.905),vec3(.76,.60,.78),N,V,10.,.04)*(.86+.14*cos(vUv.x*TAU*13.));
  else { int k=int(vM-9.5); vec3 b=PA[k]; if(dot(N,V)<0.) N=-N; c=lit(b,vec3(.62,.46,.68),N,V,k==5?30.:18.,k==5?.6:.16); }
  float a=uAlpha;
  if(uRefl>.5){ a*=.27*smoothstep(-uRd,-.0,vW.y); c=mix(c,vec3(.42,.34,.78),.35); }
  vec3 hi=max(c-.86,0.); c=min(c,.86)+.14*(1.-exp(-hi*8.)); o=vec4(clamp(c,0.,1.)*a,a);
}`.replace(/TAU/g, '6.2832');
  // частицы: 0 — снежок и ледяная крошка, 1 — звёздочка, 2 — сердечко, 3 — «z», 4 — нота, 5 — капля, 6 — облачко пара, 7 — снежинка, 8 — огонёк свечи, 9 — конфетти
  const PVS = `#version 300 es
precision highp float; layout(location=0) in vec4 a; layout(location=1) in vec4 b; uniform mat4 uP; uniform float uS; out vec4 vB;
void main(){ gl_Position=uP*vec4(a.xyz,1.); gl_PointSize=max(1.,a.w*uS/gl_Position.w); vB=b; }`;
  const PFS = `#version 300 es
precision highp float; in vec4 vB; out vec4 o;
float seg(vec2 p, vec2 a, vec2 b){ vec2 q=p-a, c=b-a; return length(q-c*clamp(dot(q,c)/dot(c,c),0.,1.)); }
void main(){
  vec2 q=(gl_PointCoord-.5)*2.; q.y=-q.y; float t=vB.x, d, al=1.; vec3 c;
  float r=vB.w, cs=cos(r), sn=sin(r); q=mat2(cs,-sn,sn,cs)*q;
  if(t<.5){ d=length(q)-.55; c=vec3(.93,.95,1.); }
  else if(t<1.5){ vec2 a=abs(q); d=pow(a.x+.001,.55)+pow(a.y+.001,.55)-.98; d*=.6; c=vec3(1.,.88,.54); }
  else if(t<2.5){ q=q*.72+vec2(0.,.5); q.x=abs(q.x);
    d=q.y+q.x>1.?length(q-vec2(.25,.75))-.3536:min(length(q-vec2(0.,1.)),length(q-.5*max(q.x+q.y,0.)))*sign(q.x-q.y); c=vec3(1.,.60,.77); }
  else if(t<3.5){ d=min(min(seg(q,vec2(-.42,.5),vec2(.42,.5)),seg(q,vec2(.42,.5),vec2(-.42,-.5))),seg(q,vec2(-.42,-.5),vec2(.42,-.5)))-.13; c=vec3(.80,.74,.99); }
  else if(t<4.5){ vec2 e=mat2(.94,.34,-.34,.94)*(q-vec2(-.20,-.52)); d=(length(e/vec2(.32,.23))-1.)*.23; d=min(d,seg(q,vec2(.08,-.45),vec2(.08,.62))-.075); d=min(d,seg(q,vec2(.08,.60),vec2(.48,.28))-.10); c=vec3(1.,.80,.90); }
  else if(t<5.5){ vec2 e=q-vec2(0.,-.18); float k=clamp((q.y+.18)/.95,0.,1.); d=length(vec2(q.x,e.y-.9*k*step(0.,e.y)))-.46*(1.-k); d=min(d,length(e)-.46); c=mix(vec3(.62,.84,1.),vec3(.92,.98,1.),smoothstep(.25,-.1,length(e-vec2(-.14,.10)))); }
  else if(t<6.5){ d=min(min(length(q-vec2(-.30,-.12))-.36,length(q-vec2(.28,-.10))-.38),length(q-vec2(0.,.18))-.44); c=vec3(.93,.92,1.); al=.75; }
  else if(t<7.5){ float a=atan(q.y,q.x), l=length(q); a=abs(mod(a+.5236,1.0472)-.5236); vec2 e=l*vec2(cos(a),sin(a)); d=min(seg(e,vec2(0.),vec2(.82,0.)),seg(e,vec2(.46,0.),vec2(.66,.20)))-.055; c=vec3(.93,.96,1.); }
  else if(t<8.5){ float k=clamp((q.y+.45)/1.25,0.,1.); d=length(vec2(q.x,(q.y+.45-1.05*k*step(-.45,q.y))))-.40*(1.-k); d=min(d,length(q-vec2(0.,-.45))-.40); c=mix(vec3(1.,.62,.28),vec3(1.,.95,.70),smoothstep(.34,.05,length((q-vec2(0.,-.42))*vec2(1.,.6)))); }
  else { d=max(abs(q.x)-.62,abs(q.y)-.34); float k=fract(vB.z); c=k<.2?vec3(.72,.61,1.):k<.4?vec3(1.,.62,.77):k<.6?vec3(1.,.85,.54):k<.8?vec3(.56,.89,.75):vec3(1.); }
  float w=fwidth(d)+1e-3, a=(1.-smoothstep(-w,w,d))*vB.y*al; if(a<.004) discard; o=vec4(c*a,a);
}`;

  // ---------- видеочип ----------
  let gl = null, cv = null, dead = false, lost = false, G = null, hot = false, maxPx = 1300000; // hot — первый рисунок уже был, дальше кадры ровные; maxPx — сколько точек рисовать (подбирается под телефон)
  const TAILN = 13, TAILM = 10; // сетка концов шарфа: колец и точек в кольце
  function compile() {
    const mk = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const prog = (v, f) => { const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, v)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, f)); gl.linkProgram(p); return p; };
    G = { main: prog(VS, FS), part: prog(PVS, PFS), par: gl.getExtension('KHR_parallel_shader_compile') };
    const mesh = (m, dyn) => {
      const vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vb);
      gl.bufferData(gl.ARRAY_BUFFER, m.v instanceof Float32Array ? m.v : new Float32Array(m.v), dyn ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(m.i), gl.STATIC_DRAW);
      [[0, 3, 0], [1, 3, 12], [2, 2, 24], [3, 1, 32]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 36, o); });
      return { vao, vb, n: m.i.length, low: m.low };
    };
    G.body = mesh(bodyMesh());
    G.boot = mesh(bootMesh());
    G.tube = mesh(tubeMesh());
    G.mitt = mesh(mittMesh());
    G.props = {};
    for (const k in PROPS) { const m = { v: [], i: [] }; PROPS[k](m); G.props[k] = mesh(m); }
    G.flat = mesh({ v: [-1, 0, -1, 0, 1, 0, 0, 0, 0, 1, 0, -1, 0, 1, 0, 1, 0, 0, -1, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1, 0], i: [0, 2, 1, 1, 2, 3] });
    const ti = [];
    for (let k = 0; k < 2; k++) {
      const b0 = k * TAILN * (TAILM + 1);
      for (let j = 0; j < TAILN - 1; j++) for (let i = 0; i < TAILM; i++) { const a = b0 + j * (TAILM + 1) + i, b = a + TAILM + 1; ti.push(a, a + 1, b, a + 1, b + 1, b); }
    }
    G.tailV = new Float32Array(2 * TAILN * (TAILM + 1) * 9);
    G.tail = mesh({ v: G.tailV, i: ti }, true);
    G.pvao = gl.createVertexArray(); G.pb = gl.createBuffer(); G.pv = new Float32Array((PMAX + SNOW) * 8);
    gl.bindVertexArray(G.pvao); gl.bindBuffer(gl.ARRAY_BUFFER, G.pb); gl.bufferData(gl.ARRAY_BUFFER, G.pv, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 16);
    gl.bindVertexArray(null);
  }
  function uniforms() { // спрашиваем готовность шейдеров только когда она нужна: до этого они собираются в стороне
    if (G.u) return true;
    for (const p of [G.main, G.part]) if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { if (!gl.isContextLost()) { dead = true; G.err = gl.getProgramInfoLog(p); } return false; }
    const loc = (p, names) => names.reduce((o, n) => { o[n] = gl.getUniformLocation(p, n); return o; }, {});
    G.u = loc(G.main, ['uP', 'uM', 'uMode', 'uB', 'uPk', 'uPn', 'uA', 'uC', 'uE', 'uR', 'uRefl', 'uEye', 'uF1', 'uF2', 'uF3', 'uAlpha', 'uF4', 'uTint', 'uRd', 'uMf']);
    G.pu = loc(G.part, ['uP', 'uS']);
    return true;
  }
  const compiled = () => !!G && (G.u || !G.par || gl.getProgramParameter(G.main, G.par.COMPLETION_STATUS_KHR));
  function init() { // завести холст и отправить шейдеры на сборку; вызывается в самом начале запуска
    if (gl || dead) return !dead;
    if (REDUCED() || window.__noGl) { dead = true; return false; }
    try {
      cv = document.createElement('canvas');
      cv.className = 'zef-cv';
      cv.setAttribute('aria-hidden', 'true');
      gl = cv.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'default', preserveDrawingBuffer: !!window.__zefKeep });
      if (!gl) { dead = true; return false; }
      compile();
    } catch (e) { dead = true; gl = null; return false; }
    // телефон забрал видеочип (свернули надолго): остаётся картинка; вернул — собираем заново
    cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; if (host) { host.live = false; host.box.classList.remove('live'); } });
    cv.addEventListener('webglcontextrestored', () => { lost = false; hot = false; try { compile(); kick(); } catch (e) { dead = true; } });
    return true;
  }

  // ---------- поза: мерки, настроения и движения — в 20-moves.js ----------
  const REST_POSE = ZEF_REST, MOODS = ZEF_MOODS, ACTS = ZEF_ACTS, KEYS = Object.keys(REST_POSE);
  let mood = 'idle', M0 = Object.assign({}, REST_POSE); // настроение плавно переходит: пружина без перелёта
  const NK = KEYS.length, IRY = KEYS.indexOf('ry'), IPS = KEYS.indexOf('ps');
  // позу переписываем много раз за кадр: готовая строчка на каждую мерку в разы быстрее перебора по именам
  const copy = new Function('a', 'b', KEYS.map((k) => 'a.' + k + '=b.' + k).join(';') + ';return a'); // a ← b
  const list = new Function('a', 'b', KEYS.map((k, i) => 'a[' + i + ']=b.' + k).join(';') + ';return a'); // поза → числа по порядку
  const blend = new Function('P', 'f', 'v', 'c', 'k', KEYS.map((q, i) => 'P.' + q + '+=(f[' + i + ']+v[' + i + ']*c-P.' + q + ')*k').join(';')); // прежняя поза, которая ещё катится, поверх новой
  const MV = new Float64Array(NK); // с какой скоростью сейчас меняется каждая мерка настроения
  const GOAL = {}; for (const m in MOODS) GOAL[m] = Float64Array.from(KEYS, (k) => (MOODS[m][k] === undefined ? REST_POSE[k] : MOODS[m][k]));
  let still0 = ''; // настроение, которое уже устоялось: считать нечего
  let raw = new Float64Array(NK), raw0 = new Float64Array(NK), rawDt = 0; // поза движения (без сдвига камеры, взгляда и моргания) сейчас и шагом раньше: по ним видно, как быстро она шла, когда её прервали
  let air = null, quiet = 1; // air — прервали в прыжке: долетает по той же дуге; quiet — спокойна ли: взгляд сам бегает только тогда
  let P = Object.assign({}, REST_POSE);
  let act = null, queue = [], scripted = null, fade = null, camZ = 1, camV = 0, pad = 0, padV = 0, pen = false; // pen — с книжкой ещё и карандаш; camZ — камера плавно отъезжает, если в прыжке голова или варежки не поместятся в поле
  let prop = '', flame = 0; // что в руках; горит ли свечка
  const room = () => (host ? { l: host.ox / host.px, r: (host.W - host.ox) / host.px } : { l: 1, r: 2 }); // сколько места слева и справа

  // ---------- физика ----------
  const spring = (v) => ({ x: v || 0, v: 0 });
  const step = (s, to, k, d, dt) => { s.v += ((to - s.x) * k - s.v * d) * dt; s.x += s.v * dt; };
  let sq, bX, bZ, tW, dent, knee, mB, mA, mO, mT, T, // m* — наушники: подпрыгивают вместе, вразнобой, разлетаются, отстают в повороте
    prev, tails, parts, blink, seed, glance, next, trick, bags, lean, breath, live, sway, relax, did; // lean — переносит вес с ноги на ногу; glance — глаза сами чуть перебегают; next, trick — когда чем-нибудь заняться и когда показать трюк
  const PMAX = 90, SNOW = 24;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; // свои случайные: сцена заставки повторяется
  function reset() {
    sq = spring(); bX = spring(); bZ = spring(); tW = spring(); dent = spring(); dent.p = [0, 0, BR]; dent.n = [0, 0, -1]; dent.on = 0; knee = spring();
    mB = spring(); mA = spring(); mO = spring(); mT = spring();
    T = 0; prev = null; parts = []; blink = { at: 1.6, t: -1 }; seed = 20261222; glance = { x: 0, y: 0, tx: 0, ty: 0, at: 2.4 }; next = 4.5; trick = 45; bags = {}; breath = { p: 0.21, hz: 0.28, dep: 1 }; live = 0; sway = 0; relax = 0; did = {};
    act = null; queue = []; scripted = null; fade = null; tails = null; soft = null; edge = [0, 0]; go[0] = go[1] = 0; air = null; quiet = 1; rawDt = 0; aheadN = 0; camZ = 1; camV = 0; lean = { x: 0, v: 0, to: 0, at: 3.4 }; pad = 0; padV = 0; prop = ''; flame = 0; flip = 1;
  }
  // та же деформация, что в шейдере: где окажется точка тела
  function deform(p) {
    let [x, y, z] = p;
    const t = clamp(y / BH, 0, 1.1), s = 1 + sq.x, b = 1 / Math.sqrt(s), w = 1 + (b - 1) * (1.3 - 0.7 * Math.abs(1.7 * t - 0.62));
    x *= w; z *= w; y *= s;
    const a = tW.x * t, c = Math.cos(a), n = Math.sin(a), x1 = c * x + n * z;
    z = -n * x + c * z; x = x1;
    x += bX.x * t * t; z += bZ.x * t * t; y -= (bX.x * bX.x + bZ.x * bZ.x) * t * t * t * 0.42;
    return [x, y, z];
  }
  let RM = null; // матрица всей фигуры
  function rootMatrix(q) { // стоит на льду, наклон — вокруг коньков, потом поворот и место
    const cy = Math.cos(q.ry), sy = Math.sin(q.ry), cr = Math.cos(q.roll), sr = Math.sin(q.roll), cp = Math.cos(q.pitch), sp = Math.sin(q.pitch);
    // roll — в плоскости экрана (после поворота), pitch — вперёд относительно лица
    const a = [cy, 0, -sy, sy * sp, cp, cy * sp, sy * cp, -sp, cy * cp]; // Ry · Rx, по столбцам
    const m = new Float32Array(16);
    for (let k = 0; k < 3; k++) { const x = a[k * 3], y = a[k * 3 + 1], z = a[k * 3 + 2]; m[k * 4] = cr * x + sr * y; m[k * 4 + 1] = -sr * x + cr * y; m[k * 4 + 2] = z; }
    m[12] = q.x; m[13] = q.y; m[14] = q.z; m[15] = 1;
    return m;
  }
  const mul = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
  const hipY = () => HIP - clamp(P.dn + knee.x, -0.05, 0.30); // присела — тело ниже, коньки на месте
  const inBody = (p) => { const d = deform(p); return mul(RM, [d[0], d[1] + hipY(), d[2]]); };

  let flip = 1; // сердечки — по очереди слева и справа
  function emit(type, n) {
    const q = room(), z = 1.16;
    const add = (p) => {
      if (parts.length >= PMAX) return;
      if (p.k > 0 && p.k < 5) { const m = p.s * 0.55 + 0.11; p.x = clamp(p.x, m - q.l / z, Math.max(m - q.l / z, q.r / z - m)); if (p.x < -q.l / z + m + 0.02) p.vx = Math.max(0, p.vx || 0); } // сердечки и звёздочки — целиком в поле
      parts.push(Object.assign({ vx: 0, vy: 0, vz: 0, g: 0, t: 0, r: 0, w: 0 }, p));
    };
    const at = (u, v, w) => inBody([u, v, w === undefined ? front(u, v) : w]);
    for (let i = 0; i < n; i++) {
      if (type === 'ice') {
        const a = rand() * TAU, v = 0.5 + rand() * 1.1;
        add({ k: 0, x: P.x + Math.cos(a) * 0.18, y: 0.02, z: P.z + Math.sin(a) * 0.12 + 0.05, vx: Math.cos(a) * v, vy: 0.5 + rand() * 1.1, vz: Math.sin(a) * v * 0.5, g: -4.2, s: 0.028 + rand() * 0.034, d: 0.45 + rand() * 0.3 });
      } else if (type === 'star') {
        const a = -0.35 + rand() * 3.85, R1 = 0.72 + rand() * 0.22;
        add({ k: 1, x: P.x + Math.cos(a) * R1, y: 1.12 + P.y + Math.sin(a) * 0.68, z: 0.1, vx: Math.cos(a) * 0.25, vy: 0.18, s: 0.13 + rand() * 0.13, t: -i * 0.09, d: 0.95, r: rand() * 0.5, w: 1.1 });
      } else if (type === 'heart') {
        const s = (flip = -flip);
        add({ k: 2, x: P.x + s * (0.60 + rand() * 0.16), y: 1.0 + rand() * 0.4, z: 0.2, vx: s * 0.06, vy: 0.36, s: 0.15 + rand() * 0.1, t: -i * 0.25, d: 1.5, r: (rand() - 0.5) * 0.5, sway: rand() * 6 });
      } else if (type === 'z') {
        const a = at(0.30, 1.05, 0.2);
        add({ k: 3, x: a[0] + 0.12 + i * 0.06, y: a[1] + 0.08, z: 0.1, vx: 0.16, vy: 0.27, s: 0.13 + 0.035 * i, t: -i * 0.75, d: 2.2, r: -0.12 });
      } else if (type === 'note') {
        const s = rand() < 0.5 ? -1 : 1;
        add({ k: 4, x: P.x + s * (0.62 + rand() * 0.12), y: 1.15 + rand() * 0.25, z: 0.2, vx: s * 0.05, vy: 0.30, s: 0.17 + rand() * 0.05, d: 1.9, r: (rand() - 0.5) * 0.4, sway: rand() * 6 });
      } else if (type === 'drop') {
        const s = i % 2 ? -1 : 1, a = at(0.30 * s, 1.0, 0.24);
        add({ k: 5, x: a[0] + 0.04 * s, y: a[1], z: a[2], vx: s * (0.35 + rand() * 0.25), vy: 0.7 + rand() * 0.3, g: -3.2, s: 0.10, t: -i * 0.09, d: 0.75 });
      } else if (type === 'puff') {
        const a = at(0.02, FACE - 0.19, BR + 0.06), c = Math.cos(P.ry), n = Math.sin(P.ry), v = 0.36 + rand() * 0.2;
        add({ k: 6, x: a[0], y: a[1], z: a[2] + 0.05, vx: n * v + (0.26 + rand() * 0.16) * (i % 2 ? -1 : 1) * c, vy: -0.16 + rand() * 0.08, vz: c * v * 0.6, s: 0.10 + rand() * 0.05, grow: 1.1, t: -i * 0.08, d: 0.95, r: (rand() - 0.5) * 0.8, soft: 0.8 });
      } else if (type === 'steam') {
        const a = at((i ? 0.03 : -0.03), 0.46, 0.62);
        add({ k: 6, x: a[0], y: a[1], z: a[2], vx: 0.03 * (i ? 1 : -1), vy: 0.24, s: 0.07, grow: 0.9, t: -i * 0.18, d: 1.1, r: rand(), soft: 0.55, sway: rand() * 6 });
      } else if (type === 'flake') {
        const s = i % 2 ? -1 : 1;
        add({ k: 7, x: P.x + s * (0.5 + rand() * 0.25), y: 1.75, z: 0.2, vx: s * 0.03, vy: -0.42, s: 0.13 + rand() * 0.04, t: -i * 0.2, d: 1.9, w: 0.8, sway: rand() * 6 });
      } else if (type === 'land') { // снежинка летит на варежку, лежит и тает
        const a = at(-0.68, 0.40, 0.36);
        add({ k: 7, x: a[0] - 0.05, y: a[1] + 1.02, z: a[2] + 0.05, vx: 0, vy: -0.62, s: 0.17, d: 3.0, w: 0.9, land: a[1] + 0.02 });
      } else if (type === 'gift') { // сердечко на протянутых варежках
        const a = at(0, 0.37, 0.88);
        add({ k: 2, x: a[0], y: a[1] + 0.10, z: a[2] + 0.06, vy: 0.035, s: 0.34, d: 2.45, pop: 1 }); // выскочило, полежало — и подалось к ней
      } else if (type === 'kiss') {
        const a = hands[0]; // слетает с варежки — вбок и к зрителю, а не через лицо
        add({ k: 2, x: a[0] - 0.02, y: a[1] + 0.10, z: a[2] + 0.1, vx: -0.17, vy: 0.40, vz: 0.9, s: 0.15, grow: 1.3, d: 1.4, r: 0.2, sway: 1 });
      } else if (type === 'conf') {
        const a = -Math.PI / 2 + (rand() - 0.5) * 2.3, v = 1.7 + rand() * 1.3;
        add({ k: 9, x: P.x + (rand() - 0.5) * 0.5, y: 1.3 + P.y, z: 0.15, vx: Math.sin(a + Math.PI / 2) * v * 0.6, vy: Math.cos(a + Math.PI / 2) * v * 0.55 + 0.6, g: -2.1, drag: 1.5, s: 0.075 + rand() * 0.035, d: 1.5 + rand() * 0.5, r: rand() * 6, w: (rand() - 0.5) * 14, c: rand() });
      } else if (type === 'five') {
        const m = hands[act && act.o.s < 0 ? 0 : 1], a = i / n * TAU + 0.3;
        add({ k: 1, x: m[0] + Math.cos(a) * 0.12, y: m[1] + 0.05 + Math.sin(a) * 0.12, z: m[2] + 0.1, vx: Math.cos(a) * 0.55, vy: Math.sin(a) * 0.55, s: 0.12 + rand() * 0.06, d: 0.55, r: a, w: 2 });
      } else if (type === 'orbit') { // звёздочки кружат над головой
        add({ k: 1, s: 0.15, x: 0, y: 0, z: 0, d: 2.5, orb: i / n * TAU, r: 0.3 * i, w: 1.5 });
      }
    }
  }
  const pick = (k, list) => { // по очереди вперемешку: пока не показала всё, не повторяется
    let b = bags[k];
    if (!b || !b.length) { b = bags[k] = list.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)), t = b[i]; b[i] = b[j]; b[j] = t; } if (b.length > 1 && b[b.length - 1] === bags[k + '!']) b.reverse(); }
    if (b.length > 1 && b[b.length - 1] === bags[k + '!']) b.unshift(b.pop());
    return (bags[k + '!'] = b.pop());
  };
  const IDLE = ['look', 'tilt', 'scarf', 'shuffle', 'muff', 'hum', 'warm', 'toe', 'wink', 'kick', 'snow', 'cheek', 'aww'], TRICKS = ['spin', 'hop', 'turn', 'swan', 'dance', 'glide', 'leap'];
  let temper = null; // чем занята сегодня: {idle: [ещё мелочи], calm: не показывать трюки}

  const seenY = (y, z) => (Math.cos(TILT) * y - Math.sin(TILT) * z) / (1 - (Math.sin(TILT) * y + Math.cos(TILT) * z) / DIST); // на какой высоте точка видна: ближе и выше — кажется выше
  const BASE = Object.assign({}, REST_POSE), BACK = Object.assign({}, REST_POSE); // поза до движения; поза движения чуть раньше — для руки, которая догоняет
  const LAG = 0.065, ARM = { l: KEYS.filter((k) => /^l[rfkuvwqtm]$/.test(k)), r: KEYS.filter((k) => /^r[rfkuvwqtm]$/.test(k)) }; // на сколько секунд одна рука позади другой
  const HOLD = [0.034, 0.020, 0.040, 0.010, 1]; // чем живёт, пока держит позу: вбок, вперёд, поворот, наклон, темп; своё у движения — поле hold
  const aim = [0, 0]; let aheadN = 0; // куда сдвинуться и какая высота впереди
  const AHEAD = Object.assign({}, REST_POSE); // поза, какой она будет чуть позже

  function advance(dt) { // один шаг времени
    T += dt;
    // настроение — плавно
    if (still0 !== mood) {
      const to = GOAL[mood] || GOAL.idle, wm = 12; let far = 0;
      for (let i = 0; i < NK; i++) { const k = KEYS[i], e = to[i] - M0[k]; if (!e && !MV[i]) continue; MV[i] += (wm * wm * e - 2 * wm * MV[i]) * dt; M0[k] += MV[i] * dt; far = Math.max(far, Math.abs(e), Math.abs(MV[i])); }
      if (far < 1e-5) { still0 = mood; for (let i = 0; i < NK; i++) { M0[KEYS[i]] = to[i]; MV[i] = 0; } } else still0 = '';
    }
    copy(P, M0);
    // дыхание, покачивание, моргание, взгляд
    const B = breath; B.p += dt * B.hz * (mood === 'sleep' ? 0.55 : 1);
    if (B.p >= 1) { B.p -= 1; B.hz = 0.205 + rand() * 0.13; B.dep = 0.82 + rand() * 0.36; } // каждый вдох своей длины и глубины; вдох короче выдоха
    const br = -1 + B.dep * (B.p < 0.42 ? 1 - Math.cos(Math.PI * B.p / 0.42) : 1 + Math.cos(Math.PI * (B.p - 0.42) / 0.58));
    P.sq += 0.014 * br; P.bx += 0.010 * Math.sin(T * 0.83) + 0.009 * Math.sin(T * 0.47); P.roll += 0.008 * Math.sin(T * 0.61 + 0.5);
    P.lr += 0.04 * br; P.rr += 0.04 * br; P.bl += 0.002 * br; P.br += 0.002 * br;
    if (T > glance.at) { const far = rand() < 0.45; glance.tx = far ? (rand() - 0.5) * 0.03 : 0; glance.ty = far ? (rand() - 0.4) * 0.012 : 0; glance.at = T + 0.7 + rand() * 2.4; }
    const kg = 1 - Math.exp(-dt * 22); glance.x += (glance.tx - glance.x) * kg; glance.y += (glance.ty - glance.y) * kg;
    // стоит спокойно — переносит вес с ноги на ногу: тело чуть вбок, у свободной ножки приподнята пятка
    if (act || !idleOn || mood === 'sleep') lean.to = 0;
    else if (T > lean.at) { lean.to = lean.to ? 0 : rand() < 0.5 ? -1 : 1; lean.at = T + 2.2 + rand() * 2.6; }
    lean.v += (14 * (lean.to - lean.x) - 7.4 * lean.v) * dt; lean.x += lean.v * dt;
    if (Math.abs(lean.x) > 0.002) { const w = lean.x, f = w > 0 ? 'f1' : 'f2', q = Math.abs(w); P.x += 0.030 * w; P.f1x -= 0.030 * w; P.f2x -= 0.030 * w; P.bx -= 0.034 * w; P.dn += 0.012 * q; P[f + 'p'] -= 0.16 * q; P[f + 'a'] -= 0.14 * w; }
    // движение
    let pose = -1, hold = HOLD; // pose — как быстро сейчас идёт само движение
    if (!act && queue.length && T >= queue[0].at) start(queue.shift());
    if (act) {
      const pace = act.pace || 1, t = (T - act.at) * pace, A = ACTS[act.k], q = room();
      if (A.ev) for (const e of A.ev) if (t >= e[0] && t - dt * pace < e[0]) emit(e[1], e[2]);
      copy(BASE, P); A.f(Math.min(t, A.d), P, act.o, q);
      copy(AHEAD, BASE); A.f(Math.min(t + 0.1, A.d), AHEAD, act.o, q); go[0] = (AHEAD.x - P.x) * 10 * pace; go[1] = (AHEAD.z - P.z) * 10 * pace; // куда поедет в следующий миг: туда заранее смотрят коньки
      pose = Math.abs(AHEAD.bx - P.bx) + Math.abs(AHEAD.bz - P.bz) + Math.abs(AHEAD.ry - P.ry) + Math.abs(AHEAD.roll - P.roll) + Math.abs(AHEAD.dn - P.dn) + 2 * Math.abs(AHEAD.x - P.x) + 2 * Math.abs(AHEAD.y - P.y);
      hold = A.hold || HOLD;
      const lead = 0.7 * S(t, 0, 0.12); // глаза и брови — раньше тела
      P.lx += (AHEAD.lx - P.lx) * lead; P.ly += (AHEAD.ly - P.ly) * lead; P.bl += (AHEAD.bl - P.bl) * lead; P.br += (AHEAD.br - P.br) * lead;
      if (!A.sync && t < A.d) { // руки не кадр в кадр: вторая чуть догоняет первую
        copy(BACK, BASE); A.f(Math.min(t, A.d) - LAG * S(t, 0, 0.2) * (1 - S(t, A.d - 0.4, A.d)), BACK, act.o, q);
        for (const k of ARM[act.late || 'r']) P[k] = BACK[k];
      }
      if (act.amp) { const w = act.amp; P.bx = mix(BASE.bx, P.bx, w); P.bz = mix(BASE.bz, P.bz, w); P.tw = mix(BASE.tw, P.tw, w); P.lr = mix(BASE.lr, P.lr, w); P.rr = mix(BASE.rr, P.rr, w); }
      flame = A.flame && t > A.flame[0] && t < A.flame[1] ? Math.min(1, (t - A.flame[0]) * 5, (A.flame[1] - t) * 9) : 0;
      if (t >= A.d) { unwind(Math.round(P.ry / TAU)); go[0] = go[1] = 0; act = null; flame = 0; next = T + 4.6 + rand() * 2.8; }
    } else if (idleOn && T > next) { // сама себя развлекает: мелочь каждые 5–8 секунд, трюк — примерно раз в минуту
      if (mood === 'sleep' || mood === 'watch') next = T + 3;
      else {
        const lively = mood !== 'love' && mood !== 'care', more = temper && temper.idle || [], big = lively && T > trick && !(temper && temper.calm);
        let k;
        if (big) { trick = T + 50 + rand() * 20; k = host && host.o.lap && rand() < 0.3 ? 'lap' : pick('trick', TRICKS); } else k = lively ? pick('idle', IDLE.concat(more, more)) : 'tilt';
        play(k, { s: rand() < 0.5 ? -1 : 1 });
      }
    }
    // держит позу — не застывает: тело и руки понемногу дышат, покачиваются, переносят вес
    live += ((mood === 'sleep' ? 0.1 : pose < 0 ? 0.3 : 1 - S(pose, 0.004, 0.035)) - live) * (1 - Math.exp(-dt * 7)); sway += dt * hold[4];
    if (live > 0.004) {
      const a = Math.sin(sway * 1.9), b = Math.sin(sway * 1.27 + 1.1), c = Math.sin(sway * 2.6 + 2.3);
      P.bx += live * hold[0] * (0.7 * a + 0.3 * b); P.bz += live * hold[1] * (0.6 * b + 0.4 * c); P.ry += live * hold[2] * b; P.roll += live * hold[3] * a; P.dn += live * 0.006 * (1 + c);
      P.lr += live * 0.045 * b; P.rr += live * 0.045 * c; const u = live * 0.006; P.lv += u * b; P.rv += u * b;
    }
    if (fade) { // движение прервали новым: прежнее ещё чуть катится со своей скоростью и на ходу перетекает в новое
      const s = T - fade.t, k = 1 - S(s, 0, fade.d), c = COAST * (1 - Math.exp(-s / COAST));
      if (k <= 0) fade = null; else { const y = P.y, h = P.ps; blend(P, fade.from, fade.v, c, k); if (fade.air) P.y = y; P.ps = Math.max(h, fade.from[IPS] * (1 - S(s, 0, 0.16))); } // предмет прячется, пока варежки ещё рядом
    }
    if (air) { air.v -= GRAV * dt; air.y += air.v * dt; if (air.y > 0) P.y += air.y; else air = null; }
    if (prop && P.ps < 0.01 && !(act && ACTS[act.k].prop === prop)) prop = '';
    pen = prop === 'book' && (act && ACTS[act.k].prop ? act.k === 'jot' : pen); // запись прервали — карандаш убирается вместе с книжкой
    { const o = raw0; raw0 = raw; raw = list(o, P); rawDt = dt; }
    quiet += ((act ? 0 : 1) - quiet) * (1 - Math.exp(-dt * 10)); P.lx += glance.x * quiet; P.ly += glance.y * 0.8 * quiet;
    if (T > blink.at) { blink.t = T; blink.at = T + (rand() < 0.18 ? 0.32 : 2.0 + rand() * 3); } // изредка — два раза подряд
    if (blink.t >= 0) { const b = (T - blink.t) / 0.2; if (b < 1) P.eo *= 1 - 0.99 * Math.sin(Math.PI * Math.pow(b, 0.8)); }
    if (mood === 'sleep' && Math.floor(T / 3.2) !== Math.floor((T - dt) / 3.2)) emit('z', 3);
    if (mood === 'love' && Math.floor(T / 1.9) !== Math.floor((T - dt) / 1.9)) emit('heart', 1);
    // раскинет руки у самого края — отъезжает заранее и плавно, чтобы варежка не обрезалась: смотрим движение на треть секунды вперёд
    if (aheadN++ % 2 === 0) { // через шаг: камере этого хватает, а считается вдвое меньше
    let to2 = 0, high = 0; // high — самое высокое место за ближайшие полсекунды: камера отъезжает ровно настолько и заранее
    if (host && !(act && ACTS[act.k].free)) {
      const q = room(), z = zoomOf(host), m0 = prop === 'bell' ? 0.30 : 0.17;
      for (let i = 0; i < (act ? 5 : 1); i++) {
        let Q = P;
        if (i) { Q = copy(AHEAD, M0); if (act) { const t = (T - act.at) * (act.pace || 1) + i * 0.13; if (t < ACTS[act.k].d) ACTS[act.k].f(t, Q, act.o, q); } if (air) { const j = i * 0.13; Q.y += Math.max(0, air.y + air.v * j - GRAV * j * j / 2); } }
        let lo = Q.x - BR, hi = Q.x + BR; const m = m0 + 0.3 * Math.max(Q.lm, Q.rm);
        const fly = S(Q.y, 0.01, 0.1); high = Math.max(high, seenY(Q.y + HIP - Q.dn + BH * (1 + Math.max(0, Q.sq) + 0.09 * fly) + 0.13 + 0.03 * fly, Q.z));
        for (const s of [-1, 1]) { const c = armAt(Q, s).c, h = c[1] / BH; high = Math.max(high, seenY(Q.y + HIP - Q.dn + c[1] * (1 + Q.sq + 0.09 * fly) + 0.18 + 0.03 * fly, Q.z + Math.cos(Q.ry) * c[2])); if (i > 3) continue; const x = Q.x + Math.cos(Q.ry) * (c[0] + Q.bx * h * h) + Math.sin(Q.ry) * c[2] + Math.sin(Q.roll) * (HIP + c[1]), y = x * (1 + Math.max(0, Q.z + Math.cos(Q.ry) * c[2]) / DIST); lo = Math.min(lo, y); hi = Math.max(hi, y); }
        if (i > 3) break;
        const a = Math.max(0, m - lo - q.l / z), b = Math.max(0, hi + m - q.r / z), v = clamp(a && b ? (a - b) / 2 : a - b, -0.34, 0.34);
        if (Math.abs(v) > Math.abs(to2)) to2 = v;
      }
    }
    aim[0] = to2; aim[1] = high; }
    const to2 = aim[0], high = aim[1];
    const pk = Math.abs(to2) > Math.abs(pad) ? 17 : 6; padV += (pk * pk * (to2 - pad) - 2 * pk * padV) * dt; pad += padV * dt;
    P.x += pad;
    const top = host ? Math.min(host.oy / host.px - 0.03, host.o.roof || 9) : 9, need = high * P.zoom, fit2 = need > top ? top / need : 1, ck = fit2 < camZ ? 9.5 : 3.6; // отъезжает быстро, возвращается не спеша
    camV += (ck * ck * (fit2 - camZ) - 2 * ck * camV) * dt; camZ += camV * dt;
    // инерция: ускорение фигуры гнёт и сжимает мягкое тело
    let out = 0, push = null;
    if (prev && (Math.abs(P.x - prev.x) > 0.35 || Math.abs(P.y - prev.y) > 0.6)) { // появилась в другом месте (выезд из-за края): переносим и шарф, без рывка
      const dx = P.x - prev.x, dy = P.y - prev.y, dz = P.z - prev.z;
      if (tails) for (const t of tails) for (const n of t.q) for (const v of [n.p, n.o]) { v[0] += dx; v[1] += dy; v[2] += dz; }
      prev = { vx: 0, vy: 0, vz: 0, w: 0, x: P.x, y: P.y, z: P.z, ry: P.ry };
    }
    if (prev) {
      const vx = (P.x - prev.x) / dt, vy = (P.y - prev.y) / dt, vz = (P.z - prev.z) / dt, w = (P.ry - prev.ry) / dt;
      const ax = clamp((vx - prev.vx) / dt, -40, 40), ay = clamp((vy - prev.vy) / dt, -60, 90), az = clamp((vz - prev.vz) / dt, -40, 40), aw = clamp((w - prev.w) / dt, -160, 160);
      const c = Math.cos(P.ry), s = Math.sin(P.ry), side = ax * c - az * s;
      bX.v -= side * 1.5 * dt; bZ.v -= (ax * s + az * c) * 1.5 * dt; sq.v -= ay * 0.55 * dt; tW.v -= aw * 0.12 * dt;
      mB.v -= ay * 0.12 * dt; mA.v -= side * 0.16 * dt; mT.v -= aw * 0.012 * dt;
      out = Math.min(0.03, w * w * 0.00022);
      if (prev.y > 0.012 && P.y <= 0.012 && prev.vy < -0.5) knee.v += Math.min(3.2, -prev.vy); // приземлилась — колени пружинят
      push = [-side * 0.5, -ay * 0.35, 0]; // руки тяжелее воздуха: отстают в прыжке и на приземлении
      P.lx += clamp(w * 0.0035, -0.016, 0.016); // в повороте глаза смотрят туда раньше тела
      prev.vx = vx; prev.vy = vy; prev.vz = vz; prev.w = w;
    } else prev = { vx: 0, vy: 0, vz: 0, w: 0 };
    prev.x = P.x; prev.y = P.y; prev.z = P.z; prev.ry = P.ry;
    if (relax) { const k = relax * (1 - Math.exp(-dt * 26)); sq.v += k; relax = relax < 0.01 ? 0 : relax - k; } // палец отпустили: расправляется мягко
    const sv = sq.v, bv = bX.v;
    step(sq, P.sq - 0.09 * dent.on, 210, 10.5, dt); step(bX, P.bx, 120, 8.5, dt); step(bZ, P.bz, 120, 8.5, dt); step(tW, P.tw, 150, 9, dt);
    step(knee, 0, 250, 15, dt); knee.x = clamp(knee.x, -0.03, 0.16);
    step(dent, dent.on ? 0.17 : 0, dent.on ? 260 : 190, dent.on ? 22 : 7.5, dt);
    mB.v -= (sq.v - sv) * 0.28; mA.v -= (bX.v - bv) * 0.16; // наушники тяжелее меха: отстают от тела
    step(mB, P.mu, 230, 10, dt); step(mA, 0, 210, 9, dt); step(mO, out, 160, 10, dt); step(mT, 0, 150, 8, dt);
    mB.x = clamp(mB.x, -0.05, 0.09); mA.x = clamp(mA.x, -0.04, 0.04); mO.x = clamp(mO.x, -0.02, 0.05); mT.x = clamp(mT.x, -0.05, 0.05);
    sq.x = clamp(sq.x, -0.34, 0.26); bX.x = clamp(bX.x, -0.5, 0.5); bZ.x = clamp(bZ.x, -0.5, 0.5); tW.x = clamp(tW.x, -0.8, 0.8);
    RM = rootMatrix(P);
    limbs(dt, push);
    scarfStep(dt);
    // частицы
    for (const p of parts) {
      p.t += dt; if (p.t < 0) continue;
      if (p.orb !== undefined) { const a = p.orb + T * 3.4, c = inBody([0, BH + 0.10, 0]); p.x = c[0] + Math.cos(a) * 0.42; p.y = c[1] + 0.02 + Math.sin(a) * 0.05; p.z = c[2] + Math.sin(a) * 0.42; p.r += p.w * dt; continue; }
      if (p.pop && p.t > 1.5) p.vy -= 0.45 * dt;
      p.vy += p.g * dt; if (p.drag) { const q = Math.exp(-p.drag * dt); p.vx *= q; p.vy *= q; }
      p.x += (p.vx + (p.sway ? 0.12 * Math.sin(p.t * 3 + p.sway) : 0)) * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.r += p.w * dt;
      if (p.land && p.y < p.land) { p.y = p.land; p.vy = 0; p.w = 0; }
      if (p.k === 0 && p.y < 0.01) { p.y = 0.01; p.vy = 0; p.vx *= 0.9; p.vz *= 0.9; }
    }
    parts = parts.filter((p) => p.t < p.d);
  }
  function start(a) { act = a; const p = ACTS[a.k].prop; if (p) { if (fade && prop !== p) fade.from[IPS] = 0; prop = p; } }

  // ---------- руки и ножки по точкам, варежки и ботинки — матрицами ----------
  const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1e-5; return [a[0] / l, a[1] / l, a[2] / l]; };
  const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const turnV = (v) => [RM[0] * v[0] + RM[4] * v[1] + RM[8] * v[2], RM[1] * v[0] + RM[5] * v[1] + RM[9] * v[2], RM[2] * v[0] + RM[6] * v[1] + RM[10] * v[2]];
  const basis = (X, Y, Z, w) => new Float32Array([X[0], X[1], X[2], 0, Y[0], Y[1], Y[2], 0, Z[0], Z[1], Z[2], 0, w[0], w[1], w[2], 1]);
  let LM = { tubes: [], boots: [], mitts: [] }; // готовые конечности этого кадра
  const hands = [[0, 0, 0], [0, 0, 0]]; // где середины варежек: левая, правая
  const LEG = 0.345, EDGE = [[0, 0.012, 0.13], [0, 0, 0], [0, 0.006, -0.16]]; // длина ножки; носок, середина и пятка лезвия
  // по пути от a к b — вокруг тела, а не сквозь него: по углу, удалению и высоте
  const around = (a, b, k) => {
    const A = Math.atan2(a[0], a[2]), B = Math.atan2(b[0], b[2]), q = A + (B - A) * k, r = mix(Math.hypot(a[0], a[2]), Math.hypot(b[0], b[2]), k);
    return [Math.sin(q) * r, mix(a[1], b[1], k), Math.cos(q) * r];
  };
  // направление плавно поворачивается от a к b (кисть не перещёлкивает, даже если рука разворачивается почти назад)
  const veer = (a, b, k) => {
    const d = clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1);
    if (d < -0.9) { const m = norm([a[0] + b[0], a[1] + b[1], a[2] + b[2] + 1]); return k < 0.5 ? veer(a, m, k * 2) : veer(m, b, k * 2 - 1); }
    const th = Math.acos(d), n = Math.sin(th);
    if (n < 1e-3) return k < 0.5 ? a : b;
    const u = Math.sin((1 - k) * th) / n, v = Math.sin(k * th) / n;
    return [a[0] * u + b[0] * v, a[1] * u + b[1] * v, a[2] * u + b[2] * v];
  };
  // где в позе Q должна быть рука (в осях тела): c — середина варежки, d — куда она смотрит, e — локоть, h — куда большой палец
  function armAt(Q, s) {
    const n = s < 0 ? 'l' : 'r', up = Q[n + 'r'], fw = Q[n + 'f'], base = [s * (BR - 0.045), SHOULDER, 0.05], L = 0.36 + 0.25 * S(up, 1.8, 2.55); // поднятая рука тянется: выше щёк
    const su = Math.sin(up), cu = Math.cos(up), ln = 1 / Math.sqrt(1 + fw * fw * 0.5), high = S(up, 0.5, 1.4);
    // свободная рука: плечо → локоть → запястье
    const w = [base[0] + s * su * L * ln + s * 0.05, base[1] - cu * L * ln, base[2] + fw * L * ln];
    let e = [base[0] + s * (su * mix(0.42, 0.5, high) * L + mix(0.035, 0.10, high)), base[1] - cu * mix(0.60, 0.42, high) * L - 0.055, base[2] + fw * 0.35 * L + 0.03]; // опущенная рука расходится колоколом, поднятая — дугой
    let d = norm([w[0] - e[0], w[1] - e[1], w[2] - e[2]]), c = [w[0] + d[0] * 0.12, w[1] + d[1] * 0.12, w[2] + d[2] * 0.12], h = [mix(-0.35 * s, -0.55 * s, high), high, 1 - 0.85 * high];
    const reach = (pt, k) => { // к точке у тела; локоть — сбоку, чтобы рука огибала тело
      if (k <= 0.001) return;
      const g = [s * (BR + 0.15 + 0.10 * S(pt[1], 0.5, 0.9) * S(Math.abs(pt[0]), 0.3, 0.6)), mix(SHOULDER, pt[1], 0.35) - 0.10, clamp(pt[2] * 0.62, 0.06, 0.52)], up2 = S(pt[1], 0.86, 0.97); g[0] += s * 0.12 * up2; g[1] += 0.30 * up2; // ко лбу — локоть выше и дальше: рука не ложится на глаза
      const q = clamp(Q[n + 'q'], 0, 1); if (q) { g[0] = mix(g[0], s * (Math.abs(pt[0]) + 0.34), q); g[1] = mix(g[1], pt[1] - 0.05, q); g[2] = mix(g[2], pt[2] * 0.66, q); }
      c = around(c, pt, k); { const w = 1 + 0.34 * k * (1 - k); c[0] *= w; c[2] *= w; } e = around(e, g, k); d = veer(d, norm([pt[0] - g[0], pt[1] - g[1], pt[2] - g[2]]), k);
      const h2 = [-0.7 * s, 0.75, 0.15]; h = h.map((v, i) => mix(v, h2[i], k));
    };
    reach([Q[n + 'u'] * s, Q[n + 'v'], Q[n + 'w']], clamp(Q[n + 'k'], 0, 1));
    reach([s * 0.075, SHOULDER - 0.055 + s * 0.045, BR + 0.075 + s * 0.014], clamp(Q.hug, 0, 1));
    const th = clamp(Q[n + 't'], 0, 1); if (th) h = h.map((v, i) => mix(v, i === 1 ? 1 : 0, th)); // большой палец вверх
    return { base, c, d, e, h };
  }
  // руки мягкие: варежка догоняет своё место на пружине, чуть перелетает и успокаивается; левая и правая — чуть вразнобой
  const go = [0, 0];
  const gauge = { ice: 0, deep: 0 }; // для проверок: низ коньков надо льдом, варежка в теле (насколько глубоко)
  let soft = null, edge = [0, 0]; // go — скорость, с какой поедет; edge — на сколько довёрнут каждый конёк, чтобы лезвие ехало вдоль хода, а не боком
  function limbs(dt, push) {
    const tubes = [], boots = [], mitts = [];
    if (!soft) soft = [null, null];
    [-1, 1].forEach((s, side) => {
      const n = s < 0 ? 'l' : 'r', a = armAt(P, s), q = soft[side] || (soft[side] = { p: a.c.slice(), v: [0, 0, 0], t: a.c.slice() }), w = side ? 31 : 28, z = 0.62;
      if (dt) {
        for (let i = 0; i < 3; i++) {
          const vt = clamp((a.c[i] - q.t[i]) / dt, -9, 9);
          q.v[i] += (w * w * (a.c[i] - q.p[i]) + 2 * z * w * (vt - q.v[i]) + (push ? push[i] : 0)) * dt; q.p[i] += q.v[i] * dt;
          const o = clamp(q.p[i] - a.c[i], -0.16, 0.16); q.p[i] = a.c[i] + o;
        }
        q.t = a.c.slice();
      }
      const o = [q.p[0] - a.c[0], q.p[1] - a.c[1], q.p[2] - a.c[2]], c = q.p, r = Math.hypot(c[0], c[2]);
      if (c[1] > 0.02 && c[1] < BH && r < BR + 0.05 && r > 0.01) { const k = Math.min(1.35, (BR + 0.05) / r) - 1; c[0] += c[0] * k; c[2] += c[2] * k; } // перелёт — не в тело
      const hand = [c[0] - a.d[0] * 0.12, c[1] - a.d[1] * 0.12, c[2] - a.d[2] * 0.12], elb = [a.e[0] + o[0] * 0.4, a.e[1] + o[1] * 0.4, a.e[2] + o[2] * 0.4];
      const A = inBody(a.base), C = inBody(elb), E = inBody(hand), M = inBody(c), Y = norm([M[0] - E[0], M[1] - E[1], M[2] - E[2]]);
      tubes.push({ a: A, c: C, e: E, r0: 0.056, r1: 0.046 });
      const hint = turnV(a.h), dh = hint[0] * Y[0] + hint[1] * Y[1] + hint[2] * Y[2]; let X = [hint[0] - Y[0] * dh, hint[1] - Y[1] * dh, hint[2] - Y[2] * dh];
      if (Math.hypot(X[0], X[1], X[2]) < 0.05) X = turnV([0, 0, 1]); X = norm(X);
      const big = 1 + P[n + 'm'], fist = clamp(P[n + 't'], 0, 1), by = (v, q) => [v[0] * big * q, v[1] * big * q, v[2] * big * q];
      mitts.push(basis(by(X, 1 + 0.42 * fist), by(Y, 1 - 0.14 * fist), by(cross3(X, Y), 1), // «класс»: кулачок, палец длиннее
        [E[0] - Y[0] * 0.012, E[1] - Y[1] * 0.012, E[2] - Y[2] * 0.012])); hands[side] = [E[0] + Y[0] * 0.12, E[1] + Y[1] * 0.12, E[2] + Y[2] * 0.12];
      // ботинок: носок вверх (p), разворот (a), место; всё — в осях фигуры
      const f = s < 0 ? 'f1' : 'f2';
      if (dt) {
        const v = Math.hypot(go[0], go[1]); let to = 0;
        if (v > 0.2 && P[f + 'y'] < 0.05 && P.y < 0.02) { to = Math.atan2(go[0], go[1]) - P.ry - P[f + 'a']; to -= Math.round(to / Math.PI) * Math.PI; to = clamp(to, -1, 1) * S(v, 0.15, 0.6) * (1 - P.sk); }
        edge[side] += (to - edge[side]) * (1 - Math.exp(-dt * 20));
      }
      const t = P[f + 'a'] + edge[side], p = P[f + 'p'], ca = Math.cos(t), sa = Math.sin(t), cp = Math.cos(p), sp = Math.sin(p);
      const cr = Math.cos(P[f + 'r']), sr = Math.sin(P[f + 'r']), lean = (x, y, z) => turnV([x * cr + y * sr, y * cr - x * sr, z]);
      const m = basis(lean(ca, 0, -sa), lean(-sa * sp, cp, -ca * sp), lean(sa * cp, sp, ca * cp), mul(RM, [s * 0.165 + P[f + 'x'], P[f + 'y'], P[f + 'z'] + 0.02]));
      const low = Math.min(...EDGE.map((e) => m[5] * e[1] + m[9] * e[2] + m[13])); if (low < 0) m[13] -= low; // лезвие стоит на льду, а не под ним
      const hip = inBody([s * 0.155, 0.09, 0]); let ank = mul(m, [0, 0.29, -0.035]), l = Math.hypot(hip[0] - ank[0], hip[1] - ank[1], hip[2] - ank[2]);
      if (l > LEG + 0.05) { const k = 1 - (LEG + 0.05) / l; for (let i = 0; i < 3; i++) m[12 + i] += (hip[i] - ank[i]) * k; ank = mul(m, [0, 0.29, -0.035]); l = LEG + 0.05; } // нога не резиновая
      boots.push(m);
      const kn = 0.03 + 1.7 * Math.sqrt(Math.max(0, LEG * LEG - l * l) / 4), bend = turnV([s * 0.22 * kn, 0, kn]), end = mul(m, [0, 0.25, -0.03]); // колено — вперёд и чуть наружу
      // нога входит в ботинок вдоль голенища, куда бы ни смотрел носок
      tubes.push({ a: hip, c: [0, 1, 2].map((i) => mix((hip[i] + ank[i]) / 2, end[i] + m[4 + i] * (0.04 + l * 0.5), 0.8) + bend[i] * 0.9), e: end, r0: 0.060, r1: 0.052 });
    });
    LM = { tubes, boots, mitts };
    gauge.ice = Math.min(...boots.map((m) => Math.min(...EDGE.map((e) => m[5] * e[1] + m[9] * e[2] + m[13]))));
    gauge.deep = Math.max(...soft.map((q) => (q.p[1] > 0.03 && q.p[1] < BH - 0.04 ? BR - Math.hypot(q.p[0], q.p[2]) : -1)));
  }

  // концы шарфа: у каждого 6 звеньев, висят из узла; длинный — спереди
  const LINK = [0.077, 0.046], NL = 7;
  function scarfStep(dt) {
    const kx = KNOT[0], kz = Math.sqrt(BR * BR - kx * kx) + 0.085;
    const roots = [[kx - 0.012, KNOT[1] - 0.050, kz], [kx + 0.055, KNOT[1] - 0.040, kz - 0.035]];
    const axisA = inBody([0, 0.02, 0]), axisB = inBody([0, SCARF, 0]);
    if (!tails) tails = roots.map((r, k) => { const a = inBody(r); return { L: LINK[k], q: Array.from({ length: NL }, (_, i) => { const p = [a[0] + (k ? 0.02 : -0.004) * i, a[1] - i * LINK[k], a[2] + 0.004 * i]; return { p, o: p.slice() }; }) }; });
    tails.forEach((t, k) => {
      const a = inBody(roots[k]);
      t.q[0].p = a; t.q[0].o = a.slice();
      const drag = Math.exp(-dt * 2.6);
      for (let i = 1; i < NL; i++) {
        const n = t.q[i], p = n.p, o = n.o, v = [(p[0] - o[0]) * drag, (p[1] - o[1]) * drag, (p[2] - o[2]) * drag];
        n.o = p.slice();
        p[0] += v[0]; p[1] += v[1] - 7.5 * dt * dt; p[2] += v[2];
      }
      for (let it = 0; it < 5; it++) {
        for (let i = 1; i < NL; i++) {
          const A = t.q[i - 1].p, B = t.q[i].p, dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2], l = Math.hypot(dx, dy, dz) || 1e-4, e = (l - t.L) / l, w = i === 1 ? 0 : 0.5;
          A[0] += dx * e * w; A[1] += dy * e * w; A[2] += dz * e * w;
          B[0] -= dx * e * (1 - w); B[1] -= dy * e * (1 - w); B[2] -= dz * e * (1 - w);
        }
        for (let i = 1; i < NL; i++) { // не проваливается в тело и лёд
          const B = t.q[i].p, ab = [axisB[0] - axisA[0], axisB[1] - axisA[1], axisB[2] - axisA[2]], L2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2];
          const h = clamp(((B[0] - axisA[0]) * ab[0] + (B[1] - axisA[1]) * ab[1] + (B[2] - axisA[2]) * ab[2]) / L2, -0.1, 1);
          const cx = axisA[0] + ab[0] * h, cz = axisA[2] + ab[2] * h, dx = B[0] - cx, dz = B[2] - cz, d = Math.hypot(dx, dz) || 1e-4, R1 = BR + 0.042 + k * 0.012 - sq.x * 0.3 + 0.03 * S(h, 0.75, 1);
          if (d < R1 && B[1] > axisA[1] - 0.05) { const e = R1 / d - 1, O = t.q[i].o; B[0] += dx * e; B[2] += dz * e; O[0] += dx * e * 0.85; O[2] += dz * e * 0.85; } // отодвигаем вместе с прошлым местом: тело не отшвыривает шарф
          if (B[1] < 0.05) B[1] = 0.05;
        }
      }
    });
  }
  function tailMesh() { // плоская вязаная лента вдоль звеньев
    const V = G.tailV;
    let w = 0;
    const F = [Math.sin(P.ry), 0, Math.cos(P.ry)];
    tails.forEach((t, k) => {
      const Q = t.q.map((n) => n.p), at = (s) => {
        const f = clamp(s, 0, 1) * (NL - 1), i = Math.min(NL - 2, Math.floor(f)), u = f - i, g = (j) => Q[clamp(j, 0, NL - 1)], a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2);
        return [0, 1, 2].map((e) => 0.5 * (2 * b[e] + (c[e] - a[e]) * u + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * u * u + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * u * u * u));
      };
      const wd = k ? 0.060 : 0.080;
      for (let j = 0; j < TAILN; j++) {
        const s = j / (TAILN - 1), c = at(s), c2 = at(Math.min(1, s + 0.03)), c1 = at(Math.max(0, s - 0.03));
        let tx = c2[0] - c1[0], ty = c2[1] - c1[1], tz = c2[2] - c1[2], l = Math.hypot(tx, ty, tz) || 1;
        tx /= l; ty /= l; tz /= l;
        let nx = F[0] - tx * (F[0] * tx + F[2] * tz), ny = -ty * (F[0] * tx + F[2] * tz), nz = F[2] - tz * (F[0] * tx + F[2] * tz);
        l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
        const bx = ty * nz - tz * ny, by = tz * nx - tx * nz, bz = tx * ny - ty * nx;
        const W = wd * (0.82 + 0.26 * s), H = 0.027 * (s > 0.86 ? 0.6 : 1);
        for (let i = 0; i <= TAILM; i++) {
          const a = i / TAILM * TAU, ca = Math.cos(a), sa = Math.sin(a), e = Math.sign(ca) * Math.pow(Math.abs(ca), 0.7);
          V[w++] = c[0] + bx * e * W + nx * sa * H; V[w++] = c[1] + by * e * W + ny * sa * H; V[w++] = c[2] + bz * e * W + nz * sa * H;
          const q1 = ca * H, q2 = sa * W, ql = Math.hypot(q1, q2) || 1;
          V[w++] = (bx * q1 + nx * q2) / ql; V[w++] = (by * q1 + ny * q2) / ql; V[w++] = (bz * q1 + nz * q2) / ql;
          V[w++] = e * 0.5 + 0.5; V[w++] = s; V[w++] = 1;
        }
      }
    });
  }

  // ---------- кадр ----------
  let host = null; // {frame, box, W, H, px: пикселей в единице, ox, oy: где лёд под Мелли, dpr}
  const TILT = 0.2, DIST = 9;
  // крупнее — но так, чтобы голова осталась в поле (лёд при этом чуть опускается)
  const zoomOf = (h) => Math.min(P.zoom * camZ, Math.max(1, (h.oy / h.px - 0.9) / 1.0));
  function camera(h) {
    const z = zoomOf(h), c = Math.cos(TILT), s = Math.sin(TILT), k = h.px * z, ax = h.ox / h.W * 2 - 1, ay = 1 - (h.oy + Math.max(0, z - 1) * h.px * 0.9) / h.H * 2, D = DIST;
    // вид: наклон вокруг начала координат; дальше — перспектива с центром в (ox, oy)
    const yv = [0, c, -s], zv = [0, s, c];
    const m = new Float32Array(16);
    for (let j = 0; j < 3; j++) {
      const xj = j === 0 ? 1 : 0, w = -zv[j] / D;
      m[j * 4] = xj * k * 2 / h.W + ax * w; m[j * 4 + 1] = yv[j] * k * 2 / h.H + ay * w; m[j * 4 + 2] = -zv[j] * 0.12; m[j * 4 + 3] = w;
    }
    m[12] = ax; m[13] = ay; m[14] = 0; m[15] = 1;
    return m;
  }
  const ID = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  // ещё не выехала: до первого движения сцены её не видно
  const unseen = () => !!host.o.hide || (!!act && act.k === 'enter' && T <= act.at);
  // предмет в варежках: место, поворот вместе с фигурой, наклон pa — верхом к лицу; гантелек две
  function propAt(k) {
    if (k === 'pen') { // в правой варежке, грифелем к странице; верхушка ходит вслед за строчкой
      const s = Math.max(0.001, P.ps * 1.1), Y = norm([0.42 + 1.6 * (P.ru - 0.07), 0.86, 0.30]), X = norm(cross3(Y, [0, 0, 1])), Z = cross3(X, Y), h = hands[1], o = turnV([Y[0] * 0.045 * s, Y[1] * 0.045 * s, 0.07]), by = (v) => turnV(v.map((x) => x * s));
      return [basis(by(X), by(Y), by(Z), [h[0] + o[0], h[1] + o[1], h[2] + o[2]])];
    }
    const s = Math.max(0.001, P.ps), ca = Math.cos(P.pa), sa = Math.sin(P.pa);
    const X = turnV([s, 0, 0]), Y = turnV([0, ca * s, -sa * s]), Z = turnV([0, sa * s, ca * s]);
    if (k === 'bell') return hands.map((h) => basis(X, Y, Z, h));
    const L = hands[0], R = hands[1], up = turnV([0, k === 'cake' ? 0.03 : 0.015, k === 'book' ? 0.05 : 0.02]);
    const c = act && act.k === 'jot' ? [L[0] + turnV([0.2, 0, 0])[0], L[1] + turnV([0.2, 0, 0])[1], L[2] + turnV([0.2, 0, 0])[2]] : [(L[0] + R[0]) / 2, (L[1] + R[1]) / 2, (L[2] + R[2]) / 2];
    return [basis(X, Y, Z, [c[0] + up[0], c[1] + up[1], c[2] + up[2]])];
  }
  function draw(full) {
    if (!host || lost || dead || !uniforms()) return false;
    if (hot && !full && unseen()) { gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); return true; }
    const u = G.u, cam = camera(host);
    gl.viewport(0, 0, cv.width, cv.height);
    gl.clearColor(0, 0, 0, 0); gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(G.main);
    gl.uniformMatrix4fv(u.uP, false, cam);
    gl.uniform3f(u.uEye, 0, 1 + Math.sin(TILT) * DIST, Math.cos(TILT) * DIST);
    gl.uniform4f(u.uB, 1 + sq.x, bX.x, bZ.x, tW.x);
    gl.uniform4f(u.uMf, mB.x, mA.x, mO.x, mT.x);
    gl.uniform4f(u.uPk, dent.p[0], dent.p[1], dent.p[2], dent.x); gl.uniform3f(u.uPn, dent.n[0], dent.n[1], dent.n[2]);
    // веки: 0 — распахнуты, 1 — закрыты; подмигивание — отдельно каждому глазу
    const eo = clamp(P.eo, 0, 1.25), lid = eo <= 1 ? 1 - 0.80 * eo : 0.20 - 0.80 * (eo - 1), ej = clamp(P.ej, 0, 1);
    const lids = [P.wl, P.wr].map((w) => { // подмигивание — отдельно каждому глазу; лёгкий прищур при закрытии уходит, сильный («^») остаётся
      const k = clamp(w, 0, 1), up = lid + (1 - lid) * k, big = S(ej, 0.5, 0.95) * (1 - k), c = clamp((up - 0.2) / 0.8, 0, 1);
      return [up * (1 - 0.9 * big), mix(ej * (1 - c) * (1 - k), ej, big)];
    });
    gl.uniform4f(u.uF1, lids[0][0], lids[1][0], lids[0][1], lids[1][1]);
    gl.uniform4f(u.uF2, P.mc, clamp(P.mo, 0, 1), clamp(P.oo, 0, 1.6), clamp(P.mw, 0, 1));
    gl.uniform4f(u.uF3, clamp(P.lx, -0.03, 0.03), clamp(P.ly, -0.026, 0.026), clamp(P.ck, 0, 1), P.cx);
    gl.uniform4f(u.uF4, P.bl + 0.012 * ej, P.br + 0.012 * ej, clamp(P.bt, -1.1, 1.1), P.mr);
    gl.uniform1f(u.uAlpha, clamp(P.al, 0, 1)); gl.uniform1f(u.uRd, clamp((host.H - host.oy) / host.px, 0.2, 0.95));
    tailMesh();
    gl.bindBuffer(gl.ARRAY_BUFFER, G.tail.vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, G.tailV);
    const bodyM = new Float32Array(RM), hp = mul(RM, [0, hipY(), 0]);
    bodyM[12] = hp[0]; bodyM[13] = hp[1]; bodyM[14] = hp[2];
    // отражение во льду, потом сама Мелли; у отражения сначала только глубина — чтобы прозрачность не складывалась
    for (const pass of [0, 1, 2]) {
      gl.uniform1f(u.uRefl, pass < 2 ? 1 : 0);
      if (pass === 2) { gl.clear(gl.DEPTH_BUFFER_BIT); shadow(u); }
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
      gl.colorMask(pass > 0, pass > 0, pass > 0, pass > 0);
      gl.uniformMatrix4fv(u.uM, false, bodyM); gl.uniform1i(u.uMode, 1); geo(G.body, pass < 2 && G.body.low);
      gl.uniform1i(u.uMode, 2); gl.uniformMatrix4fv(u.uM, false, ID);
      const near = (y) => pass === 2 || y < 0.8; // высоко поднятые руки в отражении уже не видны
      LM.tubes.forEach((l, i) => { if (i % 2 || near(l.e[1])) { gl.uniform3fv(u.uA, l.a); gl.uniform3fv(u.uC, l.c); gl.uniform3fv(u.uE, l.e); gl.uniform2f(u.uR, l.r0, l.r1); geo(G.tube); } });
      gl.uniform1i(u.uMode, 0);
      for (const b of LM.boots) { gl.uniformMatrix4fv(u.uM, false, b); geo(G.boot); }
      LM.mitts.forEach((m, i) => { if (near(hands[i][1])) { gl.uniformMatrix4fv(u.uM, false, m); geo(G.mitt); } });
      if (pass === 2) {
        if (prop) for (const k of pen ? [prop, 'pen'] : [prop]) for (const m of propAt(k)) { gl.uniformMatrix4fv(u.uM, false, m); geo(G.props[k]); }
        if (!hot) { gl.uniform1f(u.uAlpha, 0); for (const k in G.props) { gl.uniformMatrix4fv(u.uM, false, ID); geo(G.props[k]); } gl.uniform1f(u.uAlpha, clamp(P.al, 0, 1)); } // предметы — в первый рисунок, невидимыми: потом не соберутся посреди движения
      }
      gl.uniform1i(u.uMode, 4); gl.uniformMatrix4fv(u.uM, false, ID); geo(G.tail);
    }
    const snow = host.o.snow || 0;
    if (parts.length || snow || flame || !hot) {
      const V = G.pv; let n = 0;
      if (!hot) { V.set([0, 1, 0, 0.1, 0, 0, 0, 0], 0); n = 1; } // невидимая снежинка: чтобы и эта программа собралась заранее
      for (let i = 0; i < snow; i++) { // редкий снег: положение — от времени, поэтому ничего не копится
        const a = i * 0.618 % 1, b = i * 0.381 % 1, v = 0.07 + 0.05 * b, f = (T * v + b * 7) % 1, wd = host.W / host.px, ht = host.oy / host.px;
        V.set([-host.ox / host.px + (a * wd + 0.12 * Math.sin(T * 0.6 + i * 2.1) + wd) % wd, ht * (1 - f), 0.25, 0.022 + 0.024 * b, 0, 0.55 * S(T, 0, 1.6) * Math.min(1, f * 8, (1 - f) * 8), 0, 0], n * 8); n++;
      }
      if (flame && prop === 'cake') { const m = propAt('cake')[0], q = mul(m, [0, 0.262, 0]); V.set([q[0] + 0.006 * Math.sin(T * 17), q[1], q[2] + 0.02, 0.14 * flame * (1 + 0.08 * Math.sin(T * 23)), 8, flame, 0, 0.08 * Math.sin(T * 13)], n * 8); n++; }
      for (const p of parts) {
        if (p.t < 0 || n >= PMAX + SNOW) continue;
        const k = p.t / p.d, ice = p.k === 0, a = (ice ? 1 - k * k : Math.min(1, k * (p.pop ? 40 : p.soft ? 9 : 5)) * (1 - S(k, p.soft ? 0.25 : p.pop ? 0.74 : 0.6, p.pop ? 0.95 : 1))) * (p.soft || 1), s = (ice ? 1 : p.pop ? outB(k * 7) * (1 + 0.05 * Math.sin(p.t * 9)) * (1 + 0.9 * S(p.t, 1.5, 2.3)) : 0.55 + 0.45 * outB(k * 4)) * (1 + (p.grow || 0) * k);
        V.set([p.x, p.y, p.z, p.s * s, p.k, a, p.c || 0, p.r], n * 8); n++;
      }
      if (n) {
        gl.useProgram(G.part); gl.disable(gl.DEPTH_TEST);
        gl.uniformMatrix4fv(G.pu.uP, false, cam); gl.uniform1f(G.pu.uS, host.px * host.dpr * zoomOf(host));
        gl.bindBuffer(gl.ARRAY_BUFFER, G.pb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, V, 0, n * 8);
        gl.bindVertexArray(G.pvao); gl.drawArrays(gl.POINTS, 0, n);
      }
    }
    gl.bindVertexArray(null);
    if (!hot) { // самый первый рисунок телефон собирает дольше всего: дожидаемся его здесь, пока ничего не движется
      const px = new Uint8Array(4), done = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      done(); hot = true;
      if (!window.__noFit) fit(done);
      if (unseen()) gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    }
    return true;
  }
  // успевает ли телефон: кадр должен рисоваться не дольше FIT_MS, иначе рисуем меньше точек — заметна не мягкость, а рывки
  const FIT_MS = 9;
  function fit(done) {
    let t = 1e9;
    for (let i = 0; i < 3 && t > FIT_MS; i++) { const a = performance.now(); draw(true); done(); t = Math.min(t, performance.now() - a); }
    if (t <= FIT_MS) return;
    maxPx = clamp(cv.width * cv.height * FIT_MS / t, 450000, maxPx);
    if (size(host)) draw(true);
  }
  const geo = (m, parts) => { gl.bindVertexArray(m.vao); for (const [at, n] of parts || [[0, m.n]]) gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_SHORT, at * 2); };
  function shadow(u) {
    gl.disable(gl.DEPTH_TEST); gl.uniform1i(u.uMode, 3);
    const k = 1 / (1 + Math.max(0, P.y) * 1.6), W = 0.70 * (0.72 + 0.28 * k), c = mul(RM, [0, 0, 0]);
    gl.uniformMatrix4fv(u.uM, false, new Float32Array([W, 0, 0, 0, 0, 1, 0, 0, 0, 0, W * 0.72, 0, c[0] + P.roll * 0.4, 0, c[2], 1]));
    gl.uniform4f(u.uTint, 0.03, 0.015, 0.1, 0.62 * k); geo(G.flat);
  }

  // ---------- часы ----------
  let raf = 0, last = 0, asleep = false, idleOn = true, half = false, seen = 0, calmAt = 0, shown = true, io = null, ro = null, held = null, settle = null; // settle — первые кадры на новом месте: рисуем, но время стоит, пока кадры не пойдут ровно
  const SEEN_MS = 25000; // столько после касания — полная частота: смена 30 и 60 на глазах видна
  const sim = (dt) => { let n = Math.max(1, Math.ceil(dt / 0.009)); const h = dt / n; while (n--) advance(h); };
  function frame(now) {
    raf = 0;
    if (!host) return;
    if (!host.frame.isConnected) { drop(host.frame); return; }
    if (!compiled()) { kick(); return; }
    const zz = !!(host.live && api.hold && api.hold(host.frame));
    if (zz !== asleep) { asleep = zz; host.box.classList.toggle('zz', zz); }
    if (zz) { last = 0; return; } // её не видно (окно поверх) или экран давно не трогали
    if (settle) {
      const d = last ? now - last : 99;
      last = now;
      if (draw() && !host.live) golive(host);
      settle.n = evenFrame(d, settle.d) ? settle.n + 1 : 0;
      settle.d = d;
      if (!settle.t) settle.t = now;
      if (settle.n >= 3 || now - settle.t > 400) settle = null;
      kick(); return;
    }
    if (host.o.wait) { last = 0; return; } // сцена заставки ещё не началась — разбудит begin()
    // на неё давно не смотрят и она спокойно стоит — хватает 30 кадров в секунду: глазу всё равно, батарее — нет
    const calm = !act && !parts.length && Math.abs(camV) < 0.01 && !dent.on && Math.abs(dent.v) < 0.05 && Math.abs(bX.v) + Math.abs(sq.v) + Math.abs(tW.v) < 0.25;
    if (!calm || (idleOn && next - T < 0.3)) calmAt = now; // вот-вот чем-нибудь займётся — полная частота заранее
    half = now - calmAt > 1200 && now - seen > (window.__seen || SEEN_MS) && !!last && now - last < 25; // по времени, а не через кадр: в энергосбережении кадров и так 30
    if (half) { kick(); return; }
    const real = last ? (now - last) / 1000 : 1 / 60;
    let dt = Math.min(0.05, real);
    last = now;
    if (host.o.t0) { // заставка: время сцены общее; отстала — догоняет плавно, а не скачком
      const s = (now - host.o.t0) / 1000;
      if (host.live) dt = s - T > 1.5 ? 0.25 : clamp(s - T, 0.001, real * 1.6);
      else late(s);
    }
    if (!held) sim(dt);
    if (draw() && !host.live) golive(host);
    kick();
  }
  function kick() { if (!raf && host && shown && !held && !lost && !dead && document.visibilityState === 'visible') raf = requestAnimationFrame(frame); }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; last = 0; }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') kick(); else stop(); });

  // ---------- куда поставить ----------
  const stack = []; // {frame, box, o}: последний живой — главный, под ним ждут прежние (окно серии поверх «Сегодня»)
  function size(h) {
    const b = h.box.getBoundingClientRect(), f = h.frame.getBoundingClientRect();
    if (!b.width || !f.height) return false;
    h.W = h.box.clientWidth || b.width; h.H = h.box.clientHeight || b.height;
    const k = h.W / b.width; // поле может быть в чужом масштабе (окно выезжает)
    h.px = f.height * k / FRAME.h; h.ox = (f.left - b.left + f.width / 2) * k; h.oy = (f.bottom - b.top) * k - FRAME.g * h.px;
    h.dpr = Math.min(window.devicePixelRatio || 1, 3, Math.sqrt(maxPx / (h.W * h.H)));
    const w = Math.round(h.W * h.dpr), t = Math.round(h.H * h.dpr);
    if (cv.width !== w || cv.height !== t) { cv.width = w; cv.height = t; h.fresh = true; }
    return true;
  }
  const golive = (h) => { h.live = true; h.box.classList.add('live'); if (h.o.onlive) h.o.onlive(); };
  function late(s) { // начали не с нуля: первое движение сцены — сейчас, остальные — в свою секунду
    if (T > 0 || held || !(s > 0)) return;
    T = s; blink.at = s + 1.4;
    if (scripted && scripted.length) scripted[0].at = Math.max(scripted[0].at, s + 0.02);
  }
  function attach(h) {
    if (host && host !== h) { host.live = false; host.box.classList.remove('live', 'zz'); }
    asleep = h.box.classList.contains('zz'); seen = performance.now();
    stop();
    host = h; h.live = false;
    h.box.insertBefore(cv, h.box.firstChild);
    if (!size(h)) { host = null; return false; }
    if (io) io.disconnect();
    shown = true;
    if (ro) ro.disconnect();
    if ('ResizeObserver' in window) { ro = new ResizeObserver(() => { if (host === h && size(h) && h.live) draw(); }); ro.observe(h.box); ro.observe(h.frame); }
    if ('IntersectionObserver' in window) { io = new IntersectionObserver((l) => { shown = l[l.length - 1].isIntersecting; if (shown) kick(); else stop(); }); io.observe(h.frame); }
    // шейдеры готовы — первый кадр сразу, в этом же проходе: подмены картинки не видно
    settle = h.o.t0 || (h.o.keep && !h.fresh) ? null : { n: 0, t: 0, d: 0 };
    if (compiled()) { if (h.o.t0) late((performance.now() - h.o.t0) / 1000); if (draw()) golive(h); }
    kick();
    return true;
  }
  // оживить: el — разметка html(); o: mood, act, keep — не сбрасывать движение, idle — развлекает себя сама
  function mount(el, o) {
    o = o || {};
    if (!el || !init()) return false;
    const i = stack.findIndex((h) => h.frame === el);
    if (i >= 0) stack.splice(i, 1);
    const h = { frame: el, box: el.closest('[data-zefbox]') || el, o };
    stack.push(h);
    if (!o.keep || !prev || (o.mood && o.mood !== mood)) { reset(); mood = o.mood || 'idle'; snap(); }
    idleOn = o.idle !== false;
    if (!attach(h)) { stack.pop(); return false; }
    if (o.act) play(o.act, o.opt);
    return true;
  }
  function drop(el) { // убрали рамку: вернуться туда, где стояла раньше
    const i = stack.findIndex((h) => h.frame === el);
    if (i < 0) return;
    stack.splice(i, 1);
    if (host && host.frame === el) {
      stop(); host.box.classList.remove('live'); host = null;
      if (cv) cv.remove();
      while (stack.length && !stack[stack.length - 1].frame.isConnected) stack.pop();
      const h = stack[stack.length - 1];
      if (h) { reset(); mood = h.o.mood || 'idle'; idleOn = h.o.idle !== false; snap(); attach(h); }
    }
  }
  function snap() { // сразу в позе настроения, шарф висит спокойно
    const m = MOODS[mood] || MOODS.idle;
    for (const k of KEYS) { M0[k] = m[k] === undefined ? REST_POSE[k] : m[k]; P[k] = M0[k]; }
    MV.fill(0); still0 = '';
    sq.x = P.sq; bX.x = P.bx; bZ.x = P.bz; RM = rootMatrix(P);
    const i = idleOn; idleOn = false;
    for (let j = 0; j < 90; j++) advance(1 / 90);
    parts = []; T = 0; blink = { at: 1.6, t: -1 }; glance = { x: 0, y: 0, tx: 0, ty: 0, at: 2.4 }; next = 4.5; breath.p = 0.21; breath.dep = 1; live = 0.3; sway = 0; did = {}; idleOn = i;
  }
  function unwind(n) { // полные обороты — долой: лицо смотрит туда же, а раскручиваться назад не надо
    if (!n) return;
    P.ry -= n * TAU; if (prev) prev.ry -= n * TAU;
    for (const q of [raw, raw0, fade && fade.from]) if (q) q[IRY] -= n * TAU;
  }
  const COAST = 0.11, GRAV = 11; // сколько ещё катится прерванное движение; как быстро падает, если прервали в прыжке
  const HANDY = { lu: 'lk', lv: 'lk', lw: 'lk', ru: 'rk', rv: 'rk', rw: 'rk' }; // место варежки у тела: пока она туда не дошла, скорость этих чисел ничего не значит
  function cross() { // уходим из движения посреди хода: запомнить позу и скорость
    if ((!act && !fade) || !prev || !rawDt) return;
    const v = new Float64Array(NK), from = {}, sp = {};
    for (let i = 0; i < NK; i++) { const h = HANDY[KEYS[i]]; v[i] = h && raw0[KEYS.indexOf(h)] < 0.2 ? 0 : clamp((raw[i] - raw0[i]) / rawDt, -30, 30); }
    unwind(Math.round((raw[IRY] + v[IRY] * 0.22) / TAU)); // крутилась — докрутится вперёд, до лица
    for (let i = 0; i < NK; i++) { from[KEYS[i]] = raw[i]; sp[KEYS[i]] = v[i]; }
    // большой размах — переход дольше: от 0,25 до 0,45 с
    const far = Math.max(Math.abs(from.ry + sp.ry * COAST) / 2.6, Math.abs(from.x) / 0.35, Math.abs(from.lr - M0.lr) / 2.2, Math.abs(from.rr - M0.rr) / 2.2, Math.abs(from.lk - M0.lk) * 0.6, Math.abs(from.rk - M0.rk) * 0.6, Math.abs(from.roll) / 0.35, Math.abs(sp.lr) / 12, Math.abs(sp.rr) / 12);
    const up = from.y > 0.012; if (up) air = { y: from.y, v: sp.y };
    fade = { from: raw.slice(), v, t: T, d: 0.25 + 0.2 * clamp(far, 0, 1), air: up };
  }
  function play(k, o) {
    if (!ACTS[k] || !host) return; // нет 3D — на экране картинка, двигать нечего
    queue = []; cross();
    const a = { k, at: T, o: o || {}, late: k === 'five' && o && o.s < 0 ? 'r' : k === 'five' ? 'l' : 'r' };
    if (did[k]) { const v = () => { const x = rand() * 2 - 1; return Math.abs(x) < 0.35 ? x + (x < 0 ? -0.35 : 0.35) : x; }; a.pace = 1 + 0.06 * v(); a.amp = 1 + 0.08 * v(); if (k !== 'five') a.late = rand() < 0.5 ? 'l' : 'r'; } // то же ещё раз — чуть иначе: темп, размах, какая рука первая
    did[k] = 1;
    start(a);
    kick();
  }
  // следующее движение — когда закончится нынешнее; любое новое его отменяет
  function then(k, gap) { if (ACTS[k] && host) { queue.push({ k, at: (act ? act.at + ACTS[act.k].d / (act.pace || 1) : T) + (gap === undefined ? 0.3 : gap), o: {} }); kick(); } }
  // чем занята сегодня: {idle: [ещё мелочи], calm: трюки не показывать}
  function setTemper(t) { const s = JSON.stringify(t || null); if (s === JSON.stringify(temper)) return; temper = t || null; if (bags) bags.idle = null; }
  function toLocal(cx, cy) { // точка экрана → единицы рисунка: x от середины льда, y от льда
    const b = host.box.getBoundingClientRect(), k = host.W / b.width, z = host.px * zoomOf(host);
    return [((cx - b.left) * k - host.ox) / z, (host.oy - (cy - b.top) * k) / z];
  }
  function look(cx, cy) { // глаза — туда, где палец
    if (!host || !host.live || !glance) return;
    const [x, y] = toLocal(cx, cy);
    glance.tx = clamp((x - P.x) * 0.02, -0.024, 0.024); glance.ty = clamp((y - HIP - FACE) * 0.014, -0.02, 0.014); glance.at = T + 1.1;
    kick();
  }
  // что под пальцем: {k: hand, scarf, top, muff, face, belly, legs, s: сторона}
  function zone(cx, cy) {
    if (!host || !host.live || !prev || !host.W) return null;
    const [x, y] = toLocal(cx, cy), u = x - P.x, v = y - HIP - P.y, s = u < 0 ? -1 : 1;
    for (const i of [0, 1]) if (Math.hypot(x - hands[i][0], y - hands[i][1]) < 0.15) return { k: 'hand', s: i ? 1 : -1 };
    if (v < -0.03) return { k: 'legs', s };
    if (Math.abs(u) > BR - 0.06 && Math.abs(v - FACE) < 0.26) return { k: 'muff', s };
    if (v > BH - 0.2) return { k: 'top', s };
    if (Math.abs(v - SCARF) < 0.10 || (v < SCARF && v > -0.03 && u > 0.10 && u < 0.32)) return { k: 'scarf', s };
    return { k: v > SCARF ? 'face' : 'belly', s };
  }
  function setMood(m) { mood = MOODS[m] ? m : 'idle'; const h = stack[stack.length - 1]; if (h) h.o.mood = mood; kick(); }
  // палец на Мелли: вмятина под ним, пока держат; отпустили — пружинит
  function press(cx, cy) {
    if (!host || !host.live) return;
    const q = toLocal(cx, cy), x = q[0] - P.x, y = q[1] - HIP;
    const a = Math.asin(clamp(x / BR, -0.95, 0.95));
    dent.p = [Math.sin(a) * BR, clamp(y, 0.12, BH - 0.1), Math.cos(a) * BR]; dent.n = [-Math.sin(a), y > BH - 0.15 ? -0.6 : 0, -Math.cos(a)];
    dent.on = 1; bX.v -= Math.sin(a) * 1.6;
    kick();
  }
  function release() { if (dent && dent.on) { dent.on = 0; relax = 1.2; kick(); } }
  function nudge(v) { if (bX && prev) { bX.v += v; kick(); } } // толчок вбок: день перелистнули
  // сценарий заставки: [[секунда, движение или 'mood:имя', параметры], …]; положение по времени одно и то же
  function script(list, idle) { queue = []; idleOn = !!idle; scripted = list.map(([t, k, o]) => ({ k, at: t, o: o || {} })); }
  const baseAdvance = advance;
  advance = function (dt) {
    if (scripted) while (scripted.length && T + dt >= scripted[0].at) { const s = scripted.shift(); if (host) host.o.hide = false; if (s.k.slice(0, 5) === 'mood:') mood = s.k.slice(5); else { cross(); start({ k: s.k, at: s.at, o: s.o }); } }
    baseAdvance(dt);
  };
  function begin(t0) { // сцена заставки началась: её часы — от t0 (performance.now)
    if (!host || !host.o.wait) return;
    host.o.wait = false; host.o.t0 = t0; settle = null; last = 0;
    kick();
  }
  function seek(sec) { // для проверок и картинок: остановиться ровно на этой секунде от начала
    held = true; stop();
    if (!host) return false;
    while (T < sec - 1e-6) advance(Math.min(1 / 120, sec - T));
    return draw();
  }
  // картинки — один раз на всё приложение: короткие адреса и уже раскодированы, соседний день появляется сразу с Мелли
  const URLS = {}, keep = [];
  function still(m) {
    if (!ZEF_STILL[m]) m = m === 'calm' ? 'love' : 'idle';
    if (URLS[m]) return URLS[m];
    const d = ZEF_STILL[m] || '';
    try {
      const bin = atob(d.slice(d.indexOf(',') + 1)), a = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
      URLS[m] = URL.createObjectURL(new Blob([a], { type: 'image/webp' }));
      const im = new Image(); im.src = URLS[m]; keep.push(im);
      if (im.decode) im.decode().catch(() => {});
    } catch (e) { URLS[m] = d; }
    return URLS[m];
  }
  const html = (m) => '<span class="zef" data-m="' + m + '"><img class="zef-i" alt="" draggable="false" decoding="sync" src="' + still(m) + '"></span>';
  const setStill = (el, m) => { const im = el && el.querySelector('.zef-i'), u = still(m); if (!im) return; im.parentNode.dataset.m = m; if (im.getAttribute('src') !== u) im.setAttribute('src', u); };

  const api = {
    hold: null, wake: () => { seen = performance.now(); kick(); },
    init, mount, drop, play, still, setStill, mood: setMood, press, release, nudge, script, begin, seek, html, then, look, zone, temper: setTemper, acts: Object.keys(ACTS),
    get live() { return !!(host && host.live); },
    get at() { return host ? host.frame : null; },
    get act() { return act ? act.k : ''; },
    get moodName() { return mood; },
    get err() { return G && G.err; },
    get dead() { return dead; },
    get hot() { return hot; },
    get steady() { return hot && !settle; }, // разогрелась: можно начинать движение
    get held() { return !!held; },
    run() { held = null; last = 0; kick(); },
    stats: () => (!sq ? { T: 0, raf: !!raf } : { T, x: P.x, y: P.y, ry: P.ry, sq: sq.x, bx: bX.x, dent: dent.x, pad, zoom: camZ, ice: gauge.ice, deep: gauge.deep, left: Math.min(hands[0][0], hands[1][0]), room: room().l, parts: parts.length, raf: !!raf, calm: performance.now() - calmAt > 1200 && performance.now() - seen > (window.__seen || SEEN_MS), w: cv ? cv.width : 0, h: cv ? cv.height : 0 }),
  };
  return api;
})();
