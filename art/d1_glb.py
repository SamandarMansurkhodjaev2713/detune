"""D-1 for real time: every knob and key is its own node, the rest is grouped by layer and material.
1 unit = 100 mm in the script, exported in metres.  blender -b -P d1_glb.py"""
import bpy, os, sys, json, math, random, time
from mathutils import Vector, Matrix
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from bl import *
D = json.load(open(HERE + '/d1.json'))
s = 1/100.; T = .30; X = lambda x: (x-170)*s; Y = lambda y: (88-y)*s
t0 = time.time()
reset(1500, 900, 48, exposure=.35)
def mats():
    g={};g['body']=mat('body','#e4e0d6',.42,bump=.06,bscale=900,rvar=.06);g['dark']=mat('knob','#121212',.38,bump=.05,bscale=1500);g['red']=mat('red','#e8351b',.36,bump=.04,bscale=1200)
    g['metal']=mat('metal','#c9c7c2',.24,1.);g['white']=mat('w','#f3efe6',.4);g['rubber']=mat('rub','#1b1b1b',.75);g['side']=mat('side',vscale=26,stretch=(1,.12,5),bump=.12,bscale=120,color='#5a3823',color2='#331d10',rough=.45)
    g['pcbk']=mat('pcbk','#17181a',.34,coat=.5);g['pcbr']=mat('pcbr','#d2280f',.34,coat=.5);g['gold']=mat('gold','#d9a43c',.26,1.);g['chip']=mat('chip','#1a1a1c',.5);g['cap']=mat('cap','#23262c',.35,coat=.4);g['film']=mat('film','#f1ede2',.4);g['steel']=mat('steel','#8b8d90',.35,1.)
    p=mat('panel',rough=.46,img=HERE+'/panel.png');n=p.node_tree;tx=[q for q in n.nodes if q.type=='TEX_IMAGE'][0];tc=[q for q in n.nodes if q.type=='TEX_COORD'][0];n.links.new(tc.outputs['Generated'],tx.inputs[0]);tx.extension='EXTEND';g['panel']=p;return g
def knobs(g):
    o=[];z=T-.018
    for q in D['K']:
        r=q['r']*s;big=q['r']>20;h=.16 if big else .17;m=g['red'] if q['n']=='DETUNE' else g['dark']
        if big:pr=[(0,h),(r*.80,h),(r*.86,h-.008),(r*.93,h-.04),(r*.965,.03),(r*.985,.012),(r*.985,0),(0,0)]
        else:pr=[(0,h),(r*.72,h),(r*.78,h-.01),(r*.82,h-.03),(r*.9,.05),(r*1.02,.035),(r*1.04,.0),(0,0)]
        o.append(lathe(pr,m,(X(q['x']),Y(q['y']),z),72));a=math.radians(90-q['a']);L=r*(.62 if big else .7);c=r*(.56 if big else .42)
        o.append(box((X(q['x'])+c*math.cos(a),Y(q['y'])+c*math.sin(a),z+h+.001),(L,.022 if big else .016,.006),g['white'],.002,rot=(0,0,a)))
        if big:
            for i in range(72):
                b=2*math.pi*i/72;o.append(box((X(q['x'])+r*.955*math.cos(b),Y(q['y'])+r*.955*math.sin(b),z+.055),(.016,.012,.085),m,.003,rot=(0,math.radians(-12),b),seg=1))
    return o
def buttons(g):
    on={0,3,6,8,11,14};return [box((X(t['x']),Y(t['y']),T-.018+.022),(.145,.145,.05),g['red'] if i in on else g['white'],.018) for i,t in enumerate(D['S'])]
def panel(g):
    p=box((0,0,T-.036),(3.36,1.735,.036),g['panel']);cs=[]
    for q in D['K']:cs.append(cyl((X(q['x']),Y(q['y']),T-.036),.034 if q['r']<20 else .05,.2,None,v=32))
    for t in D['S']:cs.append(box((X(t['x']),Y(t['y']),T-.036),(.152,.152,.2)))
    bpy.ops.object.select_all(action='DESELECT')
    for c in cs:c.select_set(True)
    bpy.context.view_layer.objects.active=cs[0];bpy.ops.object.join();c=cs[0];cut(p,c);return [p]
def board(g,col):
    random.seed(7);z=.17;o=[box((0,0,z),(3.16,1.54,.022),g['pcbr' if col=='red' else 'pcbk'],.004)];t=z+.011
    def B(x,y,w,d,h,m,r=.006,rot=0):o.append(box((x,y,t+h/2),(w,d,h),g[m],r,rot=(0,0,rot)))
    for x in(-1.5,1.5):
        for y in(-.69,.69):o.append(cyl((x,y,t+.012),.045,.024,g['steel'],.004,v=24));o.append(cyl((x,y,t+.03),.02,.03,g['chip'],0,v=6))
    # potentiometers where the knobs are: shafts reach up through the panel
    for q in D['K']:
        x,y=X(q['x']),Y(q['y']);r=.075 if q['r']<20 else .17
        o.append(cyl((x,y,t+.022),r,.044,g['steel'],.008));o.append(cyl((x,y,t+.075),r*.38,.07,g['metal'],.004));B(x,y-r-.03,r*1.3,.05,.03,'gold',.002)
    for q in D['S']:B(X(q['x']),Y(q['y']),.13,.13,.04,'chip');o.append(cyl((X(q['x']),Y(q['y']),t+.05),.035,.03,g['film'],.003,v=24))
    # chips, legs, film caps, resistors
    def dip(x,y,n,rot=0):
        w=n*.045+.03;B(x,y,w if not rot else .12,.12 if not rot else w,.045,'chip')
        for i in range(n):
            for k in(-1,1):
                e=(i-(n-1)/2)*.045
                if rot:o.append(box((x+k*.075,y+e,t+.012),(.03,.016,.024),g['metal']))
                else:o.append(box((x+e,y+k*.075,t+.012),(.016,.03,.024),g['metal']))
    dip(-1.12,.18,8);dip(-.62,.18,8);dip(.62,.2,10);dip(1.2,.2,8);dip(-.62,-.36,7);dip(.5,-.36,7);dip(1.18,-.36,8);dip(-1.2,-.36,7)
    for x,y in((-.26,.66),(-.12,.66),(.05,.66),(.62,-.18),(.36,.66)):o.append(cyl((x,y,t+.038),.05,.076,g["cap"],.008));o.append(cyl((x,y,t+.077),.036,.004,g['metal'],0))
    for x in(-1.36,-.95,.9,1.02,.16):B(x,.66,.055,.13,.09,'film')
    for i in range(46):
        x,y=random.uniform(-1.45,1.45),random.choice([.02,-.02,.06,-.3,-.24,.34,.3])+random.uniform(-.01,.01)
        if abs(x+.2)<.24:continue
        B(x,y,.05,.02,.016,'gold' if i%4 else 'film',.002,rot=0 if i%2 else math.pi/2)
    # copper
    for i in range(38):
        x,y=random.uniform(-1.45,1.2),random.uniform(-.7,.7);w=random.uniform(.15,.5);o.append(box((x+w/2,y,t+.001),(w,.009,.003),g['gold']));d=random.uniform(-.25,.25);yy=max(-.72,min(.72,y+d));o.append(box((x+w,(y+yy)/2,t+.001),(.009,abs(yy-y)+.009,.003),g['gold']))
    o.append(box((0,.745,t+.02),(.9,.05,.05),g['chip'],.004))
    for i in range(18):o.append(box((-.4+i*.047,.745,t+.055),(.012,.012,.05),g['gold']))
    return o
def tray(g):
    b=box((0,0,T/2-.02),(3.40,1.76,T-.04),g['body'],.03);c=box((0,0,T/2+.02),(3.28,1.64,T-.04));cut(b,c);b.modifiers.move(1,0);o=[b]
    for i in range(7):x=-1.4+i*.36;o+=[cyl((x,.885,.13),.052,.03,g['metal'],.004,rot=(math.pi/2,0,0))]
    for x in(-1.5,1.5):
        for y in(-.69,.69):o.append(cyl((x,y,.08),.05,.12,g['body'],.004,v=32))
    o.append(box((.95,.1,.075),(.9,.62,.09),g['steel'],.012));o.append(box((.95,.1,.123),(.62,.36,.006),g['film'],.002))
    for x in(-1.0,-.45):o.append(cyl((x,.05,.07),.19,.07,g['cap'],.02));o.append(cyl((x,.05,.108),.09,.02,g['metal'],.004))
    for x in(-1.4,1.4):
        for y in(-.72,.72):o.append(cyl((x,y,-.03),.09,.04,g['rubber'],.01))
    return o
def cheek(g,sx):return [box((sx*1.79,0,T/2),(.17,1.9,T+.12),g['side'],.035)]

def clean(m):
    """glTF carries flat factors: drop the procedural noise, the site adds its own grain."""
    n = m.node_tree; p = n.nodes['Principled BSDF']
    keep = m.name.startswith('panel')
    for l in list(n.links):
        if l.to_node == p and not (keep and l.to_socket.name == 'Base Color'): n.links.remove(l)

def group(objs, name, origin=(0, 0, 0)):
    """Apply modifiers and join by layer; the origin is where the part turns or lifts."""
    dg = bpy.context.evaluated_depsgraph_get(); out = []
    for o in objs:
        if o.hide_render: continue
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); me.transform(o.matrix_world)
        q = bpy.data.objects.new('p', me); bpy.context.collection.objects.link(q); out.append(q)
    for o in objs: bpy.data.objects.remove(o)
    bpy.ops.object.select_all(action='DESELECT')
    for q in out: q.select_set(True)
    bpy.context.view_layer.objects.active = out[0]
    if len(out) > 1: bpy.ops.object.join()
    r = bpy.context.object; r.name = name; r.data.transform(Matrix.Translation(-Vector(origin))); r.location = origin
    return r

g = mats(); parts = []
def knob_sets():
    allk = knobs(g); it = iter(allk)
    for q in D['K']:
        n = 2 + (72 if q['r'] > 20 else 0); objs = [next(it) for _ in range(n)]
        parts.append(group(objs, 'knob_' + q['n'] + ('' if q['n'] not in seen else '_B'), (X(q['x']), Y(q['y']), T-.018))); seen.add(q['n'])
seen = set(); knob_sets()
# step keys share one material pair, lit from the site
for i, o in enumerate(buttons(g)): parts.append(group([o], 'step_%02d' % i, (X(D['S'][i]['x']), Y(D['S'][i]['y']), T-.018)))
p = panel(g)
# screws hold the panel down, one per corner
for x in (-1.6, 1.6):
    for y in (-.80, .80): p.append(cyl((x, y, T+.004), .035, .012, g['steel'], .004, v=24)); p.append(cyl((x, y, T+.0105), .016, .002, g['chip'], 0, v=6))
pn = group(p, 'panel'); parts.append(pn)
uv = pn.data.uv_layers.active or pn.data.uv_layers.new(name='UVMap')
for l in pn.data.loops:
    c = pn.data.vertices[l.vertex_index].co; uv.data[l.index].uv = ((c.x+1.68)/3.36, (c.y+.8675)/1.735)
parts += [group(board(g, 'black'), 'boardA'), group(board(g, 'red'), 'boardB'), group(tray(g), 'tray'), group(cheek(g, -1), 'cheekL'), group(cheek(g, 1), 'cheekR')]
for o in list(bpy.data.objects):
    if o not in parts: bpy.data.objects.remove(o)
def light():
    sky((.96, .98, 1), .55); area((-4.5, 3.2, 5.2), (0, 0, 0), 2.4, 520, '#fff6ea'); area((4.5, -2, 4.5), (0, 0, 0), 5, 150, '#eaf1ff'); area((-1, -5, 2.6), (0, 0, .2), 4, 70, sy=1.)
light(); f = box((0, 0, -.06), (30, 30, .02), mat('fl', '#efefec', .6)); cam((-2.2, -4.6, 3.4), (0, 0, .1), 50)
lift = dict(boardB=.35, boardA=.8, panel=1.35)
if 'open' in sys.argv:
    for o in parts:
        o.location.z += next((v for k, v in lift.items() if o.name.startswith(k)), 1.75 if o.name[:4] in ('knob', 'step') else 0)
        if o.name.startswith('cheek'): o.location.x *= 1; o.location.x += -.5 if o.name.endswith('L') else .5
    cam((-3.4, -6.0, 4.4), (0, 0, .75), 50)
prf = bpy.context.preferences.addons['cycles'].preferences; prf.compute_device_type = 'METAL'; prf.get_devices()
for d in prf.devices: d.use = d.type == 'METAL'
S = bpy.context.scene; S.cycles.device = 'GPU'; S.render.image_settings.file_format = 'JPEG'; S.render.filepath = HERE + ('/look-open.jpg' if 'open' in sys.argv else '/look.jpg'); bpy.ops.render.render(write_still=True)
if 'open' not in sys.argv:
    bpy.ops.wm.save_as_mainfile(filepath=HERE + '/d1.blend')
    bpy.data.objects.remove(f)
    for m in bpy.data.materials: clean(m)
    for o in parts: o.data.transform(Matrix.Scale(.1, 4)); o.location *= .1
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=HERE + '/d1.glb', use_selection=True, export_image_format='WEBP', export_apply=False)
    print('GLB', os.path.getsize(HERE + '/d1.glb')//1024, 'kB', sum(len(o.data.polygons) for o in parts), 'faces')
print('DONE', round(time.time()-t0, 1))
