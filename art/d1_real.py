"""D-1 for real time. 1 unit = 100 mm here, metres in the file.
Repeated parts are exported once and placed by the site from d1.json: one small knob, one step key,
one side, and one oscillator board, because both voices use the same board.
blender -b -P d1_real.py -- <out dir> [shapes]      writes raw.glb and the baked occlusion maps"""
import bpy, os, sys, json, math, random
from mathutils import Vector, Matrix
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from bl import *
OUT = sys.argv[sys.argv.index('--') + 1]
D = json.load(open(HERE + '/d1.json'))
s = 1/100.; T = .30; TOP = T-.018; X = lambda x: (x-170)*s; Y = lambda y: (88-y)*s
reset(1500, 900, 64)
M = {n: mat(n, c, r, m) for n, c, r, m in (
    ('body', '#e4e0d6', .5, 0), ('panel', '#e7e5df', .5, 0), ('knob', '#121212', .42, 0), ('red', '#e8351b', .4, 0),
    ('white', '#f3efe6', .45, 0), ('key', '#f3efe6', .42, 0), ('metal', '#c9c7c2', .26, 1), ('steel', '#8b8d90', .35, 1), ('gold', '#d9a43c', .3, 1),
    ('chip', '#1a1a1c', .55, 0), ('hole', '#050505', .9, 0), ('cap', '#23262c', .4, 0), ('film', '#f1ede2', .45, 0),
    ('pcb', '#17181a', .36, 0), ('rubber', '#1b1b1b', .8, 0), ('wood', '#5a3823', .5, 0))}
def loft(rings, m, closed_top=True):
    """rings: lists of equal length, bottom to top"""
    n = len(rings[0]); vs = [p for r in rings for p in r]; fs = []
    for k in range(len(rings)-1):
        for i in range(n): j = (i+1) % n; fs.append((k*n+i, k*n+j, (k+1)*n+j, (k+1)*n+i))
    if closed_top: fs.append(tuple((len(rings)-1)*n+i for i in range(n)))
    me = bpy.data.meshes.new('loft'); me.from_pydata(vs, [], fs); me.update()
    o = bpy.data.objects.new('loft', me); bpy.context.collection.objects.link(o); put(o, m); smooth(o, 42); return o
def turned(profile, m, v, flutes=0, depth=0):
    """profile: (radius, z, flute weight). Grips are cut into the turned shape, not glued on."""
    def at(r, z, w, i):
        a = 2*math.pi*i/v; q = r - w*depth*(.5+.5*math.cos(flutes*a))**.6; return (q*math.cos(a), q*math.sin(a), z)
    return loft([[at(r, z, w, i) for i in range(v)] for r, z, w in profile], m)
def ring(r, z, hexa=False, n=48, spin=0):
    """One level of a turned part, or of a part with six flats (r is half the width across flats)."""
    out = []
    for i in range(n):
        a = 2*math.pi*i/n; q = r/math.cos((a+math.pi/6) % (math.pi/3)-math.pi/6) if hexa else r
        out.append((q*math.cos(a+spin), q*math.sin(a+spin), z))
    return out
def stand(o, loc, rot):
    o.location = loc; o.rotation_euler = rot; return o
def screw(loc, r=.036, rot=(0, 0, 0)):
    """Button head with a real hexagon recess. No two are tightened to the same angle."""
    k = r/.036; a = random.uniform(0, 1.04)
    head = [ring(r, 0), ring(r, .006*k), ring(r*.95, .0105*k), ring(r*.8, .0135*k), ring(r*.62, .0145*k)] + [ring(.0165*k, z*k, True, spin=a) for z in (.0145, .0135, .006)]
    return [stand(loft(head, M['steel'], False), loc, rot), stand(loft([ring(.0165*k, .0062*k, True, spin=a), ring(.0150*k, .002*k, True, spin=a)], M['hole']), loc, rot)]
def jack(x, r, z):
    """Washer, chamfered nut, threaded barrel and the bore, all facing the back."""
    at = ((x, .88, z), (-math.pi/2, 0, 0)); a = random.uniform(0, 1.04); b = r*.70; c = r*.44
    nut = [ring(r*1.13, 0), ring(r*1.13, .005), ring(r*1.10, .007), ring(r*.86, .007)] + [ring(r*.86, h, True, spin=a) for h in (.007, .027)] + [ring(r*.88, .032), ring(b, .033)]
    thread = [ring(b*(1 if i % 2 else .965), .033+i*.0032) for i in range(7)]
    return [stand(loft(nut, M['steel'], False), *at), stand(loft(thread + [ring(b*.93, .0555), ring(c*1.12, .0560), ring(c, .0535), ring(c, .046)], M['metal'], False), *at), stand(loft([ring(c, .0465), ring(c*.96, .004)], M['hole']), *at)]
def din(x, z):
    at = ((x, .88, z), (-math.pi/2, 0, 0))
    o = [stand(loft([ring(.098, 0), ring(.098, .012), ring(.095, .016), ring(.084, .017), ring(.080, .014), ring(.079, .006)], M['metal'], False), *at), stand(loft([ring(.0795, .0065), ring(.010, .0066)], M['chip']), *at)]
    for a in (-90, -45, 0, 45, 90): o.append(cyl((x+.045*math.sin(math.radians(a)), .8868, z-.045*math.cos(math.radians(a))), .0085, .0008, M['hole'], 0, rot=(math.pi/2, 0, 0), v=18))
    o.append(box((x, .893, z+.0735), (.020, .012, .010), M['metal'], .002))
    for k in (-1, 1): o += screw((x+k*.128, .88, z), .020, (-math.pi/2, 0, 0))
    return o
def small():
    r = .085
    p = [(r*1.05, .004, 0), (r*1.07, .008, 0), (r*1.07, .02, 0), (r*1.03, .027, 0), (r*.93, .03, 0), (r*.92, .036, 0), (r*.90, .045, 1), (r*.83, .135, 1), (r*.81, .150, .6), (r*.77, .163, 0), (r*.70, .169, 0), (r*.62, .170, 0), (r*.60, .1675, 0), (r*.58, .1672, 0)]
    return [turned(p, M['knob'], 120, 20, .0065)]
def dial():
    r = .33
    p = [(r*.965, .004, 0), (r, .010, 0), (r, .022, 0), (r*.985, .030, 1), (r*.955, .112, 1), (r*.945, .124, .7), (r*.925, .136, 0), (r*.89, .148, 0), (r*.845, .155, 0), (r*.80, .157, 0), (r*.76, .155, 0), (r*.60, .149, 0), (r*.36, .145, 0), (r*.12, .144, 0)]
    return [turned(p, M['red'], 432, 72, .010)]
def key():
    def ring(h, z, c, n=56):
        out = []
        for i in range(n):
            t = 2*math.pi*(i+.5)/n; cx, cy = math.cos(t), math.sin(t); e = 2/c
            out.append((h*math.copysign(abs(cx)**e, cx), h*math.copysign(abs(cy)**e, cy), z))
        return out
    return [loft([ring(.0725, -.03, 9), ring(.0725, .024, 9), ring(.0715, .034, 9), ring(.069, .041, 8), ring(.064, .0455, 7), ring(.058, .0468, 6), ring(.045, .0452, 4.5), ring(.028, .0438, 3), ring(.010, .0432, 2)], M['key'])]
def panel():
    p = box((0, 0, T-.036), (3.36, 1.735, .036), M['panel'], .006, seg=2); cs = []
    for q in D['K']: cs.append(cyl((X(q['x']), Y(q['y']), T-.036), .034 if q['r'] < 20 else .05, .2, None, v=28))
    for t in D['S']: cs.append(box((X(t['x']), Y(t['y']), T-.036), (.152, .152, .2)))
    bpy.ops.object.select_all(action='DESELECT')
    for c in cs: c.select_set(True)
    bpy.context.view_layer.objects.active = cs[0]; bpy.ops.object.join(); cut(p, cs[0]); p.modifiers.move(1, 0); o = [p]
    for x in (-1.6, 1.6):
        for y in (-.80, .80): o += screw((x, y, TOP))
    return o
def board():
    random.seed(7); o = [box((0, 0, 0), (3.16, 1.54, .022), M['pcb'], .003, seg=1)]; t = .011
    def B(x, y, w, d, h, m, r=.005, rot=0): o.append(box((x, y, t+h/2), (w, d, h), M[m], r, rot=(0, 0, rot), seg=2 if r else 1))
    def C(x, y, z, r, h, m, b=.004, v=28): o.append(cyl((x, y, t+z), r, h, M[m], b, v=v))
    for x in (-1.5, 1.5):
        for y in (-.69, .69): C(x, y, .010, .042, .02, 'steel'); C(x, y, .0205, .019, .001, 'hole', 0, 6)
    for q in D['K']:
        x, y = X(q['x']), Y(q['y']); r = .075 if q['r'] < 20 else .17
        C(x, y, .022, r, .044, 'steel', .007, 40); C(x, y, .075, r*.38, .07, 'metal'); B(x, y-r-.03, r*1.3, .05, .03, 'gold', .002)
        for k in (-1, 0, 1): B(x+k*r*.4, y-r-.075, .014, .05, .008, 'metal', 0)
    for q in D['S']: B(X(q['x']), Y(q['y']), .13, .13, .04, 'chip'); C(X(q['x']), Y(q['y']), .05, .035, .03, 'film', .003, 20)
    def dip(x, y, n):
        w = n*.045+.03; B(x, y, w, .12, .045, 'chip'); C(x-w/2+.028, y+.03, .0455, .010, .001, 'steel', 0, 14); B(x, y-.004, w*.62, .012, .0457, 'film', 0)
        for i in range(n):
            for k in (-1, 1): B(x+(i-(n-1)/2)*.045, y+k*.075, .015, .034, .022, 'metal', 0)
    chips = [(-1.12, .18, 8), (-.62, .18, 8), (.62, .2, 10), (1.2, .2, 8), (-.62, -.36, 7), (.5, -.36, 7), (1.18, -.36, 8), (-1.2, -.36, 7)]
    for c in chips: dip(*c)
    for x, y in ((-.26, .66), (-.12, .66), (.05, .66), (.62, -.18), (.36, .66)): C(x, y, .04, .05, .08, 'cap', .007, 32); C(x, y, .0805, .036, .001, 'metal', 0, 24)
    for x in (-1.36, -.95, .9, 1.02, .16): B(x, .66, .055, .13, .09, 'film')
    for i in range(46):
        x, y = random.uniform(-1.45, 1.45), random.choice([.02, -.02, .06, -.3, -.24, .34, .3])+random.uniform(-.01, .01)
        if abs(x+.2) < .24 or any(abs(x-c[0]) < c[2]*.0225+.05 and abs(y-c[1]) < .1 for c in chips): continue
        B(x, y, .034, .022, .016, 'chip' if i % 4 else 'cap', 0); B(x-.021, y, .010, .022, .017, 'metal', 0); B(x+.021, y, .010, .022, .017, 'metal', 0)
    # copper runs in buses of four with 45 degree corners, the way a router leaves them
    z = t+.0012
    def run(x0, y0, x1, y1, w=.0085):
        L = math.hypot(x1-x0, y1-y0); o.append(box(((x0+x1)/2, (y0+y1)/2, z), (L+w, w, .0024), M['gold'], rot=(0, 0, math.atan2(y1-y0, x1-x0))))
    for i in range(17):
        x0, y0 = random.uniform(-1.45, .9), random.uniform(-.62, .6); a, b = random.uniform(.12, .4), random.uniform(.12, .5); d = random.choice([-1, 1])*random.uniform(.08, .22)
        for k in range(random.choice([2, 3, 4, 4])):
            y = y0+k*.022; sh = k*.022*(-1 if d > 0 else 1)*.41; x1 = x0+a+sh; x2, y2 = min(1.5, x1+abs(d)), max(-.72, min(.72, y+d)); x3 = min(1.52, x2+b)
            run(x0, y, x1, y); run(x1, y, x2, y2); run(x2, y2, x3, y2); C(x0, y, .0015, .013, .003, 'gold', 0, 12); C(x3, y2, .0015, .013, .003, 'gold', 0, 12)
    B(0, .745, .9, .05, .05, 'chip', .004)
    for i in range(18): B(-.4+i*.047, .745, .012, .012, .085, 'gold', 0)
    return o
def tray():
    b = box((0, 0, T/2-.02), (3.40, 1.76, T-.04), M['body'], .03, seg=4); c = box((0, 0, T/2+.02), (3.28, 1.64, T-.04)); cut(b, c); b.modifiers.move(1, 0); o = [b]
    # seven sockets, left to right as you look at the back: two 6.35, two DIN, three 3.5
    for i, k in enumerate('JJDDjjj'):
        x = 1.32-i*.40
        o += din(x, .15) if k == 'D' else jack(x, .082 if k == 'J' else .056, .15)
    # USB-C: a rolled steel shell with a tongue in the middle of the opening
    shell = box((-1.5, .882, .15), (.092, .012, .034), M['metal'], .0155, seg=5); mouth = box((-1.5, .892, .15), (.083, .02, .025), None, .0122, seg=5); cut(shell, mouth); shell.modifiers.move(1, 0); shell.modifiers.move(0, 1)
    o += [shell, box((-1.5, .8835, .15), (.084, .003, .026), M['hole'], .0125, seg=5), box((-1.5, .8855, .15), (.064, .004, .007), M['chip'], .002)]
    for x in (-1.5, 1.5):
        for y in (-.69, .69): o.append(cyl((x, y, .08), .05, .12, M['body'], .004, v=28)); o.append(cyl((x, y, .1405), .022, .001, M['hole'], 0, v=16))
    o.append(box((.95, .1, .075), (.9, .62, .09), M['steel'], .012, seg=2)); o.append(box((.95, .1, .1215), (.62, .36, .003), M['film'], .001, seg=1))
    for x in (-1.0, -.45): o.append(cyl((x, .05, .07), .19, .07, M['cap'], .02, v=48)); o.append(cyl((x, .05, .108), .09, .02, M['metal'], .004, v=32))
    for x in (-1.4, 1.4):
        for y in (-.72, .72): o.append(cyl((x, y, -.028), .09, .044, M['rubber'], .01, v=28))
    return o
def cheek():
    """Right side. The left one is the same part turned round."""
    b = box((1.795, 0, T/2), (.17, 1.9, T+.12), M['wood'], .03, seg=4); o = [b]
    for y in (-.62, .62):
        c = cyl((1.88, y, T/2), .052, .05, None, rot=(0, math.pi/2, 0), v=32); cut(b, c); b.modifiers.move(len(b.modifiers)-1, 0)
        o += screw((1.856, y, T/2), .046, (0, math.pi/2, 0))
    return o
random.seed(11)
def group(objs, name):
    dg = bpy.context.evaluated_depsgraph_get(); out = []
    for o in objs:
        if o.hide_render: continue
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); me.transform(o.matrix_world); q = bpy.data.objects.new('p', me); bpy.context.collection.objects.link(q); out.append(q)
    for o in objs: bpy.data.objects.remove(o)
    bpy.ops.object.select_all(action='DESELECT')
    for q in out: q.select_set(True)
    bpy.context.view_layer.objects.active = out[0]
    if len(out) > 1: bpy.ops.object.join()
    r = bpy.context.object; r.name = name; return r
P = {n: group(f(), n) for n, f in dict(knob=small, dial=dial, key=key, panel=panel, board=board, tray=tray, cheek=cheek).items()}
for o in list(bpy.data.objects):
    if o not in P.values(): bpy.data.objects.remove(o)

# export before the scene is dressed for baking
for o in P.values(): o.data.transform(Matrix.Scale(.1, 4))
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=OUT + '/raw.glb', use_selection=True, export_apply=False, export_texcoords=False)
print('faces', {n: len(o.data.polygons) for n, o in P.items()}, os.path.getsize(OUT + '/raw.glb')//1024, 'kB')
for o in P.values(): o.data.transform(Matrix.Scale(10, 4))
# the shapes alone take seconds; occlusion only has to be baked again when large parts move
if 'shapes' in sys.argv: sys.exit()

# a whole instrument for the .blend and for the occlusion
def at(src, x, y, z, turn=0):
    o = bpy.data.objects.new(src.name + '.i', src.data); bpy.context.collection.objects.link(o); o.location = (x, y, z); o.rotation_euler.z = turn; return o
tops = [at(P['dial'] if q['r'] > 20 else P['knob'], X(q['x']), Y(q['y']), TOP, -math.radians(q['a'])) for q in D['K']] + [at(P['key'], X(t['x']), Y(t['y']), TOP) for t in D['S']]
second = at(P['cheek'], 0, 0, 0, math.pi); P['board'].location.z = .17
for n in ('knob', 'dial', 'key'): P[n].hide_render = True; P[n].hide_viewport = True
S = bpy.context.scene; prf = bpy.context.preferences.addons['cycles'].preferences; prf.compute_device_type = 'METAL'; prf.get_devices()
for d in prf.devices: d.use = d.type == 'METAL'
S.cycles.device = 'GPU'; S.render.bake.margin = 0
def ao(name, z, w, d, px, reach, hide=()):
    """Occlusion seen by a flat face, baked on a stand-in plane, so the site can project it from above."""
    for o in hide: o.hide_render = True
    S.world.light_settings.distance = reach
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0, z)); p = bpy.context.object; p.scale = (w, d, 1); m = mat(name); p.data.materials.append(m)
    im = bpy.data.images.new(name, px, round(px*d/w)); im.colorspace_settings.name = 'Non-Color'; n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = im; m.node_tree.nodes.active = n
    bpy.ops.object.select_all(action='DESELECT'); p.select_set(True); bpy.context.view_layer.objects.active = p; bpy.ops.object.bake(type='AO')
    v = list(im.pixels); W, H = im.size
    with open(f'{OUT}/{name}.pgm', 'wb') as f: f.write(b'P5 %d %d 255\n' % (W, H)); f.write(bytes(min(255, max(0, round(v[((H-1-y)*W+x)*4]*255))) for y in range(H) for x in range(W)))
    bpy.data.objects.remove(p); bpy.data.images.remove(im)
    for o in hide: o.hide_render = False
ao('ao-panel', TOP+.002, 3.4, 1.76, 1024, .22, [P['panel'], P['board'], P['tray'], P['cheek'], second])
ao('ao-floor', -.049, 6, 4.4, 768, 1.1)
ao('ao-board', .17+.0135, 3.2, 1.6, 1024, .16, [P['panel'], P['tray'], *tops])
box((0, 0, -.06), (30, 30, .02), mat('floor', '#efefec', .6)); sky((.96, .98, 1), .55); area((-4.5, 3.2, 5.2), (0, 0, 0), 2.4, 520, '#fff6ea'); area((4.5, -2, 4.5), (0, 0, 0), 5, 150, '#eaf1ff'); cam((-2.2, -4.6, 3.4), (0, 0, .1), 50)
bpy.ops.wm.save_as_mainfile(filepath=HERE + '/d1-real.blend', compress=True, relative_remap=True)
print('BAKED')
