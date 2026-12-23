"""Assemble the editable island and the player-height camera survey in Blender."""
import bpy, sys, json, random
from math import sin, cos, pi, tau, radians
from pathlib import Path
from mathutils import Vector
import numpy as np

sys.path.insert(0,str(Path(__file__).parent))
import surfaces
root,dest = map(Path,sys.argv[sys.argv.index('--')+1:][:2])
draft='--draft' in sys.argv
ledger=json.loads((root/'parts.json').read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
scene=bpy.context.scene
scene.name='Tidekeep'
materials=surfaces.build()
surfaces.daylight(scene)
random.seed(5841)
rand=random.uniform
cache={}
used={}
views={}
H=12.84

def zone(name):
    global col
    col=bpy.data.collections.new(name)
    scene.collection.children.link(col)

def obj(name,mesh,xyz=(0,0,0),angle=0,scale=1):
    o=bpy.data.objects.new(name,mesh)
    col.objects.link(o)
    o.location=xyz
    o.rotation_euler.z=angle
    o.scale=scale if isinstance(scale,tuple) else (scale,)*3
    return o

def module(key,x,y,z,a=0,s=1):
    used[key]=used.get(key,0)+1
    if draft and ledger[key]['source'] in ('spaces_2a','spaces_2b','world/W01','world/W02','world/W03'):return
    if key not in cache:
        mesh=bpy.data.meshes.new(key)
        with np.load(root/(key+'.npz')) as data:
            p,i,j,m,sm=[data[k] for k in ['xyz','idx','start','mat','smooth']]
        mesh.vertices.add(len(p))
        mesh.vertices.foreach_set('co',p.ravel())
        mesh.loops.add(len(i))
        mesh.loops.foreach_set('vertex_index',i)
        mesh.polygons.add(len(j))
        mesh.polygons.foreach_set('loop_start',j)
        skylight=materials[18] if key in ('V01','V04','V06','V07','V18') else materials[5]
        for mat in [*materials[:4],skylight,materials[19]]: mesh.materials.append(mat)
        mesh.polygons.foreach_set('material_index',m)
        mesh.polygons.foreach_set('use_smooth',sm)
        mesh.update(calc_edges=True)
        cache[key]=mesh
    o=obj(key,cache[key],(x,y,z),radians(a),s)
    o['library']=ledger[key]['source']
    return o

verts,faces,mats=[],[],[]
def face(points,m):
    start=len(verts)
    verts.extend(points)
    faces.append(tuple(range(start,len(verts))))
    mats.append(m)

def solid(points,polys,m):
    count=len(verts)
    verts.extend(points)
    for f in polys:
        faces.append(tuple(count+i for i in f))
        mats.append(m)

def flush(name,bevel=0):
    if not faces:return
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    for mat in materials:mesh.materials.append(mat)
    mesh.polygons.foreach_set('material_index',np.array(mats,'i'))
    mesh.update()
    o=obj(name,mesh)
    if bevel:
        b=o.modifiers.new('Rounded edges','BEVEL')
        b.width=bevel
        b.segments=2
        b.use_clamp_overlap=False
    verts.clear()
    faces.clear()
    mats.clear()
    return o

def box(x,y,z,w,d,h,m=0,a=0):
    c,t=cos(a),sin(a)
    solid([(x+u*c-v*t,y+u*t+v*c,k) for k in (z,z+h)
           for u,v in [(-w/2,-d/2),(w/2,-d/2),(w/2,d/2),(-w/2,d/2)]],
          [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],m)

def roundel(x,y,z,r,h,m=0,top=None,n=32):
    top=r if top is None else top
    solid([(x+q*cos(i*tau/n),y+q*sin(i*tau/n),k) for k,q in ((z,r),(z+h,top)) for i in range(n)],
        [tuple(reversed(range(n))),tuple(range(n,n*2))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)],m)

def flag(x,y,z,w):
    roundel(x,y,z,.018*w,2.2*w,8,n=10)
    for j in range(48):
        def point(k,h):
            u=k/48
            return (x+w*1.54*u,y+.148*w*sin(u*9),z+w*(2-.37*u+.115*sin(u*10)-h*(.67-.56*u)))
        for lo,hi,m in [(0,.7,9),(.7,.81,8),(.81,1,9)]:
            face([point(j,lo),point(j+1,lo),point(j+1,hi),point(j,hi)],m)

def spire(x,y,z,r,h):
    for a,b,u,v in [(1.07,.93,0,.058),(.93,.68,.058,.22),(.68,.35,.22,.53),(.35,.12,.53,.85),(.12,.038,.85,1)]:
        roundel(x,y,z+h*u,r*a,h*(v-u),5,r*b,48)
        roundel(x,y,z+h*u,r*a+.023,h*.008,8 if u in (0,.85) else 5,n=48)
    roundel(x,y,z+h,r*.061,r*.2,8,.048,16)
    if h>=12: flag(x,y,z+h,r*.51)

def window(x,y,z,a,r,w,h):
    # Radial position on a tower. The depth of each reveal reads even at a grazing angle.
    def piece(off,level,dist,width,height,m):
        box(x+dist*cos(a)-off*sin(a),y+dist*sin(a)+off*cos(a),z+level,width,.135,height,m,a+pi/2)
    piece(0,0,r,w,h,7)
    for side in [-1,1]:piece(side*w*.55,0,r+.055,w*.12,h,2)
    piece(0,-w*.19,r+.103,w*1.46,w*.19,2)
    piece(0,0,r+.032,w*.067,h,8)
    piece(0,h*.65,r+.037,w,w*.08,8)
    for j in range(11):
        u=j*pi/11
        t=(j+1)*pi/11
        def q(a0,d,dist):
            return (x+dist*cos(a)-w*d*cos(a0)*sin(a),y+dist*sin(a)+w*d*cos(a0)*cos(a),z+h+w*d*sin(a0))
        face([q(u,0,r+.044),q(u,.5,r+.044),q(t,.5,r+.044)],7)
        face([q(u,.49,r+.13),q(u,.69,r+.13),q(t,.69,r+.13),q(t,.49,r+.13)],2)

def tower(x,y,z,r,h,roof=0,m=4,levels=2):
    roundel(x,y,z,r,h,m,n=64)
    roundel(x,y,z,r*1.19,h*.19,6,r*1.006,64)
    for i in range(levels):
        p=z+h*(.33+i*.52/levels)
        roundel(x,y,p-.74,r+.13,.26,2,r+.03,64)
        count=max(6,int(2.1*r))
        for j in range(count):
            window(x,y,p,j*tau/count,r,min(1,r*.19),min(r*.55,h*.31/levels))
    p=z+h
    roundel(x,y,p-1.34,r,1.01,0,r+.47,64)
    roundel(x,y,p-.33,r+.56,.33,2,n=64)
    count=int(2.91*r)
    for i in range(count):
        a=tau*i/count
        for u,v,w,d,k,mat in [(-1.41,r,.39,.73,.88,0),(0,r+.12,1.13,.68,.91,4),(.91,r+.12,1.24,.79,.155,2)]:
            box(x+cos(a)*v,y+sin(a)*v,p+u,w,d,k,mat,a+pi/2)
    if roof:
        roundel(x,y,p,r*.83,r*.49,0,n=48)
        spire(x,y,p+r*.49,r*.91,roof)

def parapet(x,y,z,length,a=0):
    def segment(u,level,w,d,h,m):
        box(x+u*cos(a),y+u*sin(a),z+level,w,d,h,m,a)
    segment(0,0,length,.65,.85,0)
    segment(0,.85,length,.79,.14,2)
    n=round(length/2.04)
    for i in range(n):
        u=(i+.5)*length/n-length/2
        segment(u,.99,1.13,.61,.83,4)
        segment(u,1.82,1.21,.72,.16,2)

def platform(x,y,z,w,d,m=4):
    box(x,y,-3,w,d,z+2.56,m)
    box(x,y,z-.56,w+.31,d+.31,.28,2)
    box(x,y,z-.28,w+.23,d+.23,.28,1)

def lamp(x,y,z):
    roundel(x,y,z,.31,1.11,6,.21,12)
    for h,r,m in [(1.05,.31,2),(1.22,.19,8),(1.35,.205,16),(1.86,.266,8)]:
        roundel(x,y,z+h,r,.51 if m==16 else .16,m,n=8)
    for i in range(8):roundel(x+.205*cos(i*pi/4),y+.205*sin(i*pi/4),z+1.31,.019,.6,8,n=8)
    for k in (1.39,1.46,1.79,1.84): roundel(x,y,z+k,.218,.026,8,n=16)
    roundel(x,y,z+2.3,.059,.11,8,.019,12)
    roundel(x,y,z+2,.25,.31,5,.045,8)

def view(key,x,y,z,yaw=0,pitch=7,exposure=0):
    views[key]=dict(eye=[round(t,4) for t in (x,y,z+1.64)],yaw=yaw,pitch=pitch,ev=exposure)

zone('01 • Tidal approach')
platform(0,-97,6,12,10,6)
for i in range(3):
    module('11B',0,-85.32+13.36*i,.6,90)
for s in [-1,1]:
    for i in range(4):
        y=-92+13.36*i
        roundel(2.39*s,y,-2,1.09,8,6,.76,16)
        lamp(2.39*s,y,6)
    module('56B',s*5.75,-96,6,90)
    module('56C',s*3,-101.65,6)
    flag(s*5.24,-93.8,6,1.39)
    box(s*3.53,-92,6,2.2,.59,.98,4)
    box(s*3.53,-92,6.98,2.33,.67,.14,2)
platform(0,-43.9,6,46,15.64)
module('28C',0,-47.75,6)
for s in [-1,1]:
    tower(s*9.1,-46.2,-1,4.95,25,13 if s<0 else 0)
    tower(s*21.4,-40,-1,3.9,17,0)
    box(s*16.7,-46,5.93,8,3,7.3)
    parapet(s*16.7,-46.96,13.23,8)
    module('22A',s*16.8,-47.72,6)
    module('26B',s*12.4,-44.3,4.4)
    lamp(s*3.75,-48.6,6)
    for j in range(2):
        module('56B',s*(6.35+j*6.88),-51.41,6)
    module('33A',s*14.6,-37.9,6)
    module('09B' if s>0 else '09A',s*17,-34,6,90)
for z,w,h,m in [(19.85,12,.44,2),(20.29,12,1.36,4),(21.65,12.65,.38,2)]:
    box(0,-46.18,z,w,3.28,h,m)
parapet(0,-47.33,22.03,11.5)
flag(0,-46,22,3)
module('01C',0,-38.9,6,90)
platform(0,-37.53,6,8,3.8)
for s in [-1,1]:
    platform(s*13.2,-29.2,6,19.45,14.8)
    module('19B',s*6.15,-29.61,6,90)
    module('46B',s*13.36,-23.89,6)
    module('54A',s*10,-34.4,6)
    module('20B',s*5.05,-37.24,6)
    lamp(s*3.16,-39.67,6)
    box(s*6.15,-29.61,19.3,2.63,15.9,.42,2)
    parapet(s*6.15,-29.61,19.72,15.55,pi/2)
    module('26C',s*14.86,-23,6)
view('quay',.18,-97.25,6,0,13)
view('harbor',-2.34,-99.48,6,10,11)
view('crossing',0,-88.17,6,0,12)
view('bridge',0,-77,6,0,16)
view('tide',-.36,-59.2,6,0,18)
view('gate',0,-49.7,6,0,8)
view('steps',0,-40.9,6,0,21)
view('rise',0,-31.6,10.32,0,20)
flush('Barbican, causeway and harbour',.024)

zone('02 • The court of the winds')
platform(0,-6.59,H,45.55,31.4)
module('33B',0,-20.48,H)
for s in [-1,1]:
    tower(s*10.61,-20.19,5.93,4.1,22,10 if s>0 else 0,0)
    tower(s*21,-18.5,4,4.65,25,12)
    module('19C',s*13.9,-5.32,H,90)
    for y in [-16.95,6.32]:
        module('20C',s*14,y,H)
    box(s*17.94,-5.36,29.5,10.4,24.1,.41,2)
    for j in range(3):
        module('35B',s*18.32,-13.25+j*8,H+15.79,90,(.68,.78,.84))
        module('56B',s*22.38,-13+j*6.88,H,90)
        lamp(s*11.84,-14.5+8.61*j,H)
    parapet(s*13.6,-5.36,29.91,24,pi/2)
    module('30A',s*18.5,-17.39,H)
    module('21C',s*13.56,6.14,H)
    module('24B',s*17.8,7.5,H+6.28)
    module('54A',s*9,3.81,H,180)
    module('56C',s*4.74,-20.7,H+8.48)
    module('26A',s*7.2,7.76,H)
    module('16C',s*25.45,-6.55,H-4.68,90*s)
    tower(s*23.2,7.45,1,5.26,39,12 if s<0 else 0)
    module('23C',s*9.11,7.58,H)
    box(s*9.12,8.52,H,12.17,1.4,14.7)
    module('25C',s*9,7.63,H+6.25)
    box(s*9.0,8.59,H+14.7,12.7,2.8,.41,2)
    parapet(s*9,7.65,H+15.11,12.7)
module('45A',0,-6.2,H)
module('28B',0,7.34,H)
box(0,8.68,H+6.31,6.55,2.25,8.43,0)
module('24A',0,7.33,H+7)
box(0,8.67,H+14.74,6.77,2.8,.37,2)
for s in [-1,1]:
    lamp(s*2.88,6.58,H)
    for j in range(2):
        x=s*(7.26+j*4.3)
        roundel(x,-16.77,H,1.14,.55,4,n=24)
        roundel(x,-16.77,H+.55,1.24,.12,2,n=24)
module('V01',0,34.95,H)
module('V07',47.6,36.7,H+1.218)
module('V04',-48,35.4,H,135)
module('V18',54.6,88,H+5,-90)
module('V06',-52,87,H+7)
for x,y,w,d,z in [(0,35.75,27,55,H),(-46,36,45,56,H),(48,34.8,42,53,H+1.2),(-52,87,57,48,H+6.98),(54,88,61,54,H+4.98)]:
    box(x,y,-4,w,d,z-2.95,6)
for x,y,z,watt in [(0,13.8,H+3.1,130),(-1.46,20.5,H+3,95),(1.46,20.5,H+3,95),
                     (47.6,21.7,H+4.3,140),(-6.72,37,H+3.3,130),(6.72,37,H+3.3,130)]:
    light=bpy.data.lights.new('Lantern','POINT')
    light.color=(1,.46,.162)
    light.shadow_soft_size=.38
    light.energy=watt
    obj('Alcove lantern',light,(x,y,z))
    roundel(x,y,z-.19,.125,.38,16,n=12)
    roundel(x,y,z+.19,.162,.12,8,.045,12)
    roundel(x,y,z-.29,.055,.1,8,.16,12)
    roundel(x,y,z+.29,.014,2.5,8,n=6)
view('court',0,-18,H,0,14,.24)
view('basin',-6.93,-12.61,H,29,9,.35)
view('east',8.39,-7.59,H,-64,9)
view('gallery',-18.64,-12.38,H,32,12,.3)
view('west',-18.72,-2.85,H,72,11,.2)
view('portal',-.74,3.31,H,0,6,.32)
view('threshold',0,13.5,H,0,9,1.25)
view('oculus',0,23.24,H,0,10,1.45)
view('balcony',-4.75,30.67,H,52,-8,1.3)
view('lantern',0,40.35,H+.48,194,-2,1.35)
view('moon',47.6,21.2,H+.522,0,6,1.5)
view('ribs',-59.455,35.4,H,90,5,1.5)
view('mirror',49.48,83.36,H+10.17,19,0,.72)
view('spring',-42.24,79.01,H+7,-51,4,1.55)
view('wall',-14.045,-9.36,29.91,86,-12)
view('lookout',9.1,-42.73,24,-22,7)
view('rock',-17.12,-49.53,6,158,1)
view('grove',10.38,-31.3,6,-31,10,.39)
flush('Cistern and loggias',.026)


zone('03 • Upper citadel')
# Copper roofs and flank towers articulate the silhouette at three scales.
for s in [-1,1]:
    for j,(x,y,r,h,top) in enumerate([(31,-16,4.43,34,11),(43,-20,5.1,23,0),(57,-9,5.34,25,12),
                                (70,2,5.9,19,0),(35,5,4.25,45,19),(59,5,5,32,0),
                                (18,20,5,49,13),(27,43,4.5,47,22),(77,39,6.1,29,12),
                                (30,59,5,58,19),(80,61,4,30,0),(89,90,5.4,38,18)]):
        tower(s*x,y,-2,r,h+rand(-3,5),top,17 if j%3==1 else 4)
    for j in range(4):
        x,y=(30+j*11)*s,-20.2+j*4.8
        platform(x,y,H-2,12,23)
        module(['19A','19B','19C','K09A'][j],x,y-9,H-2,24*s,.84)
        module(['12A','12B','12C','13A'][j],x,y-14,1,24*s,.85)
    for j in range(3):
        x=(17+j*9)*s
        tower(x,64,-2,4.69,44-j*3,12)
    module('13C',s*30.8,-2,14.2,5*s)
    module('13B',s*30.8,-2,26.77,5*s)
    module('K09C',s*49.3,-1,11.6)
    module('K12B',s*47.1,-3,24.62)
    for j in range(2):
        module('21A',s*49.3,1.4,17+j*5.22)
    tower(s*9.4,59,10,5.5,44,21,0,3)
    tower(s*15.86,76,-2,6.06,65,17)
    module('29B',s*15,17.7,H+10,90)
    module('19B',s*16,31.55,H+15,90)
    module('57B',s*19,53,25)
    parapet(s*21,37,28,37,pi/2)
tower(0,72,-2,11.5,76,30,0,5)
for j in range(7):
    a=tau*j/7
    tower(11.3*cos(a),72+11.3*sin(a),36,2.18,36+5*sin(2*a),10,0)
module('60B',0,61.1,H+4.29)
platform(0,64.5,H+4.26,22,5.75)
module('39C',0,83.5,43)
module('39B',35.4,97.38,29,.0,.49)
tower(-37,56,-1,6.3,54,0)
view('crown',-35.016,50.55,53,160,-12)
tower(1,114,0,7,61,0,0,3)
view('north',2.02,120.46,61,9,-26)
tower(1,197,-2,5.5,40,0)
view('sound',1.974,192.104,38,169,6)
view('pier',0,-94.7,6,0,14)
view('keep',0,-23.37,H,0,15)
flush('Watchtowers and keep')

zone('04 • Walled garden and outworks')
# Place the other chapels on individual stepped plinths around three sides.
# Use each hall's real footprint to size the plinth and keep it above the rock.
wings=[k for k in ledger if k[0] in 'SGV' and k not in used]
for j,k in enumerate(wings):
    row=j//23
    i=j%23
    a=radians(-25+i*230/22)
    r=104+row*24
    x,y=r*cos(a),60+r*sin(a)
    z=rand(8.2,13.2)+(3-row)*3.34+sin(4*a)*2.5
    b,c=ledger[k]['bounds']
    s=(20.6+row*.91)/max(c[0]-b[0],c[1]-b[1])
    angle=a+pi/2
    u,v=(c[0]+b[0])*s*.5,(c[1]+b[1])*s*.5
    module(k,x-u*cos(angle)+v*sin(angle),y-u*sin(angle)-v*cos(angle),z,angle*180/pi,s)
    box(x,y,-3,22.8,23.3,z+3+s*.18,6,angle)
    if i%3==0:
        tower((r+10)*cos(a),60+(r+10)*sin(a),-1,3.56,z+rand(6,14),9 if i%2 else 0,4,1)
for k,(x,y,z) in zip(['W01','W02','W03'],[(-58,138,23),(0,142,29),(61,143,24)]):
    b,c=ledger[k]['bounds']
    s=55/(c[0]-b[0])
    module(k,x-s*(b[0]+c[0])/2,y-s*(b[1]+c[1])/2,z,0,s)
    span=(c[1]-b[1])*s
    platform(x,y,z+.08,55.7,span+1)
    for side in [-1,1]:
        parapet(x,y+side*span*.5,z+.08,54.5)
        parapet(x+side*27.4,y,z+.08,span,pi/2)
        for sign in [-1,1]:
            tower(x+side*26.9,y+sign*span*.48,0,3.45,z+12,9,0)
    for j in range(5):
        tower(x-23+j*11,y-4+sin(j*9.71)*24,z-1,1.76,z*.41+sin(j*7.5)*3,6,0,1)
    for j in range(4):
        module('K09B',x-19.5+j*13,y+12,z-.02,0,.84)
flush('Upper wards and retaining walls')

zone('05 • Cloisters, stairs, aqueducts and tidal baths')
# Distribute the remaining bays along two curved walks. Overhead vaults sit on stone piers.
unused=[k for k in ledger if k not in used]
for j,k in enumerate(unused):
    number=int(k.lstrip('K')[:2])
    vault=35<=number<=42 if not k.startswith('K') else number in (11,12)
    water=44<=number<=51 or (k.startswith('K') and number==14)
    sgn=(-1)**j
    lane=j//54
    i=j//2%27
    a=radians(-46+i*6.9)
    r=86+lane*12
    x,y=sgn*r*cos(a),48+r*sin(a)
    z=max(5.4,15-lane*3.8+3*sin(3*a))
    b,c=ledger[k]['bounds']
    scale=min(.96,9.3/max(c[0]-b[0],c[1]-b[1]))
    offset=(c[0]+b[0])/2*scale
    angle=sgn*(pi/2+a)
    platform(x,y,z-.025,11.5,11.5,6)
    if vault:
        for u in [-1,1]:
            for v in [-1,1]:
                roundel(x+u*2.9,y+v*2.9,z-.04,.74,5.76,0,n=12)
        box(x,y,z+5.53,8.77,8.77,.6,0)
    module(k,x-offset*cos(angle),y-offset*sin(angle),z+(5.78 if vault else -.08 if water else 0),angle*180/pi,scale)
flush('Walking terraces')
assert set(ledger)==set(used)

zone('06 • Headland and skerries')
# Fractured, leaning rock columns and wave-worn slabs.
def rock(x,y,z,r,d,h):
    n=random.randint(6,10)
    theta=rand(0,tau)
    rx,ry=rand(-.41,.41),rand(-.25,.25)
    corners=[]
    for i in range(n):
        a=tau*i/n
        u,v=cos(a)*r*rand(.74,1.21),sin(a)*d*rand(.78,1.17)
        corners.append((cos(theta)*u-sin(theta)*v,cos(theta)*v+sin(theta)*u))
    p=[(x+u*k+t*rx*r,y+v*k+t*ry*d,z+t*h+u*.1+v*.14+rand(-.083,.083)*h)
       for k,t in [(1,0),(.91,.7),(.63,1)] for u,v in corners]
    solid(p,[tuple(range(2*n,3*n))]+[(i+l,(i+1)%n+l,(i+1)%n+n+l,i+n+l) for i in range(n) for l in (0,n)],10)
box(0,0,-.04,12000,12000,.04,11)
for j in range(630):
    a=rand(0,tau)
    r=rand(150,195)
    x,y=cos(a)*r,60+sin(a)*r
    if y<-20 and abs(x)<95: continue
    rock(x,y,-3,rand(4,13),rand(6,14),max(4,(195-r)*.29)+rand(1,6))
for i in range(1210):
    sgn=(-1)**i
    x=sgn*rand(6,107)
    y=rand(-68,-9)+abs(x)*.16
    size=rand(.5,6.5)
    h=rand(2,6.3)+max(0,(y+48)*.16)
    rock(x,y,-2,size,size*rand(.47,1),h)
for i in range(154):
    a=rand(0,tau)
    r=rand(3,11)
    rock(r*cos(a),-97+r*sin(a),-1,rand(.7,3.2),rand(1.2,4.1),rand(1.4,5.6))
for i in range(17):
    a=rand(0,tau)
    r=rand(340,1200)
    for j in range(14):
        rock(r*cos(a)+rand(-51,51),r*sin(a)+rand(-27,27),-12,rand(14,58),rand(12,49),rand(14,22+27*sin(j*pi/14)))
flush('Sea and basalt')


zone('07 • Planting')
def cypress(x,y,z,h):
    roundel(x,y,z,.048*h,h*.72,6,.012*h,n=8)
    for j in range(171):
        f=rand(.102,.976)
        r=h*.144*(1-f)**.56
        a=rand(0,tau)
        w=rand(.17,.52)*r
        u,v=x+r*.82*cos(a),y+r*.82*sin(a)
        roundel(u,v,z+h*f,w,rand(1.15,2.17)*w,12,w*.13,5)
        for i in range(24):
            t=rand(0,tau)
            dist=w*rand(.46,1.35)
            k=z+h*f+rand(.0,1.35)*w
            dx,dy=cos(t)*dist,sin(t)*dist
            q=rand(.09,.49)
            face([(u+dx-dy*q,v+dy+dx*q,k),(u+dx+dy*q,v+dy-dx*q,k),
                  (u+dx*1.48,v+dy*1.48,k+rand(.5,1.31)*w)],12 if i%4 else 13)

def oats(x,y,z,h):
    for j in range(60):
        a=rand(0,tau)
        r=rand(.04,.6)*h
        u,v=cos(a)*r,sin(a)*r
        w=h*rand(.016,.051)
        k=h*rand(.32,1.01)
        face([(x+u-w,y+v,z),(x+u+w,y+v+w,z),(x+2.4*u,y+2.4*v,z+k)],random.choice([12,13,13,14]))
        if j%6==0:roundel(x+2.4*u,y+2.4*v,z+k-w,w*1.46,w*2,15,w*.7,5)
for s in [-1,1]:
    for x,y,z,h in [(7.26,-16.77,H+.62,8),(11.56,-16.77,H+.62,6),(8.2,4,H,7),
                    (12.1,4.3,H,6.3),(18.8,-42.9,6,6.8),(14,-43.7,6,4.3),
                    (8.3,-33,6,8),(9.8,-25.4,6,5.4),(4.82,-99.81,6,4.33)]:
        cypress(x*s,y,z,h)
        for i in range(9):oats(x*s+rand(-.64,.64),y+rand(-.55,.55),z,rand(.36,.89))
    for j in range(59):
        y=rand(-100,-92.95)
        oats(s*rand(3.63,5.67),y,6,rand(.22,.66))
        oats(s*rand(4.6,19),rand(-51,-49),6,rand(.26,.84))
        a=rand(0,tau)
        oats(cos(a)*6.12,-6.2+sin(a)*6.12,H,rand(.24,.52))
    for i in range(30):
        x=rand(23.4,72)
        y=max(-27+(x-30)*.34,rand(-30,16))
        cypress(x*s,y,9,rand(5,13))
for x,y,z in [(-58,138,23),(0,142,29),(61,143,24)]:
    for j in range(22):
        a=tau*j/22
        cypress(x+21*cos(a),y+28*sin(a),z,rand(5,11))
        if j%3==0:
            cypress(x+13*cos(a),y+9*sin(a),z,rand(4,9))
flush('Sea grasses and cypress')
zone('08 • Pilot boats')
def skiff(x,y,a,size,rigged):
    def local(u,v,h):
        return (x+(u*cos(a)+v*sin(a))*size,y+(v*cos(a)-u*sin(a))*size,h*size)
    def hull(side,t,level):
        w=(1.44+.45*level)*max(.0,1-t*t)**.67
        return local(side*w,t*5.65,.49+.97*level+t*t*.57)
    def rope(start,end,r,m):
        vec=Vector(end)-Vector(start)
        w=vec.orthogonal().normalized()*r*size
        v=w.cross(vec).normalized()*r*size
        solid([Vector(p)+w*cos(i*pi/4)+v*sin(i*pi/4) for p in (start,end) for i in range(8)],
              [(i,(i+1)%8,(i+1)%8+8,i+8) for i in range(8)],m)
    for j in range(-24,24):
        t,u=j/24,(j+1)/24
        for side in (-1,1):
            for level in range(-4,4):
                lo,hi=level/4,(level+1)/4
                face([hull(side,t,lo),hull(side,u,lo),hull(side,u,hi),hull(side,t,hi)],5 if level<0 else 20)
                rope(hull(side,t,hi),hull(side,u,hi),.042 if level==3 else .013,8 if level==2 else 20)
        face([hull(-1,t,0),hull(1,t,0),hull(1,u,0),hull(-1,u,0)],20)
        rope(hull(-1,t,0),hull(1,t,0),.008,7)
    for v in (-3.57,2.7,4.2):
        for off in (0,.31):
            box(*local(0,v+off,1.12),size*(2.8 if abs(v)<3.6 else 1.99),size*.3,size*.103,20,-a)
    for k in [-1,1]:
        rope(local(0,5.65*k,-.33),local(0,5.65*k,2.18),.091,20)
        rope(local(0,5.65*k,2.14),local(0,5.65*k,2.22),.097,8)
    if rigged:
        rope(local(0,-2,0),local(0,-2,10),.117,20)
        for side in (-1,1):rope(local(0,-2,9),local(side*1.77,0,1.46),.021,22)
        for j in range(24):
            def sail(t,f):
                return local(.18+sin(pi*t)*1.46*(1-f),-2+t*5*(1-f),3.17+f*5.92)
            for i in range(18):
                face([sail(t,f) for t,f in [(j/24,i/18),((j+1)/24,i/18),((j+1)/24,(i+1)/18),(j/24,(i+1)/18)]],21)
        flag(*local(0,-2,10),size*.81)
    else:
        for side in [-1,1]:
            rope(local(side*.52,-1.69,1.27),local(side*2.92,1.68,.66),.053,20)
            rope(local(side*1.73,.0,1.5),local(side*1.73,.0,1.73),.047,8)
        for j in range(6):
            u,v,k=local(-.36,3.71+.019*j,1.26+.033*j)
            for i in range(24):
                def coil(t):
                    return (u+.39*cos(t),v+.26*sin(t),k)
                rope(coil(i*tau/24),coil((i+1)*tau/24),.025,22)
skiff(-45,-144,radians(13),1,False)
skiff(-60,-105,radians(-24),1.18,True)
skiff(38,-96,radians(54),1,True)
skiff(62,-86,radians(68),.81,True)
view('skiff',-45,-144,.49,17,11)
view('sail',-59.86,-105.76,.58,49,7)
flush('Oak, copper, hemp and linen')
camera=bpy.data.cameras.new('Eye')
camera.clip_start=.035
camera.clip_end=8000
camera.type='PANO'
camera.panorama_type='EQUIRECTANGULAR'
scene.camera=obj('Explorer',camera,views['skiff']['eye'])
scene.camera.rotation_euler=(pi/2+radians(11),0,-radians(17))
scene['survey']=json.dumps(views)
scene['inventory']=json.dumps(used)
scene.render.engine='CYCLES'
scene.cycles.device='GPU'
scene.cycles.samples=32
scene.render.resolution_x=5120
scene.render.resolution_y=2560
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
scene.view_settings.exposure=-.71
print('Assembled',len(used),'modules,',sum(used.values()),'instances,',len(views),'locations',flush=True)
bpy.ops.wm.save_as_mainfile(filepath=str(dest),compress=True)
