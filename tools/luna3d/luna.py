# Луня в 3D: модель строится скриптом по рисунку из приложения (src/js/20-art.js, поле 120×132).
# Запуск (из папки tools/luna3d, см. README.md рядом): venv/bin/python luna.py <настроение> <вид> <выход.png> [samples]
#   настроение: idle | joy | sleep;  вид: front | three
import sys, math, os
import bpy
from mathutils import Vector

MOOD = sys.argv[1] if len(sys.argv) > 1 else 'idle'
VIEW = sys.argv[2] if len(sys.argv) > 2 else 'front'
OUT = sys.argv[3] if len(sys.argv) > 3 else '/tmp/luna.png'
SAMPLES = int(sys.argv[4]) if len(sys.argv) > 4 else 64
SAVE = sys.argv[5] if len(sys.argv) > 5 else ''

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

def lin(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c) + (1.0,)

def mat(name, col, rough=0.5, sss=0.0, sheen=0.0, spec=0.5, coat=0.0, emit=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = lin(col)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Subsurface Weight'].default_value = sss
    b.inputs['Subsurface Radius'].default_value = (1.0, 0.55, 0.7)
    b.inputs['Subsurface Scale'].default_value = 0.25
    b.inputs['Sheen Weight'].default_value = sheen
    b.inputs['Sheen Tint'].default_value = lin('#FFFFFF')
    b.inputs['Specular IOR Level'].default_value = spec
    b.inputs['Coat Weight'].default_value = coat
    if emit:
        b.inputs['Emission Color'].default_value = lin(col); b.inputs['Emission Strength'].default_value = emit
    return m

def fur(name, top, mid, bot, z0, z1, belly=None):
    # мягкий «пух»: сверху белый, книзу сиреневый (как градиент в рисунке)
    m = mat(name, mid, rough=0.55, sss=0.25, sheen=0.6, spec=0.35)
    nt = m.node_tree; b = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexCoord'); sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    mr = nt.nodes.new('ShaderNodeMapRange'); ramp = nt.nodes.new('ShaderNodeValToRGB')
    nt.links.new(tc.outputs['Object'], sep.inputs[0])
    mr.inputs['From Min'].default_value = z0; mr.inputs['From Max'].default_value = z1
    nt.links.new(sep.outputs['Z'], mr.inputs['Value'])
    nt.links.new(mr.outputs['Result'], ramp.inputs['Fac'])
    e = ramp.color_ramp.elements
    e[0].position = 0.0; e[0].color = lin(bot)
    e[1].position = 0.62; e[1].color = lin(mid)
    e3 = e.new(1.0); e3.color = lin(top)
    if belly:
        cx, cy, cz, rx, rz = belly
        sub = nt.nodes.new('ShaderNodeVectorMath'); sub.operation = 'SUBTRACT'; sub.inputs[1].default_value = (cx, cy, cz)
        sc = nt.nodes.new('ShaderNodeVectorMath'); sc.operation = 'MULTIPLY'; sc.inputs[1].default_value = (1 / rx, 0.55, 1 / rz)
        ln = nt.nodes.new('ShaderNodeVectorMath'); ln.operation = 'LENGTH'
        nt.links.new(tc.outputs['Object'], sub.inputs[0]); nt.links.new(sub.outputs[0], sc.inputs[0]); nt.links.new(sc.outputs[0], ln.inputs[0])
        f = nt.nodes.new('ShaderNodeMapRange'); f.interpolation_type = 'SMOOTHSTEP'
        f.inputs['From Min'].default_value = 0.78; f.inputs['From Max'].default_value = 1.05
        f.inputs['To Min'].default_value = 0.85; f.inputs['To Max'].default_value = 0.0
        nt.links.new(ln.outputs['Value'], f.inputs['Value'])
        mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'
        nt.links.new(f.outputs['Result'], mix.inputs['Factor'])
        nt.links.new(ramp.outputs['Color'], mix.inputs['A']); mix.inputs['B'].default_value = lin('#FFFFFF')
        nt.links.new(mix.outputs['Result'], b.inputs['Base Color'])
    else:
        nt.links.new(ramp.outputs['Color'], b.inputs['Base Color'])
    return m

M_BODY = fur('body', '#FBF8FF', '#EDE3FF', '#C9B4F4', -1.0, 0.9, belly=(0.0, -1.0, -0.52, 0.5, 0.36))
M_EAR = fur('ear', '#FBF8FF', '#F1E9FF', '#DCCEFA', -1.0, 1.0)
M_PINK = mat('pink', '#F79AC0', rough=0.5, sss=0.15, sheen=0.2)
M_LIMB = mat('limb', '#EEE4FF', rough=0.55, sss=0.25, sheen=0.6, spec=0.35)
M_FOOT = mat('foot', '#E6DAFB', rough=0.55, sss=0.2, sheen=0.5, spec=0.35)
M_EYE = mat('eye', '#1F1836', rough=0.18, coat=0.5, spec=0.4)
M_LINE = mat('line', '#2B2147', rough=0.35)
M_HI = mat('hi', '#FFFFFF', rough=0.2, emit=2.5)
M_NOSE = mat('nose', '#F08CB2', rough=0.3, coat=0.6)
M_CHEEK = mat('cheek', '#FF9CC3', rough=0.7, sss=0.2)
M_MOUTH = mat('mouth', '#7A3B63', rough=0.4)
M_Z = mat('z', '#CDBDFB', rough=0.4, emit=0.4)
M_STAR = mat('star', '#FFE08A', rough=0.3, emit=1.2)

def ball(name, loc, scale, m, rot=(0, 0, 0), seg=64):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2, location=loc, rotation=rot)
    o = bpy.context.object; o.name = name; o.scale = scale
    bpy.ops.object.shade_smooth()
    o.data.materials.append(m)
    return o

# ---------- тело: эллипсоид, координаты рисунка → метры ----------
A, B, C = 1.95, 1.88, 1.62     # полуоси тела: ширина, высота, глубина
CZ = 1.98                      # центр тела над полом
squash = 1.0
if MOOD == 'sleep': squash = 0.96
body = ball('body', (0, 0, CZ), (A, C, B * squash), M_BODY, seg=96)
Bz = B * squash

def fx(sx): return (sx - 60) / 20.0
def fz(sy): return CZ + (84 - sy) / 20.0 * squash

def on_body(x, z, off=0.0):
    t = 1 - (x / A) ** 2 - ((z - CZ) / Bz) ** 2
    y = -C * math.sqrt(max(t, 0.0))
    n = Vector((x / A ** 2, y / C ** 2, (z - CZ) / Bz ** 2)).normalized()
    return Vector((x, y, z)) + n * off, n

def stuck(name, sx, sy, scale, m, off=0.0):
    p, n = on_body(fx(sx), fz(sy), off)
    o = ball(name, p, scale, m, seg=48)
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = n.to_track_quat('-Y', 'Z')
    return o

def line(name, pts, m, r=0.042, off=0.02):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'
    cu.bevel_depth = r; cu.bevel_resolution = 6; cu.use_fill_caps = True
    sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for i, (sx, sy) in enumerate(pts):
        p, _ = on_body(fx(sx), fz(sy), off)
        sp.points[i].co = (p.x, p.y, p.z, 1)
    o = bpy.data.objects.new(name, cu); scene.collection.objects.link(o); cu.materials.append(m)
    return o

def quad(x0, y0, cx, cy, x1, y1, n=24):
    return [((1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t * t * x1, (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t * t * y1) for t in (i / (n - 1) for i in range(n))]

# ---------- уши: каждое на «шарнире» у основания, чтобы им можно было качать ----------
ANIM = os.environ.get('ANIM', '')
if ANIM == '1': ANIM = 'jump'
EAR_POSE = {'idle': (17, 12), 'joy': (11, 6), 'sleep': (52, 30)}
tilt, back = EAR_POSE[MOOD]
EARS = []
def empty(name, loc, rot=(0, 0, 0)):
    e = bpy.data.objects.new(name, None); scene.collection.objects.link(e)
    e.location = loc; e.rotation_euler = rot
    return e
def child(o, parent, loc, rot=(0, 0, 0)):
    o.parent = parent; o.location = loc; o.rotation_euler = rot
    return o
L = 1.02
for s in (-1, 1):
    pv = empty('earPivot', (s * 0.5, 0.12, CZ + Bz * 0.84), (-math.radians(back), math.radians(tilt) * s, 0))
    child(ball('ear', (0, 0, 0), (0.42, 0.21, L), M_EAR), pv, (0, 0, L))
    child(ball('earIn', (0, 0, 0), (0.29, 0.08, L * 0.76), M_PINK), pv, (0, -0.15, L + 0.1))
    EARS.append((s, pv))

# ---------- лапки: ручки на «плече» ----------
ARMS = []
for s in (-1, 1):
    pv = empty('armPivot', (s * 1.5, -0.8, fz(96) + 0.42), (0, 0, 0))
    child(ball('arm', (0, 0, 0), (0.32, 0.34, 0.5), M_LIMB), pv, (s * 0.06, 0, -0.42), (0, s * math.radians(-16), 0))
    ARMS.append((s, pv))
    ball('foot', (s * 0.78, -0.62, 0.22), (0.58, 0.62, 0.25), M_FOOT)

# ---------- лицо ----------
stuck('cheek', 39.5, 89, (0.34, 0.07, 0.22), M_CHEEK, off=-0.035)
stuck('cheek', 80.5, 89, (0.34, 0.07, 0.22), M_CHEEK, off=-0.035)
stuck('nose', 60, 86.3, (0.15, 0.08, 0.1), M_NOSE, off=0.0)

def face_idle():
    eyes, his = [], []
    for sx in (47, 73):
        eyes.append(stuck('eye', sx, 79, (0.22, 0.1, 0.28), M_EYE, off=-0.01))
        his.append(stuck('hi', sx + 1.7, 76.8, (0.07, 0.05, 0.07), M_HI, off=0.075))
        his.append(stuck('hi2', sx - 1.2, 81, (0.035, 0.03, 0.035), M_HI, off=0.07))
    mouth = line('mouth', quad(54.5, 91, 57.25, 94, 60, 91, 14) + quad(60, 91, 62.75, 94, 65.5, 91, 14)[1:], M_LINE, r=0.032)
    return eyes, his, mouth
def face_joy():
    a = line('eyeL', quad(42.5, 81, 47, 75, 51.5, 81), M_LINE, r=0.05)
    b = line('eyeR', quad(68.5, 81, 73, 75, 77.5, 81), M_LINE, r=0.05)
    m = line('mouth', quad(53.5, 90.6, 60, 97.5, 66.5, 90.6, 28), M_LINE, r=0.045)
    return [a, b, m]
def face_sleep():
    a = line('eyeL', quad(42.5, 79.5, 47, 83.5, 51.5, 79.5), M_LINE, r=0.045)
    b = line('eyeR', quad(68.5, 79.5, 73, 83.5, 77.5, 79.5), M_LINE, r=0.045)
    m = line('mouth', quad(57.5, 91.5, 60, 93.2, 62.5, 91.5, 16), M_LINE, r=0.03)
    return [a, b, m]
def zzz():
    zs = []
    for k, sz in enumerate((0.42, 0.55, 0.7)):
        bpy.ops.object.text_add(location=(1.55 + k * 0.42, -0.4, CZ + 1.2 + k * 0.6), rotation=(math.radians(90), 0, math.radians(-8)))
        t = bpy.context.object; t.data.body = 'Z' if k == 2 else 'z'; t.data.size = sz
        t.data.extrude = 0.05; t.data.bevel_depth = 0.02; t.data.materials.append(M_Z)
        zs.append(t)
    return zs

def stars():
    out = []
    import bmesh
    for (sx, sy, k) in (() if os.environ.get('NOSTARS') else ((103, 38, 1.0), (15, 50, 0.8), (108, 78, 0.6), (12, 84, 0.55))):
        me = bpy.data.meshes.new('star'); bm = bmesh.new()
        R, r = 0.36 * k, 0.12 * k
        vs = [bm.verts.new((math.sin(i * math.pi / 4) * (R if i % 2 == 0 else r), 0, math.cos(i * math.pi / 4) * (R if i % 2 == 0 else r))) for i in range(8)]
        f = bm.faces.new(vs)
        ex = bmesh.ops.extrude_face_region(bm, geom=[f])
        bmesh.ops.translate(bm, verts=[v for v in ex['geom'] if isinstance(v, bmesh.types.BMVert)], vec=(0, 0.08, 0))
        bm.to_mesh(me); bm.free()
        st = bpy.data.objects.new('star', me); scene.collection.objects.link(st)
        st.location = (fx(sx) * 1.15, -0.6, fz(sy) + 0.3); me.materials.append(M_STAR)
        bv = st.modifiers.new('bv', 'BEVEL'); bv.width = 0.02; bv.segments = 3
        out.append(st)
    return out

EYES, HIS = [], []
JOY, STARS = [], []
if MOOD == 'idle':
    EYES, HIS, MOUTH = face_idle()
    if ANIM in ('hop', 'hug'):
        # для заставки: сначала обычное лицо, потом радостное (и звёздочки в прыжке)
        JOY = face_joy()
        if ANIM == 'hop': STARS = stars()
    if ANIM == 'sleep':
        SLEEP_FACE = face_sleep(); ZS = zzz()
elif MOOD == 'joy':
    face_joy(); stars()
else:
    face_sleep(); zzz()

# ---------- анимации (ANIM=jump | wave | sleep), 24 кадра в секунду ----------
if ANIM:
    rig = empty('rig', (0, 0, 0))
    for o in list(scene.collection.objects):
        if o is not rig and o.type in ('MESH', 'CURVE', 'FONT', 'EMPTY') and o.parent is None:
            o.parent = rig
    def body(f, z=0.0, sx=1.0, sz=1.0, nod=0.0, roll=0.0):
        rig.location = (0, 0, z); rig.scale = (sx, sx, sz); rig.rotation_euler = (math.radians(nod), math.radians(roll), 0)
        for p in ('location', 'scale', 'rotation_euler'): rig.keyframe_insert(p, frame=f)
    def ears(f, dt=0.0, db=0.0):
        # dt — насколько уши разошлись в стороны, db — насколько откинулись назад (градусы)
        for s, pv in EARS:
            pv.rotation_euler = (-math.radians(back + db), math.radians(tilt + dt) * s, 0)
            pv.keyframe_insert('rotation_euler', frame=f)
    def arm(f, side, up=0.0, fwd=0.0):
        for s, pv in ARMS:
            if s == side:
                pv.rotation_euler = (-math.radians(fwd), -math.radians(up) * s, 0)
                pv.keyframe_insert('rotation_euler', frame=f)
                k = 1.0 + 0.22 * min(max(up, 0), 90) / 90; pv.scale = (k, k, k); pv.keyframe_insert('scale', frame=f)
    def eyes(f, k):
        for o in EYES:
            z = EYE_Z[o.name]; o.scale[2] = z * k; o.keyframe_insert('scale', frame=f)
        for o in HIS:
            v = HI_S[o.name]; o.scale = tuple(x * (1.0 if k > 0.55 else 0.0) for x in v); o.keyframe_insert('scale', frame=f)
    EYE_Z = {o.name: o.scale[2] for o in EYES}
    HI_S = {o.name: tuple(o.scale) for o in HIS}
    def blink(f0):
        eyes(f0, 1.0); eyes(f0 + 2, 0.08); eyes(f0 + 4, 1.0)
    def show(objs, f, on):
        for o in objs:
            o.hide_render = not on; o.keyframe_insert('hide_render', frame=f)

    if ANIM == 'jump':
        # моргнула, присела, прыгнула (уши отстают — прижаты), приземлилась (уши «шлёпают»), моргнула
        END = 60
        body(1); body(14)
        body(19, 0, 1.08, 0.88)
        body(24, 0.75, 0.96, 1.07)
        body(29, 1.0, 1.0, 1.0)
        body(34, 0.0, 1.0, 1.04)
        body(37, 0.0, 1.09, 0.89)
        body(41, 0.0, 0.98, 1.02)
        body(45); body(END + 1)
        ears(1); ears(16)
        ears(19, -4, -6)      # присела — уши чуть торчком
        ears(23, 14, 24)      # рванула вверх — уши отстают, откинулись назад
        ears(28, 6, 8)        # наверху — догоняют
        ears(32, -8, -10)     # падает — уши вверх
        ears(36, 22, 6)       # приземлилась — уши «шлёпнули» в стороны
        ears(40, -6, -3)      # отпружинили
        ears(44, 3, 1); ears(48); ears(END + 1)
        blink(6); blink(50)
    elif ANIM == 'wave':
        # радуется и машет правой лапкой (справа на экране), уши покачиваются в такт
        END = 60
        body(1); body(END + 1)
        arm(1, 1); arm(6, 1)
        arm(13, 1, 118, 30)
        for i, f in enumerate(range(17, 42, 6)):
            arm(f, 1, 96 if i % 2 == 0 else 138, 30)
        arm(46, 1, 118, 30); arm(54, 1); arm(END + 1, 1)
        ears(1); ears(12, 4, 0)
        for i, f in enumerate(range(17, 42, 6)):
            ears(f, 9 if i % 2 == 0 else 0, 0)
        ears(48); ears(END + 1)
        body(13, 0, 1.0, 1.0, 0); body(29, 0.05, 1.0, 1.01, 0); body(45, 0, 1.0, 1.0, 0)
    elif ANIM == 'hop':
        # заставка «Неделя»: стоит, моргает; на кадре 13 — радостное лицо и звёздочки, прыжок с ушами; стоит радостная
        END = 50
        show(JOY, 1, False); show(JOY, 12, False); show(JOY, 13, True)
        show(EYES + HIS + [MOUTH], 12, True); show(EYES + HIS + [MOUTH], 13, False)
        for st in STARS:
            s0 = tuple(st.scale)
            st.scale = (0, 0, 0); st.keyframe_insert('scale', frame=1); st.keyframe_insert('scale', frame=13)
            st.scale = tuple(x * 1.2 for x in s0); st.keyframe_insert('scale', frame=18)
            st.scale = s0; st.keyframe_insert('scale', frame=22)
        blink(4)
        body(1); body(12)
        body(17, 0, 1.08, 0.88)
        body(22, 0.75, 0.96, 1.07)
        body(27, 1.0, 1.0, 1.0)
        body(32, 0.0, 1.0, 1.04)
        body(35, 0.0, 1.09, 0.89)
        body(39, 0.0, 0.98, 1.02)
        body(43); body(END + 1)
        ears(1); ears(14)
        ears(17, -4, -6); ears(21, 14, 24); ears(26, 6, 8); ears(30, -8, -10)
        ears(34, 22, 6); ears(38, -6, -3); ears(42, 3, 1); ears(46); ears(END + 1)
    elif ANIM == 'hug':
        # заставка «Один день не решает»: стоит, моргает; на кадре 13 — радостное лицо, обнимает лапками, уши в стороны, покачивается
        END = 50
        show(JOY, 1, False); show(JOY, 12, False); show(JOY, 13, True)
        show(EYES + HIS + [MOUTH], 12, True); show(EYES + HIS + [MOUTH], 13, False)
        blink(4)
        HUG = (float(os.environ.get('HUG_UP', '-70')), float(os.environ.get('HUG_FWD', '70')))
        for s_ in (-1, 1):
            arm(1, s_); arm(12, s_)
            arm(19, s_, HUG[0] - 6, HUG[1] + 8)
            arm(24, s_, *HUG); arm(END + 1, s_, *HUG)
        ears(1); ears(12); ears(19, 26, 6); ears(24, 20, 4); ears(END + 1, 20, 4)
        body(1); body(12)
        body(19, 0, 1.05, 0.95)
        body(24, 0, 1.0, 1.0, 0, 4)
        body(32, 0, 1.0, 1.0, 0, -3)
        body(40, 0, 1.0, 1.0, 0, 1.5)
        body(46); body(END + 1)
    elif ANIM == 'sleep':
        # смотрит, моргает медленнее, глаза слипаются, кивает, засыпает: уши опускаются, «z z Z»
        END = int(os.environ.get('END', '96'))
        show(SLEEP_FACE + ZS, 1, False)
        body(1); body(12)
        blink(8)
        eyes(16, 1.0); eyes(24, 0.5); eyes(30, 0.85); eyes(40, 0.4); eyes(44, 0.6); eyes(52, 0.08)
        show(EYES + HIS + [MOUTH], 52, True); show(EYES + HIS + [MOUTH], 53, False); show(SLEEP_FACE + ZS, 53, True)
        body(24, 0, 1.0, 1.0, 0); body(32, 0, 1.0, 0.99, 7); body(38, 0, 1.0, 1.0, 1)
        body(46, 0, 1.0, 0.99, 9); body(52, 0, 1.0, 1.0, 3)
        body(62, 0, 1.03, 0.96, 4)
        for f, k in ((70, 1.0), (78, 0.985), (86, 1.0), (94, 0.985)):
            body(f, 0, 1.03 + (1 - k), 0.96 * k, 4)  # дышит
        # уши (позы сна — как у MOOD sleep: +35° в стороны, +18° назад)
        ears(1); ears(30); ears(40, 8, 4); ears(46, 4, 2); ears(60, 35, 18); ears(END + 1, 35, 18)
        for i, t in enumerate(ZS):
            s0 = tuple(t.scale); loc = tuple(t.location)
            t.scale = (0, 0, 0); t.keyframe_insert('scale', frame=1); t.keyframe_insert('scale', frame=60 + i * 8)
            t.scale = s0; t.keyframe_insert('scale', frame=66 + i * 8)
            t.location = loc; t.keyframe_insert('location', frame=66 + i * 8)
            t.location = (loc[0] + 0.1, loc[1], loc[2] + 0.25); t.keyframe_insert('location', frame=END + 1)
    scene.frame_start = 1; scene.frame_end = END; scene.render.fps = 24

# ---------- пол-тень, свет, камера ----------
bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0, 0))
floor = bpy.context.object; floor.is_shadow_catcher = True
if os.environ.get('NOFLOOR'): bpy.data.objects.remove(floor)

def area(name, loc, look, power, size, col='#FFFFFF'):
    l = bpy.data.lights.new(name, 'AREA'); l.energy = power; l.size = size; l.color = lin(col)[:3]
    o = bpy.data.objects.new(name, l); o.location = loc; scene.collection.objects.link(o)
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = (Vector(look) - Vector(loc)).to_track_quat('-Z', 'Y')
area('key', (-4.5, -6.5, 7.5), (0, 0, 2), 1100, 5)
area('fill', (6, -5, 3), (0, 0, 2), 260, 6, '#E4D8FF')
area('rim', (2, 6, 6), (0, 0, 2.5), 700, 4, '#C6B2FF')
area('low', (0, -7.5, 0.6), (0, 0, 1.4), 170, 5, '#FFF6FB')

w = bpy.data.worlds.new('w'); scene.world = w; w.use_nodes = True
w.node_tree.nodes['Background'].inputs['Color'].default_value = lin('#3A2F5C')
w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.6

cam = bpy.data.cameras.new('cam'); cam.lens = 70
co = bpy.data.objects.new('cam', cam); scene.collection.objects.link(co); scene.camera = co
target = Vector((0, 0, float(os.environ.get('TZ_', '2.55'))))
if os.environ.get('DIST'): pass
if VIEW == 'three':
    co.location = target + Vector((-7.5, -15.5, 3.4))
else:
    co.location = target + Vector((0, -float(os.environ.get('DIST', '17.5')), float(os.environ.get('CAMH', '2.6'))))
co.rotation_mode = 'QUATERNION'; co.rotation_quaternion = (target - co.location).to_track_quat('-Z', 'Y')

scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = SAMPLES
scene.cycles.use_denoising = True
scene.render.film_transparent = True
RX, RY = map(int, os.environ.get('RES', '900x1000').split('x'))
scene.render.resolution_x = RX; scene.render.resolution_y = RY
scene.view_settings.view_transform = 'Standard'
scene.view_settings.look = 'None'
scene.view_settings.exposure = -0.35
scene.render.image_settings.file_format = 'PNG'; scene.render.image_settings.color_mode = 'RGBA'
scene.render.filepath = OUT
if SAVE:
    bpy.ops.wm.save_as_mainfile(filepath=SAVE)
if '--usdz' in sys.argv:
    bpy.ops.wm.usd_export(filepath=OUT.replace('.png', '.usdz'))
if ANIM and os.environ.get('FRAMES'):  # пробный просмотр: FRAMES=1-50 STEP=6
    scene.frame_start, scene.frame_end = map(int, os.environ['FRAMES'].split('-'))
    scene.frame_step = int(os.environ.get('STEP', '1'))
bpy.ops.render.render(animation=bool(ANIM), write_still=not ANIM)
print('OK', OUT)
