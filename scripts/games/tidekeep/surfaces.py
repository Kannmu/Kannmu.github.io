"""Tidekeep's metre-scale Cycles surfaces. All colour values are scene-linear."""
import bpy, json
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

def build(root):
    recipes=json.loads((root/'swatches.json').read_text())
    index=[0,1,2,3,4,5,6,None,None,7,8,9,None,None,None,None,None,10,None,None,11,None,None,12,13,14,15,16,17,18,19]
    plain={7:('Weathered glass','192123',.25,.28,0),8:('Oxidised bronze','736550',.48,.74,0),
           12:('Cypress','28332b',.84,0,0),13:('Needles','525b48',.86,0,0),
           14:('Oats','827e62',.87,0,0),15:('Seedheads','aea183',.73,0,0),
           16:('Frosted lamp','ffe8bf',.3,0,3.7),18:('Light well','d6f0f6',.42,0,6.4),
           19:('Open threshold','000000',1,0,0),21:('Salted linen','b1aba1',.63,0,0),
           22:('Hemp','796856',.86,0,0)}
    materials=[]
    for i,tex in enumerate(index):
        if tex is None:
            name,hexcode,rough,metal,emit=plain[i]
            span=1
        else:
            name,hexcode,kind,span,nx,ny,rough=recipes[tex]
            metal=.47 if kind=='metal' else 0
            emit=0
        col=tuple((v/255)**2.2 for v in bytes.fromhex(hexcode))
        m,out,b,p=surface(name,col,rough,metal)
        m['index']=i
        m['swatch']=[*col,float(emit)]
        m['tile']=[tex if tex!=None else -1,span,rough,metal]
        if emit:
            slot(b,'Emission Color',rgba(col))
            slot(b,'Emission Strength',emit)
        if i==19:
            slot(out,0,node('BsdfTransparent').outputs[0])
        if tex!=None:
            image=bpy.data.images.load(str(root/f'map{tex}.png'))
            image.colorspace_settings.name='Non-Color'
            image.pack()
            coords=vec('MULTIPLY',p,(1/span,)*3)
            pattern=node('TexImage',coords,image=image,projection='BOX',projection_blend=.085)
            value,relief,gloss=node('SeparateXYZ',pattern.outputs[0]).outputs
            tint=vec('MULTIPLY',col,op('POWER',op('MULTIPLY',value,1.28),1.85))
            slot(b,'Base Color',tint)
            slot(b,'Roughness',gloss)
            strength=.016 if kind in ['tile','marble','vein'] else .042
            if kind=='water':
                slot(b,'IOR',1.333)
                slot(b,'Coat Weight',.72)
                slot(b,'Coat Roughness',.065)
                strength=.19 if i==11 else .029
            bumps(b,relief,.67,strength)
        layout(out)
        materials.append(m)
    return materials

def daylight(scene):
    w=scene.world=bpy.data.worlds.new('November stratus')
    graph(w)
    out=node('OutputWorld')
    direction=Vector((-.8,-.53,.61)).normalized()

    v=node('TexCoord').outputs['Generated']
    h=node('SeparateXYZ',v).outputs[2]
    p=vec('DIVIDE',v,op('MAXIMUM',.07,op('ADD',.06,h)))
    cirrus=noise(vec('MULTIPLY',p,(.78,1.5,2)),1.34,7,.63,.37)
    clouds=ramp(cirrus,(.48,(0,0,0)),(.63,(.79,.79,.79)),(.76,(1,1,1)))
    sky=ramp(h,(0,(2.75,2.97,3.16)),(.13,(1.72,1.94,2.02)),(.46,(.68,.83,.91)),(1,(.33,.42,.52)))
    color=mix(clouds,sky,(3.67,3.52,3.49,1))
    sun_dot=node('VectorMath',v,direction,operation='DOT_PRODUCT').outputs['Value']
    color=mix(op('POWER',op('MAXIMUM',sun_dot,0),19),color,(5.4,4.6,3.51,1))
    color=mix(op('GREATER_THAN',sun_dot,.99996),color,(17,16,15,1))
    slot(out,0,node('Background',color,.58).outputs[0])
    layout(out)
    sun=bpy.data.lights.new('Maritime sun','SUN')
    sun.energy=2.1
    sun.color=(1,.915,.795)
    sun.angle=radians(8.6)
    ob=bpy.data.objects.new('Maritime sun',sun)
    scene.collection.objects.link(ob)
    ob.rotation_euler=(-direction).to_track_quat('-Z','Y').to_euler()
