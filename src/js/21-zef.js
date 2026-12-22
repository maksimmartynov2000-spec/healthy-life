// Мелли — маршмеллоу-фигуристка: шарфик, бант, юбочка и коньки. Настоящая 3D-модель, рисуется вживую на видеочипе (WebGL 2), без библиотек.
// Тело мягкое: пружинит, гнётся от движения и сминается под пальцем; шарф — цепочка звеньев с весом и инерцией.
// На странице один холст: Zef.mount(рамка, поле) переносит его туда, где Мелли сейчас нужна живой. Во всех остальных
// местах, до запуска видеочипа, без WebGL 2 и при «уменьшении движения» — готовая картинка (19-stills.js),
// снятая с этой же модели (tools/zef.js), поэтому замена картинки на живую Мелли не видна.
//
// Мир: x — вправо, y — вверх, z — к зрителю; лёд — y = 0, рост вместе с коньками около 1,95.
// Рамка (.zef) — FRAME.w × FRAME.h единиц, Мелли стоит в ней по центру, лёд — на FRAME.g от низа.
const FRAME = { w: 1.5, h: 2.3, g: 0.29 };

const Zef = (() => {
  const TAU = Math.PI * 2, BH = 1.46, BR = 0.312, HIP = 0.44; // высота и радиус тела, высота низа тела надо льдом
  const FACE = 1.03, SCARF = 0.7, SHOULDER = 0.52;
  const WAIST = 0.41, HEM = 0.115, SKIRT = 0.175; // юбочка: пояс, край (высота по телу) и насколько край шире тела
  const BOW = [0.15, 1.37, 0.222]; // узел банта на голове
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const mix = (a, b, k) => a + (b - a) * k;
  const S = (t, a, b) => { const k = clamp((t - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); }; // плавно 0 → 1 с a по b
  const bump = (t, a, b, c, d) => S(t, a, b) * (1 - S(t, c, d)); // 0 → 1 → 0
  const outB = (k) => { k = clamp(k, 0, 1) - 1; return 1 + 2.7 * k * k * k + 1.7 * k * k; }; // с небольшим перелётом

  // ---------- сетки: x y z, нормаль, u v, материал ----------
  // материалы: 0 — тело, 1 — вязка, 2 — ботинок, 3 — мех, 4 — сталь, 5 — подошва, 6 — юбка, 7 — атлас: бант и пояс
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
  function bodyMesh() {
    const m = { v: [], i: [] };
    grid(56, 44, (u, v) => { // мягкий столбик: сверхэллипс с лёгкими неровностями
      const th = u * TAU, a = (v - 0.5) * Math.PI, c = Math.pow(Math.cos(a), 0.34), y = BH / 2 * (1 + sgp(Math.sin(a), 0.5));
      const t = y / BH, r = BR * c * (1 - 0.075 * Math.exp(-Math.pow((y - WAIST) / 0.13, 2)) + 0.045 * Math.sin(t * 2.6 + 0.3) - 0.03 * t + 0.008 * Math.sin(th * 3 + t * 5) + 0.006 * Math.sin(th * 2 - t * 9));
      return [Math.sin(th) * r, y, Math.cos(th) * r];
    }, 0, m);
    // шарф: два витка с разным наклоном
    const ring = (y0, tx, tz, a, b, r) => grid(64, 14, (u, v) => {
      const th = u * TAU, ph = v * TAU, f = 1 + 0.05 * Math.sin(th * 5 + y0 * 40);
      const rr = r + Math.cos(ph) * a * f;
      return [Math.sin(th) * rr, y0 + Math.sin(ph) * b * f + Math.sin(th) * tx + Math.cos(th) * tz, Math.cos(th) * rr];
    }, 1, m);
    ring(SCARF - 0.04, 0.026, -0.03, 0.074, 0.086, BR + 0.008);
    ring(SCARF + 0.06, -0.024, 0.0, 0.058, 0.07, BR + 0.002);
    // узел спереди сбоку
    const kx = 0.155, ky = SCARF - 0.045, kz = Math.sqrt(BR * BR - kx * kx) + 0.066;
    grid(18, 12, (u, v) => {
      const th = u * TAU, a = (v - 0.5) * Math.PI;
      return [kx + Math.cos(a) * Math.sin(th) * 0.076, ky + Math.sin(a) * 0.092, kz + Math.cos(a) * Math.cos(th) * 0.064];
    }, 1, m);
    for (let k = m.v.length - 19 * 13 * 9; k < m.v.length; k += 9) m.v[k + 6] += 2;
    const i0 = m.i.length;
    // юбочка: пышный верх с опушкой и светлая оборка под ним; складки глубже к краю
    const skirt = (y0, y1, r0, w, n, amp, sh, layer) => grid(n * 6, 5, (u, v) => {
      const th = u * TAU, k = Math.pow(v, 0.8), f = amp * v * Math.cos(th * n + sh), rr = r0 + w * k + f;
      return [Math.sin(-th) * rr, y0 + (y1 - y0) * v + f * 0.35, Math.cos(-th) * rr];
    }, 6 + layer, m);
    skirt(WAIST - 0.02, HEM - 0.052, BR - 0.02, SKIRT - 0.018, 15, 0.016, 1.6, 0.25);
    skirt(WAIST, HEM, BR - 0.012, SKIRT, 12, 0.017, 0, 0);
    grid(96, 6, (u, v) => { // опушка по краю
      const th = u * TAU, ph = v * TAU, k = 1 + 0.16 * Math.sin(th * 32) , f = 0.017 * Math.cos(th * 12), rr = BR - 0.012 + SKIRT + f + Math.cos(ph) * 0.021 * k;
      return [Math.sin(th) * rr, HEM + f * 0.35 + Math.sin(ph) * 0.021 * k, Math.cos(th) * rr];
    }, 6.4, m);
    grid(40, 6, (u, v) => { // пояс
      const th = u * TAU, ph = v * TAU, rr = BR - 0.012 + Math.cos(ph) * 0.017;
      return [Math.sin(th) * rr, WAIST + Math.sin(ph) * 0.024, Math.cos(th) * rr];
    }, 7, m);
    m.low = [[0, 24 * 56 * 6], [i0, m.i.length - i0]]; // что видно в отражении: низ тела и юбка; выше оно уже погасло
    // бант: две петли, узел и два хвостика; сидит на макушке сбоку, чуть набок
    const cr = Math.cos(-0.36), sr = Math.sin(-0.36), cy = Math.cos(0.42), sy = Math.sin(0.42), put = (x, y, z) => { const a = cr * x - sr * y, b = sr * x + cr * y; return [BOW[0] + cy * a + sy * z, BOW[1] + b, BOW[2] - sy * a + cy * z]; };
    for (const q of [-1, 1]) {
      grid(16, 11, (u, v) => {
        const th = -q * u * TAU, a = (v - 0.5) * Math.PI, c = Math.pow(Math.max(0, Math.cos(a)), 0.8), k = 0.3 + 0.7 * S(Math.sin(a), -1, 0.7);
        return put(q * (0.098 + 0.092 * Math.sin(a)), c * Math.sin(th) * 0.098 * k + 0.02 * S(Math.sin(a), -1, 1), c * Math.cos(th) * 0.05 * k + 0.012);
      }, 7, m);
      grid(8, 6, (u, v) => { // хвостик
        const th = q * u * TAU * -1, a = (v - 0.5) * Math.PI, c = Math.pow(Math.max(0, Math.cos(a)), 0.45), l = (Math.sin(a) + 1) / 2, w = 0.02 + 0.026 * l;
        return put(q * (0.012 + 0.075 * l) + c * Math.cos(th) * w * -q, -0.02 - 0.15 * l, c * Math.sin(th) * 0.012 + 0.012 + 0.012 * l);
      }, 7, m);
    }
    grid(12, 8, (u, v) => { const th = u * TAU, a = (v - 0.5) * Math.PI; return put(Math.cos(a) * Math.sin(th) * 0.036, Math.sin(a) * 0.042, Math.cos(a) * Math.cos(th) * 0.038 + 0.032); }, 7.25, m);
    return m;
  }
  function bootMesh() {
    const m = { v: [], i: [] };
    const ell = (x, y, z, rx, ry, rz, mat, nu, nv, k) => grid(nu || 20, nv || 12, (u, v) => {
      const th = u * TAU, a = (v - 0.5) * Math.PI, c = Math.pow(Math.max(0, Math.cos(a)), k || 1);
      return [x + c * Math.sin(th) * rx, y + sgp(Math.sin(a), k || 1) * ry, z + c * Math.cos(th) * rz];
    }, mat, m);
    ell(0, 0.215, -0.035, 0.088, 0.115, 0.092, 2, 20, 12, 0.6); // голенище
    ell(0, 0.155, 0.045, 0.09, 0.075, 0.155, 2, 22, 12, 0.8); // стопа
    ell(0, 0.092, 0.035, 0.088, 0.02, 0.165, 5, 22, 8, 0.6); // подошва
    grid(26, 10, (u, v) => { // меховая опушка
      const th = u * TAU, ph = v * TAU, k = 1 + 0.1 * Math.sin(th * 9);
      const r = 0.079 + Math.cos(ph) * 0.036 * k;
      return [Math.sin(th) * r, 0.318 + Math.sin(ph) * 0.036 * k, -0.035 + Math.cos(th) * r * 1.04];
    }, 3, m);
    ell(0, 0.062, -0.075, 0.014, 0.034, 0.026, 4, 10, 8, 0.7);
    ell(0, 0.062, 0.105, 0.014, 0.034, 0.026, 4, 10, 8, 0.7);
    grid(28, 8, (u, v) => { // лезвие: спереди загнуто вверх
      const z = -0.165 + u * 0.4, up = Math.pow(clamp((z - 0.13) / 0.105, 0, 1), 2) * 0.05 + Math.pow(clamp((-0.13 - z) / 0.035, 0, 1), 2) * 0.012;
      const ph = v * TAU, w = Math.sqrt(clamp(Math.min(u, 1 - u) * 14, 0.02, 1));
      return [Math.sin(ph) * 0.011 * w, 0.018 + up + Math.cos(ph) * 0.0175 * w, z];
    }, 4, m);
    return m;
  }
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
  const VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec2 uv; layout(location=3) in float mat;
uniform mat4 uP, uM; uniform highp int uMode; uniform vec4 uB; uniform vec4 uPk; uniform vec3 uPn;
uniform vec3 uA, uC, uE; uniform vec2 uR; uniform float uRefl; uniform vec4 uSk; uniform vec2 uBw;
out vec3 vW, vN, vO; out vec2 vUv; flat out float vM;
const float H=${BH.toFixed(3)};
vec3 D(vec3 q){
  if(mat>5.9&&mat<6.9){ // юбка: взлетает от вращения и в прыжке, отстаёт в повороте, край качается
    float v=clamp((${WAIST.toFixed(3)}-q.y)/${(WAIST - HEM).toFixed(3)},0.,1.15), a=uSk.y*v, c=cos(a), z=sin(a);
    q.xz=vec2(c*q.x+z*q.z,-z*q.x+c*q.z); float th=atan(q.x,q.z);
    q.xz*=1.+uSk.x*v*(.62+.05*sin(th*4.+uBw.y)); q.y+=uSk.x*v*(.12+.12*v)+.016*v*uSk.x*sin(th*6.-uBw.y); q.xz+=uSk.zw*v;
  } else if(mat>6.9){ vec3 k=vec3(${BOW.map((x) => x.toFixed(3)).join(',')}); if(q.y>1.) q.y+=uBw.x*distance(q.xz,k.xz); }
  float t=clamp(q.y/H,0.,1.1);
  vec3 dd=q-uPk.xyz; q+=uPn*uPk.w*exp(-dot(dd,dd)/.05);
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
uniform highp int uMode; uniform vec3 uEye; uniform vec4 uF1, uF2, uF3; uniform float uRefl, uAlpha, uRd; uniform vec4 uTint;
const float H=${BH.toFixed(3)}, R=${BR.toFixed(3)}, YF=${FACE.toFixed(3)}, YS=${SCARF.toFixed(3)};
float h21(vec2 q){ q=fract(q*vec2(123.34,456.21)); q+=dot(q,q+45.32); return fract(q.x*q.y); }
float ns(vec2 q){ vec2 i=floor(q), f=fract(q); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float sg(vec2 p, vec2 a, vec2 b){ vec2 q=p-a, c=b-a; return length(q-c*clamp(dot(q,c)/dot(c,c),0.,1.)); }
float cov(float d){ float w=max(fwidth(d),1e-4); return 1.-smoothstep(-w*.75,w*.75,d); }
float ell(vec2 q, vec2 r){ float k=length(q/r); return (k-1.)*min(r.x,r.y); }
// дужка: k > 0 — концами вверх (улыбка), k < 0 — домиком
float arc(vec2 q, float w, float k, float th){
  k=abs(k)<.02?.02:k; float r=(w*w+k*k)/(2.*abs(k)), s=sign(k); q.y*=s; q.y+=s*k*.5;
  vec2 c=vec2(0.,r); float an=asin(clamp(w/r,-1.,1.)); vec2 v=q-c; float a=atan(v.x,-v.y);
  vec2 e=c+r*vec2(sin(an),-cos(an)); e.x*=sign(q.x);
  return (abs(a)<an?abs(length(v)-r):length(q-e))-th;
}
vec3 lit(vec3 base, vec3 sh, vec3 N, vec3 V, float gl, float sp){
  const vec3 L1=vec3(-.46,.72,.52), L2=vec3(.8,-.12,.35);
  float d=dot(N,L1), k=smoothstep(-.6,.98,d);
  vec3 c=base*mix(sh,vec3(1.,.985,.97),k);
  c+=base*vec3(.10,.06,.20)*max(dot(N,L2),0.);
  float f=pow(1.-clamp(dot(N,V),0.,1.),2.6);
  c+=vec3(.60,.50,.95)*f*(.14+.34*smoothstep(-.2,.9,N.y+.45*N.x));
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
  vec3 N=normalize(vN), V=normalize(uEye-vW);
  vec3 c; float y=vO.y;
  if(vM<.5){
    vec3 base=vec3(1.03,.985,.98), sh=vec3(.76,.54,.71);
    float tst=0., ao=1.;
    if(uMode==1){
      float th=atan(vO.x,vO.z), rr=length(vO.xz)/R;
      float n1=ns(vec2(th*2.2+4.,y*7.)), n2=ns(vO.xz*9.+3.);
      tst=smoothstep(H*.86+.06*(n1-.5),H*.985,y);                       // подрумяненный край
      float cap=smoothstep(.9,.99,y/H)*(1.-smoothstep(.55,1.05,rr+.12*(n2-.5)));
      base=mix(base,vec3(.99,.80,.56),tst*.95); base=mix(base,vec3(.87,.58,.32),cap*.85);
      sh=mix(sh,vec3(.86,.62,.56),tst);
      ao*=1.-.42*exp(-pow((y-YS+.02)/.17,2.));
      ao*=.80+.20*smoothstep(-.02,.22,y); ao*=1.-.45*exp(-pow((y-.27)/.13,2.));
      base*=1.+.022*(ns(vec2(th*26.,y*60.))-.5);
      float dr=cov(y-.60);                                              // платье фигуристки: до самого низа, с блёстками
      if(dr>0.){ base=mix(base,vec3(.70,.56,1.),dr); sh=mix(sh,vec3(.50,.38,.74),dr); ao=mix(ao,min(1.,ao+.12),dr);
        vec2 g=vec2(th*11.,y*36.); vec2 gi=floor(g); float gh=h21(gi+7.); vec2 gf=fract(g)-.5-(vec2(h21(gi+1.3),h21(gi+9.1))-.5)*.5;
        base=mix(base,vec3(1.25,1.15,1.35),dr*step(.62,gh)*step(.42,y)*smoothstep(.17,.06,length(gf))); }
    }
    c=lit(base,sh,N,V,22.,.16)*mix(vec3(.86,.58,.70),vec3(1.),ao);
    if(uMode==1){ // лицо: нарисовано прямо на теле и гнётся вместе с ним
      vec2 q=vec2(atan(vO.x,vO.z)*R,y-YF);
      if(abs(q.x)<.5&&abs(q.y)<.4){
        vec3 ink=vec3(.165,.09,.25);
        vec2 l=uF3.xy; float sx=sign(q.x);
        vec2 ck=(vec2(abs(q.x-l.x*.5),q.y-l.y*.5)-vec2(.218,-.09))/vec2(.066,.046);
        c=mix(c,vec3(1.,.50,.64),smoothstep(1.,.35,length(ck))*uF3.z*.92);
        vec2 e=vec2(abs(q.x-l.x)-.127,q.y-l.y);
        float op=uF1.x>1.?uF1.x:smoothstep(.12,1.,uF1.x)*.93+.07*step(.3,uF1.x);
        if(op>.03){
          float d=ell(e,vec2(.0525+.004*(1.-op),.0715*op)), a=cov(d)*smoothstep(.03,.12,op);
          vec3 ec=mix(ink,vec3(.40,.22,.52),smoothstep(-.005,-.065,e.y)*.75);
          vec2 e1=vec2(q.x-l.x-sx*.127,q.y-l.y);
          ec=mix(ec,vec3(1.),cov(ell(e1-vec2(-.0155,.0255*op),vec2(.019,.0205*op))));
          ec=mix(ec,vec3(.95,.88,1.),.8*cov(length(e1-vec2(.018,-.027*op))-.0085));
          c=mix(c,ec,a);
        }
        float lh=min(sg(e,vec2(.040,.047),vec2(.074,.078)),sg(e,vec2(.050,.026),vec2(.090,.046)))-.0068; // реснички
        c=mix(c,ink,cov(lh)*smoothstep(.45,.8,op));
        lh=min(sg(e,vec2(.050,-.022),vec2(.086,-.012)),sg(e,vec2(.044,-.004),vec2(.078,.016)))-.0062; c=mix(c,ink,cov(lh)*smoothstep(.5,.9,uF1.y));
        lh=min(sg(e,vec2(.050,.016),vec2(.082,.002)),sg(e,vec2(.036,-.006),vec2(.058,-.030)))-.0062; c=mix(c,ink,cov(lh)*smoothstep(.5,.9,uF1.z));
        if(uF1.y>.01) c=mix(c,ink,cov(arc(e-vec2(0.,.004),.052,-.05*uF1.y-.004,.0125))*smoothstep(.4,.85,uF1.y));
        if(uF1.z>.01) c=mix(c,ink,cov(arc(e+vec2(0.,.004),.05,.034*uF1.z+.003,.0115))*smoothstep(.4,.85,uF1.z));
        vec2 m=vec2(q.x-l.x*.8,q.y-l.y*.8+.083);
        float mo=uF2.y, oo=uF2.z;
        if(mo<.99&&oo<.99) c=mix(c,ink,cov(arc(m,.043+.008*uF2.x,.034*uF2.x,.0088))*(1.-smoothstep(.0,.5,mo))*(1.-smoothstep(.0,.35,oo)));
        if(mo>.01){
          float w=.056, hh=.078*mo; vec2 z=m-vec2(0.,.018);
          float d=max(ell(z,vec2(w,hh)),z.y-.35*z.x*z.x/w)-.004;
          vec3 mc=mix(vec3(.46,.13,.29),vec3(1.,.50,.62),cov(ell(z-vec2(0.,-hh*1.02),vec2(.040,hh*.5))));
          c=mix(c,mc,cov(d)*smoothstep(.0,.3,mo));
        }
        if(oo>.01) c=mix(c,vec3(.46,.13,.29),cov(ell(m,vec2(.019+.012*oo,.024*oo+.003)))*smoothstep(.0,.3,oo));
      }
    }
  } else if(vM<1.5){
    vec3 A=vec3(.985,.345,.47), B=vec3(1.,.93,.87);
    vec2 q; float st, fr=0.;
    if(uMode==4){ q=vec2(vUv.x*7.,vUv.y*15.); st=step(.5,fract(vUv.y*3.2+.12)); fr=smoothstep(.86,.87,vUv.y);
      if(fr>.5&&abs(fract(vUv.x*8.)-.5)>.33+.0*vUv.y) discard; }
    else if(vUv.x>1.5){ q=vec2(vUv.x*16.,vUv.y*7.); st=0.; }
    else { q=vec2(vUv.x*34.,vUv.y*7.); st=step(.62,fract(vUv.x*5.+.2)); }
    vec3 b=mix(A,B,mix(st,1.,fr)); float k=fr>.5?.9:knit(q.yx);
    c=lit(b,mix(vec3(.60,.34,.58),vec3(.78,.60,.76),st),N,V,14.,.05)*(.70+.38*k);
  } else if(vM<2.5){
    c=lit(vec3(.655,.53,1.),vec3(.50,.40,.72),N,V,46.,.55);
    float lace=smoothstep(.030,.024,abs(vO.x))*smoothstep(.06,.09,vO.z)*step(vO.z,.17)*step(.16,vO.y);
    c=mix(c,vec3(1.,.95,.98),lace*step(.45,fract(vO.z*34.)));
  } else if(vM<3.5){
    c=lit(vec3(1.,.97,.98)*(.90+.16*ns(vUv*vec2(60.,16.))),vec3(.74,.60,.80),N,V,8.,.04);
  } else if(vM<4.5){
    float e=.5+.5*N.y; vec3 s=mix(vec3(.34,.34,.52),vec3(.93,.95,1.),smoothstep(.25,.95,e));
    c=s+vec3(1.)*pow(max(dot(N,normalize(vec3(-.46,.72,.52)+V)),0.),30.)*.9+.18*pow(1.-abs(dot(N,V)),2.);
  } else if(vM<5.5) c=lit(vec3(.97,.90,.95),vec3(.6,.5,.7),N,V,10.,.05);
  else {
    if(dot(N,V)<0.) N=-N;
    if(vM<6.1){ c=lit(mix(vec3(.80,.66,1.),vec3(.66,.52,1.),vUv.y),vec3(.52,.40,.76),N,V,30.,.22)*(.88+.12*cos(vUv.x*75.4)); }
    else if(vM<6.3) c=lit(vec3(1.,.90,.97),vec3(.74,.55,.80),N,V,20.,.08);
    else if(vM<6.6) c=lit(vec3(1.,.97,.98)*(.90+.16*ns(vUv*vec2(170.,12.))),vec3(.74,.60,.80),N,V,8.,.04);
    else if(vO.y>1.) c=lit(vec3(1.,.38,.53)*(vM>7.1?.92:1.),vec3(.66,.34,.58),N,V,36.,.45);
    else c=lit(vec3(.70,.54,1.),vec3(.48,.36,.72),N,V,40.,.5);
  }
  float a=uAlpha;
  if(uRefl>.5){ a*=.27*smoothstep(-uRd,-.0,vW.y); c=mix(c,vec3(.42,.34,.78),.35); }
  vec3 hi=max(c-.86,0.); c=min(c,.86)+.14*(1.-exp(-hi*8.)); o=vec4(clamp(c,0.,1.)*a,a);
}`;
  // частицы: 0 — снежок и ледяная крошка, 1 — звёздочка, 2 — сердечко, 3 — «z»
  const PVS = `#version 300 es
precision highp float; layout(location=0) in vec4 a; layout(location=1) in vec4 b; uniform mat4 uP; uniform float uS; out vec4 vB;
void main(){ gl_Position=uP*vec4(a.xyz,1.); gl_PointSize=max(1.,a.w*uS/gl_Position.w); vB=b; }`;
  const PFS = `#version 300 es
precision highp float; in vec4 vB; out vec4 o;
float seg(vec2 p, vec2 a, vec2 b){ vec2 q=p-a, c=b-a; return length(q-c*clamp(dot(q,c)/dot(c,c),0.,1.)); }
void main(){
  vec2 q=(gl_PointCoord-.5)*2.; q.y=-q.y; float t=vB.x, d; vec3 c;
  float r=vB.w, cs=cos(r), sn=sin(r); q=mat2(cs,-sn,sn,cs)*q;
  if(t<.5){ d=length(q)-.55; c=vec3(.93,.95,1.); }
  else if(t<1.5){ vec2 a=abs(q); d=pow(a.x+.001,.55)+pow(a.y+.001,.55)-.98; d*=.6; c=vec3(1.,.88,.54); }
  else if(t<2.5){ q=q*1.25+vec2(0.,.12); q.x=abs(q.x); d=q.y+q.x>1.?length(q-vec2(.25,.75))-.3536:min(length(q-vec2(0.,1.)),length(q-.5*max(q.x+q.y,0.)))*sign(q.x-q.y);
    q=(gl_PointCoord-.5)*2.; q.y=-q.y; q=mat2(cs,-sn,sn,cs)*q; q=q*.72+vec2(0.,.5); q.x=abs(q.x);
    d=q.y+q.x>1.?length(q-vec2(.25,.75))-.3536:min(length(q-vec2(0.,1.)),length(q-.5*max(q.x+q.y,0.)))*sign(q.x-q.y); c=vec3(1.,.60,.77); }
  else { d=min(min(seg(q,vec2(-.42,.5),vec2(.42,.5)),seg(q,vec2(.42,.5),vec2(-.42,-.5))),seg(q,vec2(-.42,-.5),vec2(.42,-.5)))-.13; c=vec3(.80,.74,.99); }
  float w=fwidth(d)+1e-3, a=(1.-smoothstep(-w,w,d))*vB.y; if(a<.004) discard; o=vec4(c*a,a);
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
    G.u = loc(G.main, ['uP', 'uM', 'uMode', 'uB', 'uPk', 'uPn', 'uA', 'uC', 'uE', 'uR', 'uRefl', 'uEye', 'uF1', 'uF2', 'uF3', 'uAlpha', 'uTint', 'uRd', 'uSk', 'uBw']);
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

  // ---------- поза ----------
  // x, y, z — где стоит; ry — поворот; roll, pitch — наклон на ребре; sq — сжатие; bx, bz — изгиб; tw — скрутка;
  // l*, r* — левая и правая (для зрителя) рука: r — подъём (0 — вниз, 3,1 — вверх), f — вперёд; hug — обнимает себя;
  // f1*, f2* — левая и правая ножка: x, y, z — сдвиг, a — разворот носка, p — носок вверх;
  // eo, ej, es — глаза открыты / радостные / закрыты; mc, mo, oo — улыбка, рот открыт, «о»; ck — румянец; lx, ly — взгляд; zoom — ближе
  const REST_POSE = { x: 0, y: 0, z: 0, ry: 0, roll: 0, pitch: 0, sq: 0, bx: 0, bz: 0, tw: 0, lr: 0.8, lf: 0.06, rr: 0.8, rf: 0.06, hug: 0,
    f1x: 0, f1y: 0, f1z: 0, f1a: -0.62, f1p: 0, f2x: 0, f2y: 0, f2z: 0, f2a: 0.62, f2p: 0,
    eo: 1, ej: 0, es: 0, mc: 0.8, mo: 0, oo: 0, ck: 0.62, lx: 0, ly: 0, zoom: 1, al: 1 }; // al — видна ли (проявляется)
  const MOODS = {
    idle: {},
    joy: { eo: 0, ej: 1, mc: 1.15, ck: 0.95, lr: 1.0, rr: 1.0 },
    cheer: { eo: 0, ej: 1, mo: 1, ck: 1, lr: 2.35, rr: 2.35 },
    love: { eo: 0, ej: 1, mc: 1.1, ck: 1, hug: 1 },
    calm: { eo: 0.82, mc: 0.62, ck: 0.7, hug: 0.35 },
    sleep: { eo: 0, es: 1, mc: 0, oo: 0.42, ck: 0.7, lr: 0.62, rr: 0.62, bz: 0.13, bx: 0.07, roll: 0.02, ly: -0.012 },
  };
  const KEYS = Object.keys(REST_POSE);
  let mood = 'idle', M0 = Object.assign({}, REST_POSE); // настроение плавно переходит
  let P = Object.assign({}, REST_POSE);

  // ---------- движения: за t секунд поправляют позу P ----------
  const arms = (P, k, r, f) => { P.lr = mix(P.lr, r, k); P.rr = mix(P.rr, r, k); P.lf = mix(P.lf, f || 0, k); P.rf = mix(P.rf, f || 0, k); };
  const happy = (P, k, open) => { P.eo *= 1 - k; P.es *= 1 - k; P.ej = mix(P.ej, 1, k); P.ck = mix(P.ck, 1, k); P.mo = mix(P.mo, open == null ? 1 : open, k); P.oo *= 1 - k; };
  // шаг на коньках: ph — фаза толчков, k — сила, dir — куда едем (1 — вправо)
  const stroke = (P, ph, k, dir) => {
    const a = Math.sin(ph), l = Math.max(0, a), r = Math.max(0, -a);
    P.f1x -= l * 0.16 * k; P.f1z -= l * 0.2 * k; P.f1y += l * 0.05 * k; P.f1a -= l * 0.4 * k; P.f1p -= l * 0.35 * k;
    P.f2x += r * 0.16 * k; P.f2z -= r * 0.2 * k; P.f2y += r * 0.05 * k; P.f2a += r * 0.4 * k; P.f2p -= r * 0.35 * k;
    P.roll += a * 0.1 * k * -1; P.lr += (0.35 + 0.35 * a) * k; P.rr += (0.35 - 0.35 * a) * k; P.lf -= a * 0.5 * k; P.rf += a * 0.5 * k;
    P.pitch += 0.07 * k; P.sq -= 0.02 * k * Math.abs(Math.cos(ph));
    void dir;
  };
  // прыжок: с t0, высота h, время полёта T; возвращает долю полёта (0…1)
  const jump = (P, t, t0, T, h) => {
    const a = bump(t, t0 - 0.26, t0 - 0.06, t0 - 0.02, t0 + 0.08); // присед
    P.sq -= 0.17 * a; P.pitch += 0.05 * a;
    const k = clamp((t - t0) / T, 0, 1);
    P.y += h * 4 * k * (1 - k);
    const fl = bump(t, t0, t0 + 0.1, t0 + T - 0.12, t0 + T);
    P.sq += 0.06 * bump(t, t0, t0 + 0.08, t0 + 0.12, t0 + T * 0.6);
    P.f1p -= 0.45 * fl; P.f2p -= 0.45 * fl;
    return k;
  };
  const ACTS = {
    // 10: разбег, прыжок с двумя оборотами, ласточка, руки вверх
    axel: { d: 3.6, h: 0.54, f(t, P) {
      const run = bump(t, 0, 0.2, 0.85, 1.05);
      stroke(P, t * 9, run, -1);
      P.x += -0.34 * S(t, 0, 0.7) + 0.5 * S(t, 0.75, 1.75) - 0.16 * S(t, 2.3, 3.2);
      P.ry += -0.5 * bump(t, 0.05, 0.35, 0.8, 1.0);
      const k = jump(P, t, 1.05, 0.74, 0.54);
      P.ry += TAU * 2 * S(k, 0.02, 0.98);
      const tight = bump(t, 1.08, 1.2, 1.58, 1.76);
      P.hug = mix(P.hug, 1, tight);
      const land = bump(t, 1.76, 1.95, 2.35, 2.7);
      P.f2z -= 0.3 * land; P.f2y += 0.17 * land; P.f2x += 0.05 * land; P.f2p -= 0.7 * land; P.pitch += 0.1 * land;
      arms(P, land, 1.65, 0);
      arms(P, bump(t, 2.5, 2.75, 3.2, 3.6), 2.75, 0.1);
      happy(P, bump(t, 1.4, 1.6, 3.2, 3.6));
      }, ev: [[1.05, 'ice', 8], [1.79, 'ice', 14], [1.85, 'star', 6], [2.6, 'star', 5]] },
    // 9: прыжок с полным оборотом
    turn: { d: 2.4, h: 0.44, f(t, P) {
      const w = bump(t, 0.05, 0.35, 0.45, 0.6);
      P.tw += 0.35 * w; P.ry += 0.4 * w; P.lf -= 0.4 * w; P.rf += 0.8 * w;
      const k = jump(P, t, 0.55, 0.62, 0.44);
      P.ry -= TAU * S(k, 0.02, 0.98);
      arms(P, bump(t, 0.6, 0.72, 0.95, 1.12), 0.9, 0.5);
      arms(P, bump(t, 1.12, 1.35, 1.85, 2.3), 2.6, 0.1);
      happy(P, bump(t, 0.6, 0.8, 1.9, 2.4));
      }, ev: [[0.55, 'ice', 6], [1.17, 'ice', 12], [1.25, 'star', 7]] },
    // 8: пируэт, шарф разлетается
    spin: { d: 3.0, f(t, P) {
      const w = bump(t, 0, 0.35, 0.4, 0.6);
      P.tw -= 0.5 * w; P.ry -= 0.35 * w; P.lf += 0.8 * w; P.rf -= 0.4 * w;
      P.ry += TAU * 4 * (S(t, 0.35, 2.35) * 0.55 + S(t, 0.6, 2.0) * 0.45);
      const up = bump(t, 0.5, 0.9, 1.7, 2.3);
      arms(P, up, 1.5 + 1.45 * S(t, 0.95, 1.35), 0);
      P.sq += 0.05 * up; P.f2x -= 0.1 * up; P.f2y += 0.14 * up; P.f2z -= 0.06 * up;
      arms(P, bump(t, 2.25, 2.45, 2.6, 3.0), 1.5, 0.2);
      happy(P, bump(t, 0.6, 0.9, 2.6, 3.0), 0.8);
      }, ev: [[0.9, 'ice', 6], [1.2, 'star', 4], [2.2, 'ice', 8], [2.3, 'star', 5]] },
    // 7: подскок с поднятыми руками
    hop: { d: 1.7, h: 0.3, f(t, P) {
      jump(P, t, 0.34, 0.5, 0.3); jump(P, t, 1.0, 0.36, 0.16);
      arms(P, bump(t, 0.15, 0.4, 1.2, 1.6), 2.6, 0.1);
      happy(P, bump(t, 0.1, 0.3, 1.3, 1.7));
      }, ev: [[0.8, 'ice', 7], [0.85, 'star', 4], [1.36, 'ice', 4]] },
    // 6: проехалась туда и обратно
    glide: { d: 2.8, f(t, P) {
      const k = bump(t, 0, 0.3, 2.3, 2.7);
      P.x += 0.3 * Math.sin(t / 2.8 * TAU) * S(t, 0, 0.3);
      P.ry += 0.75 * Math.cos(t / 2.8 * TAU) * bump(t, 0, 0.35, 2.3, 2.8);
      stroke(P, t * 5.6, 0.85 * k, 1);
      happy(P, bump(t, 0.3, 0.6, 2.2, 2.7), 0);
      }, ev: [[1.0, 'ice', 4], [2.4, 'ice', 5]] },
    // 5: два кивка
    nod: { d: 1.7, f(t, P) {
      const k = bump(t, 0.05, 0.25, 0.3, 0.5) + bump(t, 0.55, 0.75, 0.8, 1.05);
      P.bz += 0.2 * k; P.ly -= 0.02 * k; P.sq -= 0.03 * k;
      happy(P, bump(t, 0.1, 0.3, 1.3, 1.7), 0); P.rr += 0.9 * bump(t, 0.1, 0.35, 1.2, 1.6); P.rf += 0.8 * bump(t, 0.1, 0.35, 1.2, 1.6);
      } },
    // 4: поскользнулась, замахала руками, удержалась
    slip: { d: 2.6, f(t, P) {
      const k = bump(t, 0.1, 0.25, 1.1, 1.6);
      P.roll += 0.2 * Math.sin(t * 9.5) * k; P.x += 0.06 * Math.sin(t * 9.5 + 0.6) * k; P.pitch -= 0.12 * k;
      P.lr = mix(P.lr, 1.7 + 0.9 * Math.sin(t * 17), k); P.rr = mix(P.rr, 1.7 + 0.9 * Math.sin(t * 17 + 2.2), k);
      P.f1z += 0.13 * Math.sin(t * 9.5) * k; P.f2z -= 0.13 * Math.sin(t * 9.5) * k;
      P.oo = mix(P.oo, 1, bump(t, 0.1, 0.2, 1.0, 1.25)); P.eo = mix(P.eo, 1.12, k); P.ej *= 1 - k;
      const e = bump(t, 1.5, 1.8, 2.2, 2.6); happy(P, e, 0.7); P.sq -= 0.06 * bump(t, 1.35, 1.5, 1.6, 1.85);
      }, ev: [[0.3, 'ice', 5], [0.8, 'ice', 5], [1.7, 'heart', 2]] },
    // 3: вздохнула и улыбнулась
    sigh: { d: 2.8, f(t, P) {
      P.sq += 0.05 * bump(t, 0.05, 0.6, 0.65, 0.95) - 0.09 * bump(t, 0.8, 1.2, 1.5, 2.1);
      P.bz += 0.12 * bump(t, 0.8, 1.2, 1.5, 2.0); P.ly -= 0.02 * bump(t, 0.8, 1.1, 1.5, 1.9);
      P.oo = mix(P.oo, 0.55, bump(t, 0.8, 1.0, 1.25, 1.5));
      const e = bump(t, 1.8, 2.1, 2.4, 2.8); happy(P, e, 0); P.hug = mix(P.hug, 1, bump(t, 1.6, 2.0, 2.3, 2.8));
      }, ev: [[1.9, 'heart', 3]] },
    // 2: подъехала ближе, погладила воздух — «всё хорошо»
    comfort: { d: 3.4, f(t, P) {
      const k = bump(t, 0, 0.6, 2.7, 3.4);
      P.zoom += 0.13 * k; P.bz += 0.1 * k; P.bx += 0.07 * Math.sin(t * 2.6) * k;
      P.rr = mix(P.rr, 1.5 + 0.28 * Math.sin(t * 6), bump(t, 0.3, 0.6, 2.4, 2.8)); P.rf = mix(P.rf, 0.7, k);
      happy(P, bump(t, 0.3, 0.6, 2.8, 3.3), 0);
      }, ev: [[0.7, 'heart', 2], [1.6, 'heart', 2]] },
    // 1: крепко обняла
    hug: { d: 3.8, f(t, P) {
      const k = bump(t, 0, 0.6, 3.1, 3.8);
      P.zoom += 0.22 * k; P.hug = mix(P.hug, 1, k); P.roll += 0.055 * Math.sin(t * 2.4) * k; P.sq -= 0.05 * k * (0.6 + 0.4 * Math.sin(t * 4.8));
      happy(P, k, 0);
      }, ev: [[0.7, 'heart', 3], [1.6, 'heart', 3], [2.5, 'heart', 2]] },
    // день отдыха: потянулась и зевнула
    yawn: { d: 3.0, f(t, P) {
      const k = bump(t, 0.1, 0.7, 1.4, 1.9);
      P.sq += 0.07 * k; arms(P, k, 2.7, -0.2); P.bz -= 0.1 * k;
      P.eo *= 1 - bump(t, 0.2, 0.5, 2.4, 2.9); P.es = mix(P.es, 1, bump(t, 0.2, 0.5, 2.4, 2.9)); P.ej *= 1 - bump(t, 0.2, 0.5, 2.4, 2.9);
      P.oo = mix(P.oo, 1.5, bump(t, 0.3, 0.7, 1.3, 1.7)); P.mo *= 1 - bump(t, 0.2, 0.5, 1.5, 1.8);
      P.bx += 0.1 * bump(t, 1.8, 2.2, 2.4, 2.9);
      }, ev: [[2.0, 'z', 2]] },
    wave: { d: 2.4, f(t, P) {
      const k = bump(t, 0.05, 0.4, 1.9, 2.4);
      P.rr = mix(P.rr, 2.45 + 0.42 * Math.sin(t * 11), k); P.rf = mix(P.rf, 0.12, k); P.bx -= 0.06 * k; P.roll += 0.03 * k;
      happy(P, bump(t, 0.1, 0.35, 1.9, 2.4), 0.85);
      } },
    // прикатилась издалека и затормозила
    enter: { d: 2.0, f(t, P, o) {
      const s = o.from || -1, D = o.dist || (host ? (s < 0 ? host.ox : host.W - host.ox) / host.px + 0.6 : 1.6), k = 1 - S(t, 0, 1.25) * 0.85 - S(t, 0.7, 1.5) * 0.15;
      P.x += s * D * k; P.ry += -s * 0.95 * (1 - S(t, 0.95, 1.4));
      stroke(P, t * 8, 1 - S(t, 0.7, 1.05), -s);
      const br = bump(t, 0.95, 1.15, 1.3, 1.65);
      P.roll += -s * 0.17 * br; P.f1a += 0.6 * br * -s; P.f2a += 0.6 * br * -s; arms(P, br, 1.25, 0);
      happy(P, bump(t, 1.1, 1.35, 1.6, 2.0));
      }, ev: [[1.08, 'ice', 12], [1.2, 'ice', 8]] },
    // круг по катку: уехала вправо, развернулась и вернулась
    lap: { d: 4.6, f(t, P, o) {
      const D = o.dist || (host ? clamp((host.W - host.ox) / host.px - 0.5, 0.3, 2.4) : 1.5), a = S(t, 0.1, 4.0) * TAU, k = bump(t, 0, 0.35, 3.5, 4.1);
      P.x += D * 0.5 * (1 - Math.cos(a)); P.z -= 0.9 * Math.sin(a) * 0.55;
      P.ry += k * (Math.atan2(Math.sin(a), -Math.cos(a) * 0.45) + 0) * bump(t, 0.1, 0.5, 3.4, 4.0);
      stroke(P, t * 6.4, k, 1);
      happy(P, bump(t, 0.3, 0.7, 3.8, 4.4), 0.6);
      }, ev: [[1.0, 'ice', 4], [2.1, 'ice', 6], [3.9, 'ice', 9]] },
    // заставка «Шкала»: доехала до начала шкалы, потом вместе с огоньком — до оценки
    ride: { d: 4.6, f(t, P, o) {
      const D = o.dist || 2, g = Math.pow(clamp((t - 2.45) / 1.55, 0, 1), 0.86), b = g * g * (3 - 2 * g);
      P.x += -D + D * b;
      P.y += t < 0.42 ? 1.6 * (1 - (t / 0.42) * (t / 0.42)) : 0; P.al *= S(t, 0, 0.13); // спрыгнула сверху: проявляется в прыжке, поле её не обрезает
      P.ry += 0.95 * bump(t, 2.2, 2.55, 3.7, 4.05);
      arms(P, bump(t, 0, 0.05, 0.4, 0.75), 2.2, 0);
      stroke(P, t * 7.5, bump(t, 2.4, 2.65, 3.5, 3.9), 1);
      P.roll += 0.13 * bump(t, 3.7, 3.95, 4.05, 4.4);
      P.lx += 0.025 * bump(t, 1.4, 1.7, 2.2, 2.5);
      happy(P, bump(t, 2.5, 2.8, 4.1, 4.6), 0.7);
      }, ev: [[0.42, 'ice', 10], [3.95, 'ice', 10]] },
    // мелочи, пока её никто не трогает
    look: { d: 2.6, f(t, P, o) { const s = o.s || 1, k = bump(t, 0, 0.3, 1.7, 2.2); P.lx += 0.03 * s * k; P.ry += 0.3 * s * bump(t, 0.1, 0.5, 1.7, 2.3); P.ly += 0.008 * k; } },
    tilt: { d: 2.4, f(t, P, o) { const k = bump(t, 0, 0.4, 1.6, 2.2); P.bx += 0.13 * (o.s || 1) * k; P.ck = mix(P.ck, 0.95, k); P.mc += 0.35 * k; } },
    scarf: { d: 2.4, f(t, P) { const k = bump(t, 0.05, 0.45, 1.7, 2.2); P.hug = mix(P.hug, 0.95, k); P.sq -= 0.035 * bump(t, 0.6, 0.75, 0.85, 1.05) + 0.035 * bump(t, 1.1, 1.25, 1.35, 1.55); P.ly -= 0.014 * k; P.mc += 0.3 * k; } },
    shuffle: { d: 2.2, f(t, P, o) { const s = o.s || 1, k = bump(t, 0, 0.3, 1.7, 2.1); P.x += 0.1 * s * Math.sin(t / 2.2 * TAU) * k; P.ry += 0.3 * s * Math.cos(t / 2.2 * TAU) * k; stroke(P, t * 6, 0.4 * k, s); } },
    oops: { d: 1.0, f(t, P) { const k = bump(t, 0, 0.08, 0.35, 0.7); P.oo = mix(P.oo, 0.9, k); P.eo = mix(P.eo, 1.1, k * (1 - P.es)); P.ej *= 1 - k; P.mo *= 1 - k; arms(P, k, 1.35, 0); happy(P, bump(t, 0.45, 0.6, 0.75, 1.0), 0.6); } },
  };
  let act = null, queue = [], scripted = null, fade = null, camZ = 1; // camZ — камера отъезжает, если в прыжке голова не поместится в поле

  // ---------- физика ----------
  const spring = (v) => ({ x: v || 0, v: 0 });
  const step = (s, to, k, d, dt) => { s.v += ((to - s.x) * k - s.v * d) * dt; s.x += s.v * dt; };
  let sq, bX, bZ, tW, dent, sF, sT, sX, sZ, bW, T, // s* — юбка: взлёт, скрутка, снос; bW — бант
    prev, tails, parts, clockIdle, blink, seed;
  const PMAX = 90, SNOW = 24;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; // свои случайные: сцена заставки повторяется
  function reset() {
    sq = spring(); bX = spring(); bZ = spring(); tW = spring(); dent = spring(); dent.p = [0, 0, BR]; dent.n = [0, 0, -1]; dent.on = 0;
    sF = spring(); sT = spring(); sX = spring(); sZ = spring(); bW = spring();
    T = 0; prev = null; parts = []; clockIdle = 0; blink = { at: 1.6, t: -1 }; seed = 20261222;
    act = null; queue = []; scripted = null; fade = null; tails = null; camZ = 1;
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
  const inBody = (p) => { const d = deform(p); return mul(RM, [d[0], d[1] + HIP, d[2]]); };

  function emit(type, n) {
    const kind = { ice: 0, star: 1, heart: 2, z: 3 }[type];
    for (let i = 0; i < n && parts.length < PMAX; i++) {
      if (kind === 0) {
        const a = rand() * TAU, v = 0.5 + rand() * 1.1;
        parts.push({ k: 0, x: P.x + Math.cos(a) * 0.16, y: 0.02, z: P.z + Math.sin(a) * 0.12 + 0.05, vx: Math.cos(a) * v, vy: 0.5 + rand() * 1.1, vz: Math.sin(a) * v * 0.5, g: -4.2, s: 0.028 + rand() * 0.034, t: 0, d: 0.45 + rand() * 0.3, r: 0, w: 0 });
      } else if (kind === 1) {
        const a = -0.35 + rand() * 3.85, R1 = 0.6 + rand() * 0.25;
        parts.push({ k: 1, x: P.x + Math.cos(a) * R1, y: 1.15 + Math.sin(a) * 0.72, z: 0.1, vx: Math.cos(a) * 0.25, vy: 0.18, vz: 0, g: 0, s: 0.13 + rand() * 0.13, t: -i * 0.09, d: 0.95, r: rand() * 0.5, w: 1.1 });
      } else if (kind === 2) {
        const s = rand() < 0.5 ? -1 : 1;
        parts.push({ k: 2, x: P.x + s * (0.42 + rand() * 0.2), y: 1.05 + rand() * 0.4, z: 0.2, vx: s * 0.06, vy: 0.36, vz: 0, g: 0, s: 0.15 + rand() * 0.1, t: -i * 0.25, d: 1.5, r: (rand() - 0.5) * 0.5, w: 0, sway: rand() * 6 });
      } else {
        parts.push({ k: 3, x: P.x + 0.4 + i * 0.06, y: 1.62, z: 0.1, vx: 0.16, vy: 0.27, vz: 0, g: 0, s: 0.13 + 0.035 * i, t: -i * 0.75, d: 2.2, r: -0.12, w: 0 });
      }
    }
  }

  function advance(dt) { // один шаг времени
    T += dt;
    // настроение — плавно
    const to = MOODS[mood] || MOODS.idle, km = 1 - Math.exp(-dt * 7);
    for (const k of KEYS) { const v = to[k] === undefined ? REST_POSE[k] : to[k]; M0[k] += (v - M0[k]) * km; P[k] = M0[k]; }
    // дыхание, покачивание, моргание
    const slow = mood === 'sleep' ? 0.55 : 1, br = Math.sin(T * 1.75 * slow);
    P.sq += 0.013 * br; P.bx += 0.014 * Math.sin(T * 0.83); P.roll += 0.008 * Math.sin(T * 0.83 + 0.5);
    P.lr += 0.035 * br; P.rr += 0.035 * br;
    if (T > blink.at) { blink.t = T; blink.at = T + 2.2 + rand() * 3; }
    if (blink.t >= 0) { const b = (T - blink.t) / 0.19; if (b < 1) P.eo *= 1 - 0.96 * Math.sin(Math.PI * b); }
    if (mood === 'sleep' && Math.floor(T / 3.2) !== Math.floor((T - dt) / 3.2)) emit('z', 3);
    if (mood === 'love' && Math.floor(T / 1.9) !== Math.floor((T - dt) / 1.9)) emit('heart', 1);
    // движение
    if (!act && queue.length && T >= queue[0].at) act = queue.shift();
    if (act) {
      const t = T - act.at, A = ACTS[act.k];
      if (A.ev) for (const e of A.ev) if (t >= e[0] && t - dt < e[0]) emit(e[1], e[2]);
      A.f(Math.min(t, A.d), P, act.o);
      if (t >= A.d) { act = null; clockIdle = 0; }
    } else if (idleOn) {
      clockIdle += dt;
      if (clockIdle > 6.5 && mood !== 'sleep') { // сама себя развлекает
        const L = mood === 'love' ? ['tilt'] : host && host.o.lap ? ['look', 'tilt', 'scarf', 'shuffle', 'look', 'lap'] : ['look', 'tilt', 'scarf', 'shuffle'];
        play(L[Math.floor(rand() * L.length)], { s: rand() < 0.5 ? -1 : 1 });
        clockIdle = rand() * 2;
      }
    }
    if (fade) { // движение прервали новым — из прежней позы переходим плавно
      const k = 1 - S(T, fade.t, fade.t + 0.26);
      if (k <= 0) fade = null; else for (const q of KEYS) P[q] += (fade.from[q] - P[q]) * k;
    }
    const room = host ? Math.min(host.oy / host.px, host.o.roof || 9) : 9, h = act && ACTS[act.k].h || 0;
    camZ += ((h ? Math.min(1, room / (2.42 + h)) : 1) - camZ) * (1 - Math.exp(-dt * 9));
    // инерция: ускорение фигуры гнёт и сжимает мягкое тело
    let lift = 0;
    if (prev && (Math.abs(P.x - prev.x) > 0.35 || Math.abs(P.y - prev.y) > 0.6)) { // появилась в другом месте (выезд из-за края): переносим и шарф, без рывка
      const dx = P.x - prev.x, dy = P.y - prev.y, dz = P.z - prev.z;
      if (tails) for (const t of tails) for (const n of t.q) for (const v of [n.p, n.o]) { v[0] += dx; v[1] += dy; v[2] += dz; }
      prev = { vx: 0, vy: 0, vz: 0, w: 0, x: P.x, y: P.y, z: P.z, ry: P.ry };
    }
    if (prev) {
      const vx = (P.x - prev.x) / dt, vy = (P.y - prev.y) / dt, vz = (P.z - prev.z) / dt, w = (P.ry - prev.ry) / dt;
      const ax = clamp((vx - prev.vx) / dt, -40, 40), ay = clamp((vy - prev.vy) / dt, -60, 90), az = clamp((vz - prev.vz) / dt, -40, 40), aw = clamp((w - prev.w) / dt, -160, 160);
      const c = Math.cos(P.ry), s = Math.sin(P.ry);
      bX.v -= (ax * c - az * s) * 1.5 * dt; bZ.v -= (ax * s + az * c) * 1.5 * dt; sq.v -= ay * 0.55 * dt; tW.v -= aw * 0.12 * dt;
      sX.v -= (ax * c - az * s) * 0.9 * dt; sZ.v -= (ax * s + az * c) * 0.9 * dt; sT.v -= aw * 0.16 * dt; bW.v -= ay * 0.5 * dt;
      lift = Math.min(0.5, clamp(w * w * 0.0022, 0, 0.42) + clamp(-vy * 0.12, -0.12, 0.3));
      prev.vx = vx; prev.vy = vy; prev.vz = vz; prev.w = w;
    } else prev = { vx: 0, vy: 0, vz: 0, w: 0 };
    prev.x = P.x; prev.y = P.y; prev.z = P.z; prev.ry = P.ry;
    step(sq, P.sq - 0.09 * dent.on, 210, 10.5, dt); step(bX, P.bx, 120, 8.5, dt); step(bZ, P.bz, 120, 8.5, dt); step(tW, P.tw, 150, 9, dt);
    step(dent, dent.on ? 0.17 : 0, dent.on ? 260 : 190, dent.on ? 22 : 7.5, dt);
    step(sF, lift, 130, 9.5, dt); step(sT, 0, 70, 6.5, dt); step(sX, bX.x * 0.12, 95, 6.5, dt); step(sZ, bZ.x * 0.12, 95, 6.5, dt); step(bW, 0, 230, 9, dt);
    sF.x = clamp(sF.x, -0.18, 0.62); sT.x = clamp(sT.x, -0.5, 0.5); sX.x = clamp(sX.x, -0.075, 0.075); sZ.x = clamp(sZ.x, -0.075, 0.075); bW.x = clamp(bW.x, -0.5, 0.5);
    sq.x = clamp(sq.x, -0.34, 0.26); bX.x = clamp(bX.x, -0.55, 0.55); bZ.x = clamp(bZ.x, -0.5, 0.5); tW.x = clamp(tW.x, -0.8, 0.8);
    RM = rootMatrix(P);
    scarfStep(dt);
    // частицы
    for (const p of parts) { p.t += dt; if (p.t < 0) continue; p.vy += p.g * dt; p.x += (p.vx + (p.sway ? 0.12 * Math.sin(p.t * 3 + p.sway) : 0)) * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.r += p.w * dt; if (p.k === 0 && p.y < 0.01) { p.y = 0.01; p.vy = 0; p.vx *= 0.9; p.vz *= 0.9; } }
    parts = parts.filter((p) => p.t < p.d);
  }

  // концы шарфа: у каждого 6 звеньев, висят из узла
  const LINK = [0.098, 0.082], NL = 7;
  function scarfStep(dt) {
    const kx = 0.155, kz = Math.sqrt(BR * BR - kx * kx) + 0.088;
    const roots = [[kx - 0.025, SCARF - 0.085, kz], [kx + 0.05, SCARF - 0.065, kz - 0.02]];
    const axisA = inBody([0, 0.05, 0]), axisB = inBody([0, SCARF, 0]);
    if (!tails) tails = roots.map((r, k) => { const a = inBody(r); return { L: LINK[k], q: Array.from({ length: NL }, (_, i) => { const p = [a[0] + (k ? 0.02 : -0.012) * i, a[1] - i * LINK[k], a[2] + 0.004 * i]; return { p, o: p.slice() }; }) }; });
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
          const h = clamp(((B[0] - axisA[0]) * ab[0] + (B[1] - axisA[1]) * ab[1] + (B[2] - axisA[2]) * ab[2]) / L2, -0.25, 1);
          const cx = axisA[0] + ab[0] * h, cz = axisA[2] + ab[2] * h, dx = B[0] - cx, dz = B[2] - cz, d = Math.hypot(dx, dz) || 1e-4, yb = 0.05 + (SCARF - 0.05) * h, R1 = BR + 0.05 + k * 0.012 - sq.x * 0.25 + clamp((WAIST - yb) / (WAIST - HEM), 0, 1.1) * (SKIRT + 0.02 + Math.max(0, sF.x) * 0.24); // поверх юбки
          if (d < R1) { const e = R1 / d - 1, O = t.q[i].o; B[0] += dx * e; B[2] += dz * e; O[0] += dx * e * 0.85; O[2] += dz * e * 0.85; } // отодвигаем вместе с прошлым местом: юбка не отшвыривает шарф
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
      const wd = k ? 0.062 : 0.072;
      for (let j = 0; j < TAILN; j++) {
        const s = j / (TAILN - 1), c = at(s), c2 = at(Math.min(1, s + 0.03)), c1 = at(Math.max(0, s - 0.03));
        let tx = c2[0] - c1[0], ty = c2[1] - c1[1], tz = c2[2] - c1[2], l = Math.hypot(tx, ty, tz) || 1;
        tx /= l; ty /= l; tz /= l;
        let nx = F[0] - tx * (F[0] * tx + F[2] * tz), ny = -ty * (F[0] * tx + F[2] * tz), nz = F[2] - tz * (F[0] * tx + F[2] * tz);
        l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
        const bx = ty * nz - tz * ny, by = tz * nx - tx * nz, bz = tx * ny - ty * nx;
        const W = wd * (0.8 + 0.28 * s), H = 0.026 * (s > 0.86 ? 0.6 : 1);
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
  const TILT = 0.25, DIST = 9;
  // крупнее — но так, чтобы голова осталась в поле (лёд при этом чуть опускается)
  const zoomOf = (h) => Math.min(P.zoom * camZ, Math.max(1, (h.oy / h.px - 0.9) / 1.26));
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
    gl.uniform4f(u.uSk, sF.x, sT.x, sX.x, sZ.x); gl.uniform2f(u.uBw, bW.x, T * 5);
    gl.uniform4f(u.uPk, dent.p[0], dent.p[1], dent.p[2], dent.x); gl.uniform3f(u.uPn, dent.n[0], dent.n[1], dent.n[2]);
    gl.uniform4f(u.uF1, clamp(P.eo, 0, 1.2), clamp(P.ej, 0, 1), clamp(P.es, 0, 1), 0);
    gl.uniform4f(u.uF2, P.mc, clamp(P.mo, 0, 1), clamp(P.oo, 0, 1.6), 0);
    gl.uniform4f(u.uF3, P.lx, P.ly, clamp(P.ck, 0, 1), 0);
    gl.uniform1f(u.uAlpha, clamp(P.al, 0, 1)); gl.uniform1f(u.uRd, clamp((host.H - host.oy) / host.px, 0.2, 0.95));
    tailMesh();
    gl.bindBuffer(gl.ARRAY_BUFFER, G.tail.vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, G.tailV);
    const bodyM = new Float32Array(RM), hp = mul(RM, [0, HIP, 0]);
    bodyM[12] = hp[0]; bodyM[13] = hp[1]; bodyM[14] = hp[2];
    const limbs = pose();
    // отражение во льду, потом сама Мелли; у отражения сначала только глубина — чтобы прозрачность не складывалась
    for (const pass of [0, 1, 2]) {
      gl.uniform1f(u.uRefl, pass < 2 ? 1 : 0);
      if (pass === 2) { gl.clear(gl.DEPTH_BUFFER_BIT); shadow(u); }
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
      gl.colorMask(pass > 0, pass > 0, pass > 0, pass > 0);
      gl.uniformMatrix4fv(u.uM, false, bodyM); gl.uniform1i(u.uMode, 1); geo(G.body, pass < 2 && G.body.low);
      gl.uniform1i(u.uMode, 2); gl.uniformMatrix4fv(u.uM, false, ID);
      for (const l of limbs.tubes) { gl.uniform3fv(u.uA, l.a); gl.uniform3fv(u.uC, l.c); gl.uniform3fv(u.uE, l.e); gl.uniform2f(u.uR, l.r0, l.r1); geo(G.tube); }
      gl.uniform1i(u.uMode, 0);
      for (const b of limbs.boots) { gl.uniformMatrix4fv(u.uM, false, b); geo(G.boot); }
      gl.uniform1i(u.uMode, 4); gl.uniformMatrix4fv(u.uM, false, ID); geo(G.tail);
    }
    const snow = host.o.snow || 0;
    if (parts.length || snow || !hot) {
      const V = G.pv; let n = 0;
      if (!hot) { V.set([0, 1, 0, 0.1, 0, 0, 0, 0], 0); n = 1; } // невидимая снежинка: чтобы и эта программа собралась заранее
      for (let i = 0; i < snow; i++) { // редкий снег: положение — от времени, поэтому ничего не копится
        const a = i * 0.618 % 1, b = i * 0.381 % 1, v = 0.07 + 0.05 * b, f = (T * v + b * 7) % 1, wd = host.W / host.px, ht = host.oy / host.px;
        V.set([-host.ox / host.px + (a * wd + 0.12 * Math.sin(T * 0.6 + i * 2.1) + wd) % wd, ht * (1 - f), 0.25, 0.022 + 0.024 * b, 0, 0.55 * S(T, 0, 1.6) * Math.min(1, f * 8, (1 - f) * 8), 0, 0], n * 8); n++;
      }
      for (const p of parts) {
        if (p.t < 0) continue;
        const k = p.t / p.d, a = p.k === 0 ? 1 - k * k : Math.min(1, k * 5) * (1 - S(k, 0.6, 1)), s = p.k === 0 ? 1 : 0.55 + 0.45 * outB(k * 4);
        V.set([p.x, p.y, p.z, p.s * s, p.k, a, 0, p.r], n * 8); n++;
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
    const k = 1 / (1 + P.y * 1.6), W = 0.62 * (0.72 + 0.28 * k);
    gl.uniformMatrix4fv(u.uM, false, new Float32Array([W, 0, 0, 0, 0, 1, 0, 0, 0, 0, W * 0.72, 0, P.x + P.roll * 0.4, 0, P.z, 1]));
    gl.uniform4f(u.uTint, 0.03, 0.015, 0.1, 0.62 * k); geo(G.flat);
  }
  function pose() { // руки и ножки по точкам, ботинки — матрицами
    const tubes = [], boots = [];
    for (const s of [-1, 1]) {
      const up = s < 0 ? P.lr : P.rr, fw = s < 0 ? P.lf : P.rf;
      const sh = inBody([s * (BR - 0.015), SHOULDER, 0.06]);
      const dir = [s * Math.sin(up), -Math.cos(up), fw], el = [s * (Math.sin(up) + 0.55), -Math.cos(up) * 0.7 - 0.12, fw * 0.4];
      const L = 0.33, base = [s * (BR - 0.015), SHOULDER, 0.06];
      let hand = [base[0] + dir[0] * L, base[1] + dir[1] * L, base[2] + dir[2] * L], elb = [base[0] + el[0] * L * 0.45, base[1] + el[1] * L * 0.45, base[2] + el[2] * L * 0.45];
      const hg = [s * 0.045, SHOULDER - 0.06 + s * 0.045, BR + 0.085 + s * 0.012], he = [s * (BR + 0.16), SHOULDER - 0.13, 0.24], k = clamp(P.hug, 0, 1);
      hand = hand.map((v, i) => mix(v, hg[i], k)); elb = elb.map((v, i) => mix(v, he[i], k));
      tubes.push({ a: sh, c: inBody(elb), e: inBody(hand), r0: 0.062, r1: 0.069 });
      const o = s < 0 ? ['f1x', 'f1y', 'f1z', 'f1a', 'f1p'] : ['f2x', 'f2y', 'f2z', 'f2a', 'f2p'];
      const a = P[o[3]], p = P[o[4]], ca = Math.cos(a), sa = Math.sin(a), cp = Math.cos(p), sp = Math.sin(p);
      // ботинок: носок вверх (p), разворот (a), место; всё — в осях фигуры
      const f = [s * 0.135 + P[o[0]], P[o[1]], P[o[2]] + 0.02];
      const R3 = [ca, 0, -sa, -sa * sp * -1, cp, ca * sp * 1, sa * cp, -sp, ca * cp];
      const m = new Float32Array(16), rot = (x, y, z) => [RM[0] * x + RM[4] * y + RM[8] * z, RM[1] * x + RM[5] * y + RM[9] * z, RM[2] * x + RM[6] * y + RM[10] * z];
      for (let j = 0; j < 3; j++) { const v = rot(R3[j * 3], R3[j * 3 + 1], R3[j * 3 + 2]); m[j * 4] = v[0]; m[j * 4 + 1] = v[1]; m[j * 4 + 2] = v[2]; }
      const w = mul(RM, f);
      m[12] = w[0]; m[13] = w[1]; m[14] = w[2]; m[15] = 1;
      boots.push(m);
      const ank = mul(m, [0, 0.29, -0.035]), hip = inBody([s * 0.13, 0.1, 0]);
      tubes.push({ a: hip, c: [(hip[0] + ank[0]) / 2, (hip[1] + ank[1]) / 2, (hip[2] + ank[2]) / 2 + 0.03], e: ank, r0: 0.07, r1: 0.062 });
    }
    return { tubes, boots };
  }

  // ---------- часы ----------
  let raf = 0, last = 0, idleOn = true, half = false, shown = true, io = null, ro = null, held = null, settle = null; // settle — первые кадры на новом месте: рисуем, но время стоит, пока кадры не пойдут ровно
  const sim = (dt) => { let n = Math.max(1, Math.ceil(dt / 0.009)); const h = dt / n; while (n--) advance(h); };
  function frame(now) {
    raf = 0;
    if (!host) return;
    if (!host.frame.isConnected) { drop(host.frame); return; }
    if (!compiled()) { kick(); return; }
    if (host.live && api.hold && api.hold(host.frame)) { last = 0; return; } // её не видно (окно поверх) или экран давно не трогали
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
    // спокойно стоит — хватает 30 кадров в секунду: глазу всё равно, батарее — нет
    const calm = !act && !parts.length && !dent.on && Math.abs(dent.v) < 0.05 && Math.abs(bX.v) + Math.abs(sq.v) + Math.abs(tW.v) < 0.25;
    half = calm && !!last && now - last < 25; // по времени, а не через кадр: в энергосбережении кадров и так 30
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
    if (host && host !== h) { host.live = false; host.box.classList.remove('live'); }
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
    sq.x = P.sq; bX.x = P.bx; bZ.x = P.bz; RM = rootMatrix(P);
    const i = idleOn; idleOn = false;
    for (let j = 0; j < 90; j++) advance(1 / 90);
    parts = []; T = 0; blink = { at: 1.6, t: -1 }; idleOn = i;
  }
  function cross() { // запомнить позу, из которой уходим; полные обороты убираем — назад не раскручивается
    if (!act || !prev) return;
    const n = Math.round(P.ry / TAU) * TAU, from = Object.assign({}, P, { ry: P.ry - n });
    prev.ry -= n; fade = { from, t: T };
  }
  function play(k, o) {
    if (!ACTS[k]) return;
    queue = []; cross();
    act = { k, at: T, o: o || {} };
    kick();
  }
  function setMood(m) { mood = MOODS[m] ? m : 'idle'; const h = stack[stack.length - 1]; if (h) h.o.mood = mood; kick(); }
  // палец на Мелли: вмятина под ним, пока держат; отпустили — пружинит
  function press(cx, cy) {
    if (!host || !host.live) return;
    const b = host.box.getBoundingClientRect(), k = host.W / b.width;
    const x = ((cx - b.left) * k - host.ox) / (host.px * zoomOf(host)) - P.x, y = (host.oy - (cy - b.top) * k) / (host.px * zoomOf(host)) - HIP;
    const a = Math.asin(clamp(x / BR, -0.95, 0.95));
    dent.p = [Math.sin(a) * BR, clamp(y, 0.12, BH - 0.1), Math.cos(a) * BR]; dent.n = [-Math.sin(a), y > BH - 0.15 ? -0.6 : 0, -Math.cos(a)];
    dent.on = 1; bX.v -= Math.sin(a) * 1.6;
    kick();
  }
  function release() { if (dent && dent.on) { dent.on = 0; sq.v += 1.1; kick(); } }
  function nudge(v) { if (bX && prev) { bX.v += v; kick(); } } // толчок вбок: день перелистнули
  // сценарий заставки: [[секунда, движение или 'mood:имя', параметры], …]; положение по времени одно и то же
  function script(list, idle) { queue = []; idleOn = !!idle; scripted = list.map(([t, k, o]) => ({ k, at: t, o: o || {} })); }
  const baseAdvance = advance;
  advance = function (dt) {
    if (scripted) while (scripted.length && T + dt >= scripted[0].at) { const s = scripted.shift(); if (host) host.o.hide = false; if (s.k.slice(0, 5) === 'mood:') mood = s.k.slice(5); else { cross(); act = { k: s.k, at: s.at, o: s.o }; } }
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
    hold: null, wake: () => kick(),
    init, mount, drop, play, still, setStill, mood: setMood, press, release, nudge, script, begin, seek, html, acts: Object.keys(ACTS),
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
    stats: () => (!sq ? { T: 0, raf: !!raf } : { T, x: P.x, y: P.y, ry: P.ry, sq: sq.x, bx: bX.x, dent: dent.x, parts: parts.length, raf: !!raf, calm: half, w: cv ? cv.width : 0, h: cv ? cv.height : 0 }),
  };
  return api;
})();
