"""Tidekeep's metre-scale Cycles surfaces. All colour values are scene-linear."""
import bpy
from math import radians
from mathutils import Vector

def node(kind, *args, **kw):
    n = tree.nodes.new('ShaderNode'+kind)
    for k,v in kw.items():
        setattr(n,k,v)
    for i,v in enumerate(args):
        slot(n,i,v)
    return n

def slot(n,i,v):
    if isinstance(v, bpy.types.NodeSocket):
        tree.links.new(v,n.inputs[i])
    elif v is not None:
        n.inputs[i].default_value = v

def op(code,a,b):
    return node('Math', a,b, operation=code).outputs[0]

def vec(code,a,b):
    return node('VectorMath',a,b,operation=code).outputs[0]

def mix(f,c,d,mode='MIX'):
    return node('MixRGB', f,c,d, blend_type=mode).outputs[0]

def noise(p, scale, detail=4, rough=.62, warp=.0):
    n = node('TexNoise', p)
    for k,v in [('Scale',scale),('Detail',detail),('Roughness',rough),('Distortion',warp)]:
        slot(n,k,v)
    return n.outputs[0]

def rgba(rgb,f=1):
    return (*(x*f for x in rgb),1)

def ramp(x, *stops):
    r=node('ValToRGB',x)
    e=r.color_ramp.elements
    e.remove(e[1])
    for i,(t,c) in enumerate(stops):
        item = e.new(t) if i else e[0]
        item.position=t
        item.color=rgba(c)
    return r.outputs[0]

def graph(mat):
    global tree
    mat.use_nodes=True
    tree=mat.node_tree
    tree.nodes.clear()

def layout(root):
    # Leave an editable, laid-out graph in the native Blender file.
    depth={}
    def walk(n,d):
        if d<=depth.get(n,-1): return
        depth[n]=d
        for socket in n.inputs:
            for link in socket.links: walk(link.from_node,d+1)
    walk(root,0)
    h={}
    for n,d in depth.items():
        n.location=(-d*320,h.get(d,0))
        h[d]=n.location.y-620

def surface(name,base,rough=.72,metal=0):
    m=bpy.data.materials.new(name)
    graph(m)
    out=node('OutputMaterial')
    b=node('BsdfPrincipled',rgba(base),metal,rough)
    slot(out,'Surface',b.outputs[0])
    p=node('NewGeometry').outputs['Position']
    return m,out,b,p

def bumps(b,height,amount,dist,previous=None):
    bump=node('Bump')
    for k,v in [('Strength',amount),('Distance',dist),('Height',height),('Normal',previous)]:
        slot(bump,k,v)
    slot(b,'Normal',bump.outputs[0])
    return bump.outputs[0]

def stone(name,base,course=0,metal=0):
    m,out,b,p=surface(name,base,.72,metal)
    geom=node('NewGeometry')
    grain=noise(p,34,4,.72)
    pores=noise(p,3.5,6,.69,.26)
    runoff=noise(vec('MULTIPLY',p,(1,1,.19)),1.15,6,.65,.25)
    stain=ramp(runoff,(.22,(.18,.15,.12)),(.41,(.63,.59,.51)),(.62,(1,1,1)),(.84,(.9,.82,.7)))
    normal=None
    color=rgba(base)
    if course:
        # Plane selection in world space keeps mortar courses continuous across blocks.
        p2=vec('ADD',p,vec('MULTIPLY',noise(p,6,4,.72),(.043,.043,.034)))
        x,y,z=node('SeparateXYZ',p2).outputs
        nx,ny,nz=node('SeparateXYZ',vec('ABSOLUTE',geom.outputs['Normal'],None)).outputs
        face=op('GREATER_THAN',nx,ny)
        top=op('GREATER_THAN',nz,.69)
        u=mix(face,x,y)
        v=mix(top,z,mix(face,y,x))
        coords=node('CombineXYZ',u,v,0).outputs[0]
        brick=node('TexBrick',coords,rgba(base,.67),rgba(base,1.23),rgba(base,.26),1,.009,.96,0,course*2.25,course)
        brick.offset=.46
        brick.offset_frequency=2
        color=brick.outputs[0]
        normal=bumps(b,brick.outputs[1],.69,-.018)
    color=mix(.84,color,stain,'MULTIPLY')
    color=mix(.63,color,op('MULTIPLY',pores,1.71),'MULTIPLY')
    color=mix(.82,color,op('MULTIPLY',grain,1.85),'MULTIPLY')
    slot(b,'Base Color',color)
    slot(b,'Roughness',op('ADD',.22 if metal else .31,op('MULTIPLY',pores,.54)))
    normal=bumps(b,pores,.48,.037,normal)
    bumps(b,grain,.57,.006,normal)
    layout(out)
    return m

def water(name,sea):
    m,out,b,p=surface(name,(.012,.096,.107) if sea else (.015,.14,.125),.106 if sea else .06)
    slot(b,'IOR',1.333)
    slot(b,'Metallic',.21 if sea else .16)
    slot(b,'Coat Weight',.55)
    slot(b,'Coat Roughness',.07)
    scale=1 if sea else .24
    q=vec('MULTIPLY',p,(.44,1.22,.85))
    a=noise(q,.6,4,.56,.3)
    c=noise(q,4.8,3,.54,.55)
    normal=bumps(b,a,.7,.34*scale)
    ripple=bumps(b,c,.58,.062*scale,normal)
    slot(b,'Coat Normal',ripple)
    if sea:
        foam=op('ADD',op('MULTIPLY',a,.7),op('MULTIPLY',c,.3))
        slot(b,'Base Color',ramp(foam,(.24,(.006,.035,.048)),(.53,(.009,.083,.094)),(.68,(.025,.119,.121)),(.74,(.61,.71,.66))))
    layout(out)
    return m

def crag():
    m,out,b,p=surface('Basalt / salt crust',(.2,.17,.12),.88)
    q=vec('MULTIPLY',p,(.65,.7,2.1))
    a=noise(q,1.4,7,.7,.47)
    c=noise(p,21,4,.78)
    col=ramp(a,(.31,(.012,.013,.02)),(.48,(.086,.086,.079)),(.6,(.22,.192,.15)),(.75,(.51,.49,.36)))
    slot(b,'Base Color',mix(.46,col,c,'MULTIPLY'))
    bumps(b,c,.71,.018,bumps(b,a,.86,.14))
    layout(out)
    return m

def solid(name,col,rough,metal=0,emit=0):
    m,out,b,p=surface(name,col,rough,metal)
    if emit:
        slot(b,'Emission Color',rgba(col))
        slot(b,'Emission Strength',emit)
    layout(out)
    return m

def open_threshold():
    m=bpy.data.materials.new('Removed testing stop')
    graph(m)
    out=node('OutputMaterial')
    slot(out,0,node('BsdfTransparent').outputs[0])
    layout(out)
    return m

def build():
    return [
        stone('Honey limestone / dressed',(.59,.466,.315),.415),
        stone('Worn flagstones',(.42,.354,.265),.62),
        stone('Pale arris / marble',(.76,.65,.48)),
        water('Cistern / mineral water',False),
        stone('Fortification / ashlar',(.385,.313,.236),.54),
        stone('Verdigris / hammered roofs',(.036,.129,.134),.24,.49),
        stone('Damp plinth',(.21,.192,.148),.365),
        solid('Recess / smoked glass',(.011,.019,.024),.21,.32),
        solid('Gilded copper',(.468,.227,.08),.28,.87),
        solid('Oxblood silk',(.286,.016,.014),.78),
        crag(), water('Swell / salt water',True),
        solid('Cypress / heart',(.02,.051,.015),.88),
        solid('Cypress / tips',(.08,.119,.026),.82),
        solid('Sea oats',(.32,.27,.073),.83),
        solid('Sunlit gorse',(.89,.43,.033),.7),
        solid('Oil lamps',(.99,.315,.054),.41,0,4),
        stone('Retaining wall / ochre',(.458,.26,.121),.43),
        solid('Alabaster light well',(.74,.88,1),.54,0,7.55),
        open_threshold(),
        stone('Oiled oak',(.201,.087,.034)),
        stone('Linen sails',(.763,.609,.392)),
        solid('Plaited hemp',(.307,.182,.077),.87),
    ]

def daylight(scene):
    w=scene.world=bpy.data.worlds.new('Late sun over the strait')
    graph(w)
    out=node('OutputWorld')
    direction=Vector((-.8,-.53,.61)).normalized()

    v=node('TexCoord').outputs['Generated']
    h=node('SeparateXYZ',v).outputs[2]
    p=vec('DIVIDE',v,op('MAXIMUM',.07,op('ADD',.06,h)))
    cirrus=noise(vec('MULTIPLY',p,(.78,1.5,2)),1.34,7,.63,.37)
    clouds=ramp(cirrus,(.48,(0,0,0)),(.63,(.79,.79,.79)),(.76,(1,1,1)))
    sky=ramp(h,(0,(2.75,2.97,3.16)),(.13,(1.22,1.91,2.7)),(.46,(.26,.78,1.67)),(1,(.11,.34,.93)))
    color=mix(clouds,sky,(3.67,3.52,3.49,1))
    sun_dot=node('VectorMath',v,direction,operation='DOT_PRODUCT').outputs['Value']
    color=mix(op('POWER',op('MAXIMUM',sun_dot,0),19),color,(5.4,4.6,3.51,1))
    color=mix(op('GREATER_THAN',sun_dot,.99996),color,(190,139,81,1))
    slot(out,0,node('Background',color,.58).outputs[0])
    layout(out)
    sun=bpy.data.lights.new('Maritime sun','SUN')
    sun.energy=8.8
    sun.color=(1,.725,.435)
    sun.angle=radians(1.55)
    ob=bpy.data.objects.new('Maritime sun',sun)
    scene.collection.objects.link(ob)
    ob.rotation_euler=(-direction).to_track_quat('-Z','Y').to_euler()
