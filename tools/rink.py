#!/usr/bin/env python3
"""Каток за спиной у Мелли: ёлки, бортик и гирлянда — плитками SVG прямо в src/style.css (между метками rink:).
Запуск: python3 tools/rink.py — пересчитать и вписать; потом обычная сборка."""
import os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CSS = os.path.join(ROOT, 'src', 'style.css')

def svg(w, h, body):
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">{body}</svg>'

def url(s):
    s = re.sub(r'(\.\d)0\b', r'\1', s)
    for a, b in (('%', '%25'), ('#', '%23'), ('<', '%3C'), ('>', '%3E'), ('"', "'")):
        s = s.replace(a, b)
    return 'url("data:image/svg+xml,' + s + '")'

def fir(x, y, w, h, tiers=3):
    """Ёлка: ярусы с мягкими углами; снег — шапкой на каждом ярусе. Возвращает (дерево, снег)."""
    tree, snow, top = '', '', y - h
    step = h * .78 / tiers
    for k in range(tiers):
        a = top + k * step * .92
        b = min(y - h * .07, a + step * 1.55)
        r = w / 2 * (.52 + .48 * k / (tiers - 1))
        d = b - a
        tree += f'M{x:.1f} {a:.1f}Q{x + r * .30:.1f} {a + d * .62:.1f} {x + r:.1f} {b:.1f}Q{x:.1f} {b + d * .16:.1f} {x - r:.1f} {b:.1f}Q{x - r * .30:.1f} {a + d * .62:.1f} {x:.1f} {a:.1f}z'
        # снег лежит слева и сверху, нижний край — волной
        m = a + d * .60
        snow += (f'M{x:.1f} {a:.1f}Q{x + r * .16:.1f} {a + d * .34:.1f} {x + r * .34:.1f} {a + d * .52:.1f}q{-r * .15:.1f} {d * .14:.1f} {-r * .28:.1f} {d * .02:.1f}'
                 f'q{-r * .16:.1f} {d * .20:.1f} {-r * .34:.1f} {d * .09:.1f}q{-r * .14:.1f} {d * .17:.1f} {-r * .36:.1f} {d * .13:.1f}'
                 f'Q{x - r * .24:.1f} {a + d * .46:.1f} {x:.1f} {a:.1f}z')
    tree += f'M{x - w * .06:.1f} {y - h * .1:.1f}h{w * .12:.1f}v{h * .1:.1f}h{-w * .12:.1f}z'
    return tree, snow

EDGE = 2  # пустая полоска снизу у каждой плитки: при дробном масштабе нижний край «заворачивается» наверх и виден чёрточками

def forest(W, H, trees, ink, white, op, wop):
    t = s = ''
    for x, w, h in trees:
        for dx in (-W, 0, W):
            if x + dx + w / 2 > 0 and x + dx - w / 2 < W:
                a, b = fir(x + dx, H, w, h)
                t += a; s += b
    return svg(W, H + EDGE, f'<path d="{t}" fill="{ink}" fill-opacity="{op}" stroke="{ink}" stroke-opacity="{op}" stroke-width="0"/><path d="{s}" fill="{white}" fill-opacity="{wop}"/>')

NEAR = forest(214, 92, [(20, 52, 84), (70, 36, 56), (112, 58, 92), (158, 38, 60), (190, 44, 70)], '#22124F', '#D9CCFF', 1, .72)
FAR = forest(150, 60, [(14, 32, 48), (44, 26, 36), (74, 36, 58), (104, 26, 40), (132, 32, 52)], '#4B3596', '#CDBDFF', 1, .42)

# бортик катка: доски, снег по верху
FW = 72
FENCE = svg(FW, 24 + EDGE, '<path d="M0 6h72v18H0z" fill="#5A41AE"/><path d="M0 6h72v3H0z" fill="#3E2B86" fill-opacity=".55"/><path d="M0 17h72v7H0z" fill="#E0527E"/>'
            '<path d="M35 6h2v11h-2z" fill="#3E2B86" fill-opacity=".6"/>'
            '<path d="M0 7.500V3.400Q9 1 18 3.200T36 2.600 54 3.300 72 3.400V7.500Q60 9.200 48 7.300T24 8 0 7.500z" fill="#F1EAFF"/>')

# гирлянда: провисает от верхнего края сцены, лампочки — на проводе
G = 124
COL = ['#FFE08A', '#FF9EC4', '#9BE8DA', '#FFC38F', '#CDB8FF']
LX = [12 + 25 * i for i in range(5)]
def wire(x):
    t = x / G
    return 2 + 4 * 17 * t * (1 - t)
LAMPS = svg(G, 32, f'<path d="M0 2Q{G / 2} {2 + 34} {G} 2" fill="none" stroke="#D8C6FF" stroke-opacity=".55" stroke-width="1.3"/>'
            + ''.join(f'<path d="M{x - 1.6} {wire(x) - .4:.1f}h3.200v3h-3.200z" fill="#8A73CC"/><ellipse cx="{x}" cy="{wire(x) + 6.3:.1f}" rx="3" ry="4" fill="{COL[i]}"/><ellipse cx="{x - .9}" cy="{wire(x) + 5:.1f}" rx=".8" ry="1.300" fill="#fff" fill-opacity=".85"/>' for i, x in enumerate(LX)))
def glow(idx, r):
    return ', '.join(f'radial-gradient(circle {r}px at {LX[i]}px {wire(LX[i]) + 6.3:.1f}px, {COL[i]}D9 0, {COL[i]}59 30%, {COL[i]}00 100%)' for i in idx)

OUT = f'''.rink {{ background: {url(FENCE)} 0 calc(100% - var(--ice) + {3 + EDGE}px) / {FW}px {24 + EDGE}px repeat-x, {url(NEAR)} -34px calc(100% - var(--ice) - {9 - EDGE}px) / 214px {92 + EDGE}px repeat-x, {url(FAR)} 20px calc(100% - var(--ice) - {14 - EDGE}px) / 150px {60 + EDGE}px repeat-x; }}
.rink .gl {{ bottom: auto; height: 32px; background: {url(LAMPS)} -18px 0 / {G}px 32px repeat-x; }}
.rink .lm {{ bottom: auto; height: 56px; background-size: {G}px 56px; background-position: -18px 0; background-repeat: repeat-x; }}
.rink .lm.a {{ background-image: {glow([0, 2, 4], 20)}; }}
.rink .lm.b {{ background-image: {glow([1, 3], 20)}; }}
'''
if __name__ == '__main__':
    s = open(CSS, encoding='utf-8').read()
    a, b = '/* rink: собирает tools/rink.py */\n', '/* /rink */\n'
    i, j = s.index(a) + len(a), s.index(b)
    open(CSS, 'w', encoding='utf-8').write(s[:i] + OUT + s[j:])
    print('каток:', len(OUT), 'знаков')
