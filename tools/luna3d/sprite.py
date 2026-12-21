# Кадры 3D-Луни из Blender → сетка кадров WebP для приложения (src/js/22-luna3d.js, таблица L3D).
#   python3 tools/luna3d/sprite.py <папка кадров> <выход.webp> <ширина кадра> [--strip=.work/x.png] [--once]
# --once — для заставки: анимация идёт один раз и замирает на последнем кадре; кадры в начале не отрезаются
#   (по их номерам заставка знает, когда моргнуть и когда действовать), первый и последний кадры не сравниваются.
# Кадры — f_0001.png… с прозрачным фоном, без пола (luna.py с NOFLOOR=1, см. README в этой папке).
# Что делает:
#   • отрезает одинаковые кадры в начале и в конце — остаётся по одному «спокойному» кадру; первый кадр сетки —
#     Луня стоит спокойно (на нём анимация начинается и заканчивается);
#   • обрезает поле по всем кадрам сразу (Луня не скачет внутри окна), снизу оставляет место под тень;
#   • рисует мягкую тень на полу: в прыжке она меньше и бледнее;
#   • раскладывает кадры сеткой c × r (запасные места в конце — копии последнего кадра) и пишет WebP.
# В конце печатает строку для L3D: c, r, n, w, h.
import glob, os, sys
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageStat

src, out, FW = sys.argv[1], sys.argv[2], int(sys.argv[3])
strip = next((a.split('=', 1)[1] for a in sys.argv[4:] if a.startswith('--strip=')), None)
ONCE = '--once' in sys.argv[4:]
files = sorted(glob.glob(os.path.join(src, 'f_*.png')))
fr = [Image.open(f).convert('RGBA') for f in files]
assert fr, 'нет кадров в ' + src


def diff(a, b):
    d = ImageChops.difference(a.resize((120, 134)), b.resize((120, 134)))
    return max(ImageStat.Stat(d).mean)


# одинаковые кадры в начале и в конце
i0 = 0
while not ONCE and i0 + 1 < len(fr) and diff(fr[i0 + 1], fr[0]) < 0.6: i0 += 1
i1 = len(fr) - 1
while i1 - 1 > i0 and diff(fr[i1 - 1], fr[-1]) < 0.6: i1 -= 1
fr = fr[i0:i1 + 1]
assert ONCE or diff(fr[0], fr[-1]) < 2.5, 'первый и последний кадры не совпадают — повтор будет дёргаться'

# поле: общее для всех кадров
alpha = lambda im: im.getchannel('A').point(lambda v: 255 if v > 8 else 0)
bbs = [alpha(im).getbbox() for im in fr]
L = min(b[0] for b in bbs); T = min(b[1] for b in bbs); R = max(b[2] for b in bbs); B = max(b[3] for b in bbs)
rest = bbs[0]
floor = rest[3]                                   # где ноги стоят на полу
cx = (rest[0] + rest[2]) / 2
bw = rest[2] - rest[0]
sw, sh = bw * 0.66, bw * 0.13                     # тень в покое
pad = int(bw * 0.05)
L, R = int(min(L, cx - sw / 2)) - pad, int(max(R, cx + sw / 2)) + pad
T, B = T - pad, int(floor + sh * 0.9) + pad
W, H = R - L, B - T
FH = round(FW * H / W)

maxlift = max(1, max(floor - b[3] for b in bbs))
cells = []
for im, b in zip(fr, bbs):
    lift = max(0, floor - b[3]) / maxlift
    k = 1 - 0.42 * lift
    sh_im = Image.new('RGBA', im.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(sh_im)
    a = int(150 * (1 - 0.55 * lift))
    d.ellipse((cx - sw * k / 2, floor - sh * k / 2, cx + sw * k / 2, floor + sh * k / 2), fill=(9, 6, 20, a))
    sh_im = sh_im.filter(ImageFilter.GaussianBlur(bw * 0.035))
    sh_im.alpha_composite(im)
    cells.append(sh_im.crop((L, T, R, B)).resize((FW, FH), Image.LANCZOS))

n = len(cells)
# сетка поближе к квадрату, с наименьшим запасом
c = min(range(4, 11), key=lambda c: ((-n) % c, abs(c - (n + c - 1) // c)))
r = (n + c - 1) // c
sheet = Image.new('RGBA', (FW * c, FH * r), (0, 0, 0, 0))
for i in range(c * r):
    sheet.paste(cells[min(i, n - 1)], ((i % c) * FW, (i // c) * FH))
sheet.save(out, 'WEBP', quality=70, alpha_quality=70, method=6)
print('%s: c: %d, r: %d, n: %d, w: %d, h: %d — %d КБ, кадров отрезано: %d в начале, %d в конце'
      % (out, c, r, n, FW, FH, os.path.getsize(out) // 1024, i0, len(files) - 1 - (i0 + n - 1)))

# где Луня в покое внутри кадра (доли кадра) — чтобы поставить её на место плоской того же размера
print('  Луня в первом кадре: x %.3f…%.3f, y %.3f…%.3f' % ((rest[0] - L) / W, (rest[2] - L) / W, (rest[1] - T) / H, (rest[3] - T) / H))

if strip:
    show = [cells[i] for i in range(0, n, max(1, n // 10))][:10]
    bg = Image.new('RGBA', (FW * len(show), FH), (35, 29, 53, 255))
    for j, im in enumerate(show): bg.alpha_composite(im, (j * FW, 0))
    bg.convert('RGB').save(strip)
