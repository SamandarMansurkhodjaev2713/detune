"""Shared Blender helpers. Units: metres unless a scene says otherwise."""
import bpy,math,os
from mathutils import Vector
def reset(w=1600,h=1000,spp=96,exposure=0.0,look='AgX - Medium High Contrast',view='AgX',transparent=False):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene;s.render.engine='CYCLES';s.cycles.device='CPU';s.cycles.samples=spp;s.cycles.use_adaptive_sampling=True;s.cycles.adaptive_threshold=.02
    try:s.cycles.use_denoising=True;s.cycles.denoiser='OPENIMAGEDENOISE'
    except Exception as e:print('denoise',e)
    s.cycles.max_bounces=6;s.cycles.diffuse_bounces=3;s.cycles.glossy_bounces=3;s.cycles.caustics_reflective=False;s.cycles.caustics_refractive=False
    s.render.resolution_x=w;s.render.resolution_y=h;s.render.film_transparent=transparent
    s.view_settings.view_transform=view
    try:s.view_settings.look=look
    except Exception:pass
    s.view_settings.exposure=exposure
    s.world=bpy.data.worlds.new('w');s.world.use_nodes=True
    return s
def sky(color=(1,1,1),strength=.3):
    b=bpy.context.scene.world.node_tree.nodes['Background'];b.inputs[0].default_value=(*color,1);b.inputs[1].default_value=strength
def hexc(h):
    h=h.lstrip('#');c=[int(h[i:i+2],16)/255 for i in(0,2,4)];return tuple(x/12.92 if x<=.04045 else((x+.055)/1.055)**2.4 for x in c)
def mat(name,color='#888888',rough=.5,metal=0.,bump=0.,bscale=200.,var=0.,vscale=8.,coat=0.,emit=None,estr=0.,trans=0.,ior=1.45,img=None,rvar=0.,sheen=0.,stretch=(1,1,1),color2=None):
    m=bpy.data.materials.new(name);m.use_nodes=True;n=m.node_tree.nodes;l=m.node_tree.links;p=n['Principled BSDF']
    c=hexc(color) if isinstance(color,str) else color
    p.inputs['Base Color'].default_value=(*c,1);p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal;p.inputs['IOR'].default_value=ior
    if coat:p.inputs['Coat Weight'].default_value=coat;p.inputs['Coat Roughness'].default_value=.12
    if sheen:p.inputs['Sheen Weight'].default_value=sheen
    if trans:p.inputs['Transmission Weight'].default_value=trans
    if emit:p.inputs['Emission Color'].default_value=(*hexc(emit),1);p.inputs['Emission Strength'].default_value=estr
    tc=n.new('ShaderNodeTexCoord');mp=n.new('ShaderNodeMapping');mp.inputs['Scale'].default_value=stretch;l.new(tc.outputs['Object'],mp.inputs[0])
    if var or color2:
        t=n.new('ShaderNodeTexNoise');t.inputs['Scale'].default_value=vscale;t.inputs['Detail'].default_value=8;t.inputs['Roughness'].default_value=.65;l.new(mp.outputs[0],t.inputs['Vector'])
        r=n.new('ShaderNodeValToRGB');r.color_ramp.elements[0].position=.3;r.color_ramp.elements[1].position=.7
        c2=hexc(color2) if color2 else tuple(min(1,x*(1+var)) for x in c);c1=c if color2 else tuple(x*(1-var) for x in c)
        r.color_ramp.elements[0].color=(*c1,1);r.color_ramp.elements[1].color=(*c2,1);l.new(t.outputs[0],r.inputs[0]);l.new(r.outputs[0],p.inputs['Base Color'])
    if rvar:
        t=n.new('ShaderNodeTexNoise');t.inputs['Scale'].default_value=vscale*2.3;t.inputs['Detail'].default_value=6;l.new(mp.outputs[0],t.inputs['Vector'])
        r=n.new('ShaderNodeMapRange');r.inputs[1].default_value=.3;r.inputs[2].default_value=.7;r.inputs[3].default_value=max(0,rough-rvar);r.inputs[4].default_value=min(1,rough+rvar);l.new(t.outputs[0],r.inputs[0]);l.new(r.outputs[0],p.inputs['Roughness'])
    if bump:
        t=n.new('ShaderNodeTexNoise');t.inputs['Scale'].default_value=bscale;t.inputs['Detail'].default_value=6;l.new(mp.outputs[0],t.inputs['Vector'])
        b=n.new('ShaderNodeBump');b.inputs['Strength'].default_value=bump;b.inputs['Distance'].default_value=1/bscale;l.new(t.outputs[0],b.inputs['Height']);l.new(b.outputs[0],p.inputs['Normal'])
    if img:
        t=n.new('ShaderNodeTexImage');t.image=bpy.data.images.load(img);l.new(tc.outputs['UV'],t.inputs[0]);l.new(t.outputs[0],p.inputs['Base Color'])
    return m
def put(o,m):
    if m:o.data.materials.append(m)
    return o
def smooth(o,angle=35):
    for p in o.data.polygons:p.use_smooth=True
    try:
        o.data.set_sharp_from_angle(angle=math.radians(angle))
    except Exception:pass
    return o
def bevel(o,r,seg=3):
    b=o.modifiers.new('b','BEVEL');b.width=r;b.segments=seg;b.limit_method='ANGLE';b.harden_normals=False;smooth(o);return o
def box(loc,size,m=None,r=0,rot=(0,0,0),seg=3):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc,rotation=rot);o=bpy.context.object;o.scale=size;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);put(o,m)
    if r:bevel(o,r,seg)
    return o
def cyl(loc,rad,h,m=None,r=0,rot=(0,0,0),v=64):
    bpy.ops.mesh.primitive_cylinder_add(radius=rad,depth=h,location=loc,rotation=rot,vertices=v);o=bpy.context.object;put(o,m)
    if r:bevel(o,r)
    else:smooth(o)
    return o
def sphere(loc,rad,m=None,scale=(1,1,1)):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=rad,location=loc,segments=48,ring_count=24);o=bpy.context.object;o.scale=scale;put(o,m);smooth(o,180);return o
def lathe(profile,m=None,loc=(0,0,0),v=96):
    """profile: [(radius,z)...] revolved round Z"""
    me=bpy.data.meshes.new('lathe');vs=[];fs=[];n=len(profile)
    for i in range(v):
        a=2*math.pi*i/v
        for r,z in profile:vs.append((r*math.cos(a),r*math.sin(a),z))
    for i in range(v):
        j=(i+1)%v
        for k in range(n-1):fs.append((i*n+k,j*n+k,j*n+k+1,i*n+k+1))
    me.from_pydata(vs,[],fs);me.update();o=bpy.data.objects.new('lathe',me);bpy.context.collection.objects.link(o);o.location=loc;put(o,m);smooth(o,50);return o
def prism(poly,z0,z1,m=None,loc=(0,0,0)):
    me=bpy.data.meshes.new('prism');n=len(poly);vs=[(x,y,z0) for x,y in poly]+[(x,y,z1) for x,y in poly]
    fs=[tuple(reversed(range(n))),tuple(range(n,2*n))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    me.from_pydata(vs,[],fs);me.update();me.validate();o=bpy.data.objects.new('prism',me);bpy.context.collection.objects.link(o);o.location=loc;put(o,m);return o
def cut(o,c):
    b=o.modifiers.new('cut','BOOLEAN');b.object=c;b.operation='DIFFERENCE';b.solver='EXACT';c.hide_render=True;c.hide_viewport=True;return o
def aim(o,target):
    o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
def area(loc,target,size,power,color='#ffffff',sy=None,spread=None):
    d=bpy.data.lights.new('a','AREA');d.energy=power;d.size=size;d.color=hexc(color)
    if sy:d.shape='RECTANGLE';d.size_y=sy
    if spread:d.spread=math.radians(spread)
    o=bpy.data.objects.new('a',d);bpy.context.collection.objects.link(o);o.location=loc;aim(o,target);return o
def sun(az,el,power,color='#ffffff',angle=.53):
    d=bpy.data.lights.new('s','SUN');d.energy=power;d.angle=math.radians(angle);d.color=hexc(color);o=bpy.data.objects.new('s',d);bpy.context.collection.objects.link(o)
    a,e=math.radians(az),math.radians(el);o.location=(math.cos(a)*math.cos(e)*10,math.sin(a)*math.cos(e)*10,math.sin(e)*10);aim(o,(0,0,0));return o
def cam(loc,target,lens=50,fstop=0,focus=None,ortho=None,shift=(0,0)):
    d=bpy.data.cameras.new('c');d.lens=lens;d.clip_start=.001;o=bpy.data.objects.new('c',d);bpy.context.collection.objects.link(o);o.location=loc;aim(o,target);bpy.context.scene.camera=o;d.shift_x,d.shift_y=shift
    if ortho:d.type='ORTHO';d.ortho_scale=ortho
    if fstop:d.dof.use_dof=True;d.dof.aperture_fstop=fstop;d.dof.focus_distance=(Vector(focus or target)-o.location).length
    return o
def shoot(path,q=84,w=None,save=None):
    s=bpy.context.scene;tmp=path.rsplit('.',1)[0]+'.tmp.png';s.render.image_settings.file_format='PNG';s.render.filepath=tmp
    if s.render.film_transparent:s.render.image_settings.color_mode='RGBA'
    if save:bpy.ops.wm.save_as_mainfile(filepath=save)
    bpy.ops.render.render(write_still=True)
    from PIL import Image
    im=Image.open(tmp)
    if w:im=im.resize((w,round(im.height*w/im.width)),Image.LANCZOS)
    im.save(path,quality=q,method=6);os.remove(tmp);print('saved',path,im.size,os.path.getsize(path)//1024,'kB',flush=True)
