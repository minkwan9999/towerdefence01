import bpy,sys,math,random
from mathutils import Vector
a=sys.argv[sys.argv.index('--')+1:]; shape=a[0]; pct=int(a[1]); out=a[2]
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; random.seed(7)
def mat(n,c,r=.6,m=0,e=0):
    k=bpy.data.materials.new(n); k.use_nodes=True; b=next(x for x in k.node_tree.nodes if x.type=='BSDF_PRINCIPLED')
    h=lambda v:((v+.055)/1.055)**2.4 if v>.04045 else v/12.92
    col=tuple(h(int(c[i:i+2],16)/255) for i in (1,3,5))+(1,)
    b.inputs['Base Color'].default_value=col; b.inputs['Roughness'].default_value=r; b.inputs['Metallic'].default_value=m
    if e: b.inputs['Emission Color'].default_value=col; b.inputs['Emission Strength'].default_value=e
    return k
M=dict(wood=mat('w','#a8622b'),woodd=mat('wd','#6e3b18'),gold=mat('g','#ffc02e',.28,.7),red=mat('r','#f0263c',.25),band=mat('b','#ff5a4a',.4),leather=mat('l','#5a2c17'),
 road=mat('ro','#e2b878'),grass=mat('gr','#5fae4a'),r1=mat('r1','#d9713a'),r2=mat('r2','#c2552e'),r3=mat('r3','#e98f4c'),r4=mat('r4','#a8432a'),
 black=mat('bk','#1b1b24',.25,.3),dark=mat('dk','#0c0c12',.5),glass=mat('gl','#39405a',.08,.4),eye=mat('ey','#ffe23d',.3,0,5),eyer=mat('er','#ff2412',.3,0,1.5),chrome=mat('ch','#c9ced8',.2,.8),white=mat('wh','#fff6e0',.4),
 tyre=mat('ty','#101014',.8),spark=mat('sp','#fff1a0',.3,0,14),f1=mat('f1','#ff9a1f',.5,0,3.2),f2=mat('f2','#ffdf4a',.5,0,5),f3=mat('f3','#ff4a1c',.5,0,2),smoke=mat('sm','#4a3b42',.9),leaf=mat('lf','#2f8a4a'),leaf2=mat('lf2','#4aa851'),purple=mat('pu','#7b3ff2',.3,0,1.2))
def put(o,m,sm=False,bev=0,par=None):
    o.data.materials.append(M[m])
    if bev: x=o.modifiers.new('b','BEVEL'); x.width=bev; x.segments=2
    if sm:
        for p in o.data.polygons: p.use_smooth=True
    if par: o.parent=par
    return o
def box(p,s,m,bev=.04,rot=(0,0,0),par=None):
    bpy.ops.mesh.primitive_cube_add(size=1,location=p,rotation=rot); o=bpy.context.object; o.scale=s; bpy.ops.object.transform_apply(location=False,rotation=False,scale=True); return put(o,m,bev=bev,par=par)
def cyl(p,q,r,m,r2=None,v=14,par=None,bev=0):
    p,q=Vector(p),Vector(q); d=q-p; bpy.ops.mesh.primitive_cone_add(vertices=v,radius1=r,radius2=r if r2 is None else r2,depth=d.length,location=(p+q)/2,rotation=d.to_track_quat('Z','Y').to_euler()); return put(bpy.context.object,m,sm=False,par=par,bev=bev)
def ico(p,r,m,sub=2,par=None,sm=False,sc_=(1,1,1)):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub,radius=r,location=p); o=bpy.context.object; o.scale=sc_; return put(o,m,sm=sm,par=par)
# ground, road
box((0,40,-.6),(200,200,1),'grass',0)
def rx(y): return 0 if y<9 else 5.5*(1-math.cos((y-9)/22*1.5))
ys=[-14+i*1.2 for i in range(62)]
v=[];f=[]
for i,y in enumerate(ys):
    w=3.5+random.uniform(-.12,.12); v+=[(rx(y)-w,y,-.07),(rx(y)+w,y,-.07)]
    if i: f.append((2*i-2,2*i-1,2*i+1,2*i))
me=bpy.data.meshes.new('road'); me.from_pydata(v,[],f); o=bpy.data.objects.new('road',me); sc.collection.objects.link(o); o.data.materials.append(M['road'])
# canyon walls
def rock(x,y,w,h):
    z=0; k=random.randint(3,5)
    for i in range(k):
        hh=h/k; s=w*(1-.13*i)*random.uniform(.92,1.08); n=random.randint(6,9)
        bpy.ops.mesh.primitive_cone_add(vertices=n,radius1=s,radius2=s*random.uniform(.84,.95),depth=hh,location=(x+random.uniform(-.2,.2)*w,y+random.uniform(-.2,.2)*w,z+hh/2-.1),rotation=(0,0,random.uniform(0,3))); put(bpy.context.object,['r2','r3','r1','r4','r3'][i%5]); z+=hh
for y in range(1,62,4):
    for s in (-1,1):
        rock(rx(y)+s*(7.6+random.uniform(0,1.2)),y,random.uniform(2.5,3.3),random.uniform(3.2,6)+y*.07)
        rock(rx(y)+s*(13+random.uniform(0,2)),y+2,random.uniform(3.8,5),random.uniform(6,10)+y*.1)
def tree(x,y,s):
    cyl((x,y,0),(x,y,.6*s),.12*s,'woodd',v=7)
    for i in range(3): cyl((x,y,(.45+i*.5)*s),(x,y,(1.25+i*.5)*s),(.7-.16*i)*s,'leaf' if i%2 else 'leaf2',0,7)
for x,y,s in [(-4.6,3,1),(4.7,4.5,1.1),(-4.7,9,1.2),(5,11,1),(-4.4,15,1.2),(-5,0,1.1),(5.2,0.5,1)]: tree(x,y,s)
for _ in range(26):
    y=random.uniform(-2,30); s=random.choice((-1,1)); ico((rx(y)+s*random.uniform(3.7,4.6),y,.05),random.uniform(.12,.34),random.choice(('r1','r2','r3')),1)
# cars
def car(p,s,rot=0,boss=False,tilt=(0,0)):
    bpy.ops.object.empty_add(location=p); e=bpy.context.object
    B=lambda q,z,m,b=.05,r=(0,0,0):box(q,z,m,b,r,e)
    B((0,0,.62),(1.75,3.1,.6),'black',.14); B((0,-1.15,.98),(1.6,.9,.2),'black',.08,(.1,0,0)); B((0,.35,1.22),(1.42,1.6,.66),'black',.16); B((0,-.47,1.25),(1.2,.08,.42),'glass',.03,(-.32,0,0))
    for sx in (-1,1):
        B((sx*.72,.35,1.25),(.05,1.15,.36),'glass',.02)
        for sy in (-1,1): cyl((sx*.72,sy*.98,.42),(sx*1.0,sy*.98,.42),.42,'tyre',par=e,bev=.05); cyl((sx*.99,sy*.98,.42),(sx*1.04,sy*.98,.42),.2,'eyer' if boss else 'chrome',par=e)
        # angry eyes: headlight + slanted brow
        cyl((sx*.5,-1.5,.78),(sx*.5,-1.62,.78),.25,'eyer' if boss else 'eye',par=e); B((sx*.47,-1.63,.97),(.68,.16,.16),'dark',.03,(0,sx*-.42,0))
    B((0,-1.57,.42),(1.35,.12,.3),'dark',.03)
    for i in range(6): cyl((-.52+i*.208,-1.66,.55),(-.52+i*.208,-1.66,.33),.1,'white',0,4,e)
    if boss:
        for i in range(3):
            for sx in (-1,1): cyl((sx*.55,-.1+i*.45,1.5),(sx*.85,-.1+i*.5,2.1),.14,'gold',0,6,e)
        B((0,-1.78,.24),(2.0,.2,.22),'gold',.06)
        cyl((0,.2,1.5),(0,.2,1.85),.42,'dark',par=e,bev=.05); cyl((0,.1,1.72),(0,-1.25,1.85),.17,'black',par=e); cyl((0,-1.2,1.845),(0,-1.42,1.865),.24,'gold',par=e); cyl((0,-1.41,1.865),(0,-1.44,1.867),.165,'dark',par=e)
    e.location.z-=.07; e.scale=(s,)*3; e.rotation_euler=(tilt[0],tilt[1],rot); return e
car((-.35 if shape!='port' else .1,6.0,0),1.5,.02 if shape!='port' else 0,True)
for x,y,s,r in [(-2.3,10.6,.95,.1),(2.3,9.6,.95,-.04),(.1,12.6,1,-.1),(-1.9,14.6,.95,-.1),(2.6,15.4,.95,-.25),(.8,18,1,-.3),(4.3,20,1,-.4),(1.9,22.6,1,-.45)]: car((x,y,0),s,r)
car((-3.1,7.6,2.7),.85,.7,False,(-.6,.75))
# explosion under the thrown car
bx=Vector((-3.3,8.4,.7))
for i in range(26):
    d=Vector((random.gauss(0,1),random.gauss(0,.6),abs(random.gauss(0,.9)))); r=random.uniform(.25,.6)
    ico(bx+d*.62,r*(1.1-min(.5,d.length*.2)),random.choice(('f1','f2','f3','f1')),2)
for i in range(8): ico(bx+Vector((random.uniform(-1.4,1.4),random.uniform(.6,1.4),random.uniform(.9,2.4))),random.uniform(.25,.5),'smoke',2)
for i in range(22):
    d=Vector((random.gauss(0,1),random.gauss(0,1)-.4,abs(random.gauss(0,1))+.3)); ico(bx+d*1.5,random.uniform(.04,.1),random.choice(('f2','f1','dark')),1)
# slingshot
X,Y=(2.05,.1) if shape!='port' else (.25,-.3)
def P(x,y,z): return (X+x,Y+y,z)
cyl(P(0,0,-.2),P(0,0,1.35),.24,'wood',.21,10,bev=.03)
for s in (-1,1):
    pts=[(0,0,1.25),(s*.5,0,1.62),(s*.92,0,2.1),(s*1.05,0,2.95)]
    for i in range(3): cyl(P(*pts[i]),P(*pts[i+1]),.21-.02*i,'wood',.19-.02*i,10); ico(P(*pts[i+1]),.19-.02*i if i<2 else .001,'wood',2)
    cyl(P(s*1.02,0,2.62),P(s*1.045,0,2.86),.235,'gold',bev=.03); ico(P(s*1.055,0,3.02),.2,'red',3,sm=True); cyl(P(s*.62,0,1.72),P(s*.75,0,1.88),.23,'gold',bev=.02)
    q=(s*.27,-1.65,1.93); cyl(P(s*1.04,-.1,2.74),P(*q),.075,'band',.095,10)
cyl(P(0,0,.95),P(0,0,1.2),.27,'gold',bev=.03); cyl(P(0,0,.1),P(0,0,.35),.29,'gold',bev=.03)
for i in range(7):
    t=i/7*6.283; ico(P(.5*math.cos(t),.42*math.sin(t),.02),.24,'r3' if i%2 else 'r2',1)
box(P(0,-1.72,1.92),(.62,.12,.42),'leather',.06)
ico(P(0,-1.5,2.0),.36,'red',4,sm=True); cyl(P(0,-1.5,2.33),P(0,-1.5,2.45),.12,'gold'); cyl(P(0,-1.5,2.42),P(.12,-1.5,2.62),.035,'white')
sp=P(.14,-1.5,2.68); ico(sp,.075,'spark',2)
for i in range(8): t=i/8*6.283; cyl(sp,(sp[0]+.2*math.cos(t),sp[1],sp[2]+.2*math.sin(t)),.03,'spark',0,5)
# light, sky
L=bpy.data.lights.new('sun','SUN'); L.energy=4.2; L.angle=.06; L.color=(1,.9,.74); lo=bpy.data.objects.new('sun',L); lo.rotation_euler=(.85,.15,-.75); sc.collection.objects.link(lo)
for p,c,e,s in [((-2.7,6.8,1.6),(1,.5,.15),500,1.2),((X,-3.4,4.2),(1,.86,.65),110,1.5),((.4,3.2,2.2),(1,.35,.2),70,1)]:
    l=bpy.data.lights.new('p','AREA'); l.energy=e; l.color=c; l.size=s; q=bpy.data.objects.new('p',l); q.location=p; q.rotation_euler=(Vector((.3,6.4,1))-Vector(p)).to_track_quat('-Z','Y').to_euler(); sc.collection.objects.link(q)
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; nt=w.node_tree; bg=next(n for n in nt.nodes if n.type=='BACKGROUND')
tc=nt.nodes.new('ShaderNodeTexCoord'); se=nt.nodes.new('ShaderNodeSeparateXYZ'); cr=nt.nodes.new('ShaderNodeValToRGB'); nt.links.new(tc.outputs['Generated'],se.inputs[0]); nt.links.new(se.outputs['Z'],cr.inputs[0]); nt.links.new(cr.outputs[0],bg.inputs[0])
cr.color_ramp.elements[0].color=(1,.62,.27,1); cr.color_ramp.elements[1].position=.5; cr.color_ramp.elements[1].color=(.02,.22,.62,1); m=cr.color_ramp.elements.new(.1); m.color=(1,.80,.50,1); m=cr.color_ramp.elements.new(.24); m.color=(.16,.55,.85,1); bg.inputs[1].default_value=.85
# camera
cam=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cam); sc.collection.objects.link(co); sc.camera=co
R={'land':(1920,1080,(-.55,-6.6,2.6),(.2,3.4,2.5),29),'port':(800,1200,(.05,-8.6,4.7),(.12,3.2,2.55),53),'sq':(800,800,(-.1,-7.4,2.9),(.35,3.4,2.75),38)}[shape]
sc.render.resolution_x,sc.render.resolution_y=R[0],R[1]; sc.render.resolution_percentage=pct
co.location=R[2]; co.rotation_euler=(Vector(R[3])-Vector(R[2])).to_track_quat('-Z','Y').to_euler(); cam.lens=R[4]; cam.dof.use_dof=False
sc.render.engine='CYCLES'
try:
    pr=bpy.context.preferences.addons['cycles'].preferences
    for t in ('OPTIX','CUDA'):
        try: pr.compute_device_type=t; pr.get_devices(); break
        except TypeError: pass
    for d in pr.devices: d.use=True
    sc.cycles.device='GPU'
except Exception as x: print('cpu',x)
sc.cycles.samples=40 if pct<100 else 96; sc.cycles.use_denoising=True; sc.view_settings.view_transform='Standard'
sc.render.filepath=out; sc.render.image_settings.file_format='PNG'; bpy.ops.render.render(write_still=True)
