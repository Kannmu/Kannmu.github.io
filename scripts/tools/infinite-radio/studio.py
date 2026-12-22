"""Build the seven radio miniatures and their animation registration marks in Blender."""
import json
from math import cos, sin, pi, radians, exp
from pathlib import Path
import sys

import bpy
from mathutils import Matrix, Vector

# Metres in a common stage coordinate system. The same transform projects geometry
# and performance anchors, including the key tops and the string endpoints.
OUT, QUALITY, *PARTS = sys.argv[sys.argv.index('--') + 1:]
OUT = Path(OUT)
OUT.mkdir(exist_ok=True, parents=True)
ELEVATION = radians(31)
I = Matrix.Identity(4)
Z = Vector((0, 0, 1))
TAU = pi * 2


def rot(degree, axis='Z'):
    return Matrix.Rotation(radians(degree), 4, axis)


def at(p):
    return Matrix.Translation(Vector(p))


def projected(point):
    x, y, z = world @ Vector(point)
    return [round(x, 5), round(-y * sin(ELEVATION) - z * cos(ELEVATION), 5)]


def paint(hex_code, rough=.35, metal=0, grain=False):
    m = bpy.data.materials.new(hex_code)
    m.use_nodes = True
    tree = m.node_tree
    bs = tree.nodes.get('Principled BSDF')
    color = [(int(hex_code[i:i+2], 16) / 255) ** 2.2 for i in (0, 2, 4)]
    bs.inputs['Base Color'].default_value = (*color, 1)
    bs.inputs['Roughness'].default_value = rough
    bs.inputs['Metallic'].default_value = metal
    if grain:
        coord = tree.nodes.new('ShaderNodeTexCoord')
        mapping = tree.nodes.new('ShaderNodeMapping')
        mapping.inputs['Scale'].default_value = (30, 2, 1)
        noise = tree.nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value = 4
        ramp = tree.nodes.new('ShaderNodeValToRGB')
        for el, val, pos in zip(ramp.color_ramp.elements, (.33, 1.24), (.18, .81)):
            el.position = pos
            el.color = (*(c * val for c in color), 1)
        tree.links.new(coord.outputs['Generated'], mapping.inputs[0])
        tree.links.new(mapping.outputs[0], noise.inputs[0])
        tree.links.new(noise.outputs['Fac'], ramp.inputs[0])
        tree.links.new(ramp.outputs[0], bs.inputs['Base Color'])
    return m


def palette():
    global black, ink, rubber, steel, brass, bronze, cream, key, orange, walnut, maple, red, olive
    black = paint('20211f', .22, .18)
    ink = paint('353833', .37)
    rubber = paint('161715', .58)
    steel = paint('d1d1c9', .23, .9)
    brass = paint('edbb69', .235, .86)
    bronze = paint('b88648', .32, .78)
    cream = paint('eae6dc', .32)
    key = paint('fff9ed', .25)
    orange = paint('bf603d', .28, .18)
    walnut = paint('78412a', .32, grain=True)
    maple = paint('c7793e', .29, grain=True)
    red = paint('873220', .62)
    olive = paint('666b58', .46)


def link(data, mat, transform):
    obj = bpy.data.objects.new('Part', data)
    scene.collection.objects.link(obj)
    obj.matrix_world = world @ transform
    data.materials.append(mat)
    return obj


def mesh(vertices, faces, mat, transform=I, bevel=0, smooth=False):
    data = bpy.data.meshes.new('Form')
    data.from_pydata(vertices, [], faces)
    data.update()
    ob = link(data, mat, transform)
    if smooth:
        for p in data.polygons:
            p.use_smooth = True
    if bevel:
        b = ob.modifiers.new('Radius', 'BEVEL')
        b.width, b.segments = bevel, 3
        b.harden_normals = True
        ob.modifiers.new('Normals', 'WEIGHTED_NORMAL')
    return ob


def extrude(points, depth, mat, transform, bevel=0):
    n = len(points)
    verts = [(x, y, z) for z in (-depth/2, depth/2) for x, y in points]
    faces = [tuple(reversed(range(n))), tuple(range(n, 2*n))]
    faces += [(i, (i+1) % n, (i+1) % n + n, i+n) for i in range(n)]
    return mesh(verts, faces, mat, transform, bevel)


def box(p, size, mat, bevel=0, orient=I):
    x, y, z = (s / 2 for s in size)
    return extrude([(-x, -y), (x, -y), (x, y), (-x, y)], z*2, mat, at(p) @ orient, bevel)


def lathe(contour, mat, transform, n=48):
    vertices = [(r*cos(i*TAU/n), r*sin(i*TAU/n), z) for r, z in contour for i in range(n)]
    faces = [(j+i, j+(i+1)%n, j+n+(i+1)%n, j+n+i)
             for j in range(0, len(vertices)-n, n) for i in range(n)]
    return mesh(vertices, faces, mat, transform, smooth=True)


def rod(a, b, r, mat, end=None, n=24):
    d = Vector(b) - Vector(a)
    h = d.length
    e = r if end is None else end
    bevel = min(r, e, h) * .13
    return lathe([(0, 0), (r-bevel, 0), (r, bevel), (e, h-bevel), (e-bevel, h), (0, h)], mat,
                 at(a) @ Z.rotation_difference(d.normalized()).to_matrix().to_4x4(), n)


def post(x, y, a, b, r, mat, end=None, n=24):
    return rod((x, y, a), (x, y, b), r, mat, end, n)


def pipe(points, r, mat, loop=False):
    c = bpy.data.curves.new('Wire', 'CURVE')
    c.dimensions, c.bevel_depth, c.bevel_resolution = '3D', r, 2
    c.use_fill_caps = True
    line = c.splines.new('POLY')
    line.points.add(len(points)-1)
    for pt, co in zip(line.points, points):
        pt.co = (*co, 1)
    line.use_cyclic_u = loop
    return link(c, mat, I)


def ring(x, y, z, radius, r, mat, orient=I):
    tr = at((x, y, z)) @ orient
    return pipe([tr @ Vector((radius*cos(i*TAU/96), radius*sin(i*TAU/96), 0))
                 for i in range(96)], r, mat, True)


def curve(points, closed=False, steps=9):
    # Catmull-Rom interpolation for the rim, sound holes and bent tubes.
    v = [Vector(p) for p in points]
    v = [v[-1] if closed else v[0]] + v + (v[:2] if closed else [v[-1]])
    result = []
    for a, b, c, d in zip(v, v[1:], v[2:], v[3:]):
        for j in range(steps):
            t = j / steps
            result.append(tuple((2*b + (c-a)*t + (2*a-5*b+4*c-d)*t*t + (3*b-a-3*c+d)*t**3)/2))
    if not closed:
        result.append(points[-1])
    return result


def tripod(x, y, h, spread):
    post(x, y, .06, h, .012, steel, .008)
    post(x, y, .12, .17, .018, black)
    for a in range(3):
        dx, dy = spread*cos(a*TAU/3+.45), spread*sin(a*TAU/3+.45)
        rod((x, y, .16), (x+dx, y+dy, .018), .009, steel)
        rod((x, y, .07), (x+.63*dx, y+.63*dy, .07), .005, steel)
        post(x+dx, y+dy, 0, .028, .016, rubber)


def drums():
    global world
    base = world
    marks['heads'] = {}
    for name, pos, radius, height, tilt, color in [
        ('kick', (0, -.16, .322), .31, .418, 90, orange),
        ('floor', (-.494, .13, .438), .199, .348, 0, orange),
        ('snare', (.39, .061, .59), .174, .128, -7, steel),
        ('high', (.153, -.04, .764), .133, .18, -12, orange),
        ('low', (-.177, -.045, .747), .165, .218, -10, orange)]:
        world = base
        x, y, z = pos
        if tilt == 90:
            for s in [-1, 1]:
                rod((s*.25, -.26, .23), (s*.355, -.36, .012), .012, steel)
                post(s*.355, -.36, 0, .03, .019, rubber)
        elif name == 'snare':
            tripod(x, y, z, .17)
        elif name == 'floor':
            for k in range(3):
                a = k * TAU / 3
                rod((x+.2*cos(a), y+.2*sin(a), z), (x+.23*cos(a), y+.23*sin(a), .008), .009, steel)
        else:
            rod((0, -.09, .53), (x, y, z), .017, steel)
        world = base @ at(pos) @ rot(tilt, 'X')
        h = height/2
        kick = name == 'kick'
        post(0, 0, -h, h, radius, color, n=96)
        post(0, 0, h, h+.003, radius-.002, ink if kick else cream, n=96)
        if kick:
            rod((.14, -.119, h+.003), (.14, -.119, h+.006), .048, rubber)
            ring(.14, -.119, h+.006, .048, .004, steel)
            ring(0, 0, h+.005, radius-.025, .0016, bronze)
        for s in (-1, 1):
            ring(0, 0, s*h, radius, .011, steel)
            ring(0, 0, s*(h-.022), radius, .005, black)
            ring(0, 0, s*(h+.009), radius, .006, steel)
        for a in range(10):
            t = a*TAU/10
            u, v = (radius+.01)*cos(t), (radius+.01)*sin(t)
            post(u, v, -h-.01, h+.01, .004, steel)
            for s in (-1, 1):
                post(u, v, s*h*.38, s*h*.68, .012, steel)
                post(u, v, s*h, s*(h+.016), .008, steel, n=6)
        marks['heads'][name] = disc(radius, h+.006)
    for name, x, y, z, r, tilt in [('crash', -.656, -.18, 1.095, .207, 8), ('ride', .43, -.32, 1.199, .207, 10),
                                  ('hat', .752, .255, .915, .174, 0)]:
        world = base
        tripod(x, y, z+.056, .22)
        post(x, y, z-.32, z-.296, .017, black)
        world = base @ at((x, y, z)) @ rot(tilt, 'X')
        profile = [(0, .046), (.034, .044), (.047, .029), (.064, .023), (r*.76, .009), (r, 0)]
        for offset in ([0, -.033] if name == 'hat' else [0]):
            lathe(profile + [(w, h+.003) for w, h in reversed(profile)], brass, at((0, 0, offset)), 96)
            ring(0, 0, offset, r, .0022, bronze)
        for f in (.76, .81, .93):
            ring(0, 0, .003+(1-f)*.037, r*f, .00075, bronze)
        post(0, 0, .043, .063, .017, rubber)
        box((0, 0, .068), (.054, .009, .009), steel, .003)
        marks['heads'][name] = disc(r, .008)
    world = base
    tripod(0, .54, .52, .2)
    post(0, .54, .5, .59, .156, black, n=64)
    ring(0, .54, .569, .155, .003, walnut)


def disc(r, h):
    return [projected(p) for p in [(0, 0, h), (r, 0, h), (0, r, h)]]


def keyboard(first, last, y, z, width):
    pitches = range(first, last+1)
    white = [i for i in pitches if i % 12 not in (1, 3, 6, 8, 10)]
    w = width/len(white)
    x = -width/2
    marks['keys'] = {}
    box((0, y+.082, z-.036), (width+.035, .182, .028), rubber, .004)
    for p in pitches:
        natural = p in white
        half = w*(.482 if natural else .3)
        mid = x+w/2 if natural else x
        a = y if natural else y+.068
        b = y+.16
        top = z if natural else z+.016
        box((mid, (a+b)/2, top-.013), (2*half, b-a, .026), key if natural else black, .0016)
        # Exposed surface, cut back around both neighbouring accidentals.
        l, r = mid-half, mid+half
        shape = [(l, a), (r, a)]
        if natural:
            u = r if p+1 in white or p == last else r-w*.3
            v = l if p-1 in white or p == first else l+w*.3
            shape.extend([(r, a+.068), (u, a+.068), (u, b), (v, b), (v, a+.068), (l, a+.068)])
            x += w
        else:
            shape.extend([(r, b), (l, b)])
        marks['keys'][p] = [projected((x1, y1, top)) for x1, y1 in shape]


def piano():
    # Cast plate, bichords, bass strings and a propped lid on the straight rim.
    outline = [(-.755, -.514), (.755, -.514)] + curve([
        (.755, -.16), (.744, .136), (.606, .403), (.277, .606), (.05, .984),
        (-.216, 1.121), (-.54, 1.101), (-.718, .938), (-.755, .707)])
    extrude(outline, .19, black, at((0, 0, .724)), .014)
    top = [(-.75, -.27), (.75, -.27)] + outline[2:]
    extrude([(x*.96, y*.963) for x, y in top], .014, walnut, at((0, 0, .818)), .005)
    extrude([(x*.916, y*.91) for x, y in top], .015, bronze, at((0, 0, .828)), .004)
    for h in (.827, .85, .873, .896):
        pipe([(x*.989, y*.989, h) for x, y in top], .017, black, True)
    pipe([(x*.97, y*.97, .902) for x, y in top], .004, maple, True)
    for i in range(79):
        x = -.635 + i*.01615
        length = 1.15 - .81*(i/79)**1.85
        for k in (0, .006):
            rod((x+k, -.175, .852), (x+k-.017, length-.175, .85), .0015, brass if i < 20 else steel, n=6)
        post(x, -.166, .844, .875, .0045, steel, n=8)
    for x, length in [(-.68, .95), (-.298, .99), (.147, .6), (.465, .36), (.657, .192)]:
        rod((x, -.2, .867), (x-.012, length, .866), .014, brass)
    box((0, -.215, .863), (1.39, .027, .035), brass, .006)
    box((0, -.192, .867), (1.32, .012, .008), red)
    hinge = at((-.751, 0, .923)) @ rot(-32, 'Y') @ at((.751, 0, 0))
    extrude(top, .029, black, hinge, .009)
    for j in (.09, .47, .83):
        rod((-.751, j-.048, .915), (-.751, j+.048, .915), .009, brass)
    rod((.674, .056, .88), hinge @ Vector((.59, -.043, -.014)), .013, black, .009)
    for x, y in [(-.651, -.524), (.651, -.524), (-.346, .932)]:
        box((x, y, .602), (.126, .125, .094), black, .01)
        post(x, y, .062, .596, .035, black, .065, 4)
        post(x, y, .047, .088, .037, brass)
        rod((x-.017, y, .029), (x+.017, y, .029), .03, bronze)
    box((0, -.571, .675), (1.51, .328, .078), black, .011)
    box((0, -.479, .823), (1.484, .067, .209), black, .013)
    box((0, -.52, .812), (.097, .006, .016), brass, .003)
    box((0, -.534, .77), (1.338, .01, .012), red, .002)
    for sign in (-1, 1):
        box((sign*.706, -.59, .745), (.094, .288, .108), black, .013)
        box((sign*.076, -.438, .358), (.031, .05, .571), black, .005)
        rod((sign*.076, -.438, .103), (sign*.16, .13, .68), .008, bronze)
    box((0, -.453, .095), (.217, .085, .092), black, .008)
    for i in range(-1, 2):
        box((i*.057, -.54, .077), (.035, .114, .021), brass, .01)
    keyboard(21, 108, -.698, .751, 1.314)


def electric():
    for s in (-1, 1):
        for j in (-1, 1):
            rod((s*.578, j*.198, .015), (s*.475, j*.143, .75), .012, steel, .021)
            post(s*.578, j*.198, 0, .03, .017, rubber)
            rod((s*.509, j*.161, .496), (0, 0, .715), .005, steel)
    box((0, 0, .743), (1.244, .463, .075), ink, .016)
    box((0, .091, .826), (1.232, .297, .133), olive, .026)
    box((0, .08, .874), (1.228, .312, .065), cream, .023)
    for s in (-1, 1):
        box((s*.59, -.004, .806), (.086, .464, .133), walnut, .018)
        box((s*.591, -.125, .873), (.044, .111, .007), ink, .003)
    box((0, -.067, .843), (1.105, .027, .063), ink, .009)
    box((0, -.083, .864), (1.083, .006, .006), steel)
    for k in range(6):
        x = -.5 + k*.059
        rod((x, -.072, .842), (x, -.098, .842), .019, steel if k else orange)
        box((x, -.099, .853), (.002, .003, .01), black)
    for i in range(32):
        for s in (-1, 1):
            box((.261*s+(i-15.5)*.011, .098, .906), (.004, .124, .002), rubber, .0009)
    keyboard(28, 100, -.218, .805, 1.078)


def f_holes(x, z, size, front):
    for side in (-1, 1):
        pts = [(x+u*size, -front, z+w*size) for u, w in [
            (-.63, 1), (-.34, 1.16), (-.18, 1.07), (-.14, .7), (0, 0), (.14, -.7),
            (.18, -1.03), (.4, -1.13), (.61, -.93)]]
        pts = [(side*a, b, c) for a, b, c in pts]
        pipe(curve(pts), .061*size, rubber)
        for a, b, c in (pts[0], pts[-1]):
            rod((a, b+.004, c), (a, b-.005, c), .129*size, rubber)
        rod((side*(x-.013), -front, z-.006), (side*(x+.013), -front, z+.006), .0025, rubber)


def strings():
    z0 = .143
    half = [(0, 0), (.151, .018), (.257, .084), (.307, .21), (.285, .337),
            (.239, .407), (.257, .437), (.216, .45), (.175, .526), (.18, .632),
            (.219, .679), (.2, .711), (.229, .822), (.201, .907), (.117, .987), (0, 1.046)]
    if marks.get('bass'):
        half[-4:-1] = [(.223, .789), (.178, .874), (.096, .966)]
    outline = curve(half + [(-x, z) for x, z in reversed(half[1:-1])], True)
    t = at((0, 0, z0)) @ rot(90, 'X')
    post(0, 0, 0, .027, .019, rubber)
    post(0, 0, .027, z0+.005, .008, steel)
    post(0, 0, z0-.016, z0+.027, .021, black)
    spruce = paint('9b4e29', .26, grain=True) if marks.get('bass') else maple
    extrude(outline, .196, walnut, t, .009)
    for side in (-1, 1):
        extrude(outline, .014, spruce, t @ at((0, 0, side*.103)), .005)
        for shrink, mat, r in [(1.012, maple, .006), (.978, walnut, .0019), (.957, walnut, .0011)]:
            pipe([(x*shrink, side*.11, z0+.52+(z-.52)*shrink) for x, z in outline], r, mat, True)
    f_holes(.136, .684, .116, .111)
    # Tailpiece and bridge with cut-outs, ebony fingerboard and scroll.
    box((0, -.171, .681), (.155, .014, .022), maple, .005)
    for sign in (-1, 1):
        box((sign*.052, -.143, .679), (.024, .077, .018), maple, .003)
        rod((sign*.044, -.116, .677), (sign*.014, -.18, .679), .007, maple)
        rod((sign*.009, 0, z0), (sign*.013, -.125, .243), .004, rubber)
    rod((0, -.123, .223), (0, -.172, .514), .017, black, .049, 8)
    rod((0, -.066, 1.088), (0, -.134, 1.754), .058, maple, .031)
    extrude([(-.058, .859), (.058, .859), (.028, 1.77), (-.028, 1.77)], .024, black,
            at((0, -.149, 0)) @ rot(90, 'X'), .007)
    box((0, -.165, 1.758), (.064, .013, .016), rubber, .004)
    box((0, -.109, 1.856), (.064, .072, .219), walnut, .018, rot(-15, 'X'))
    box((0, -.145, 1.846), (.04, .011, .146), rubber, .004, rot(-15, 'X'))
    for k in range(3):
        rod((-.048+k*.006, -.105, 1.981), (.048-k*.006, -.105, 1.981), .027+.012*k, maple)
    for s in (-1, 1):
        for j in (0, 1):
            z = 1.804 + j*.078 + s*.017
            y = -.118 + j*.017
            rod((0, y, z), (.088*s, y, z), .007, bronze)
            box((.079*s, y, z), (.023, .017, .045), black, .008, rot(24, 'X'))
            rod((.029*s, y, z), (.046*s, y, z), .022, brass)
    marks['lines'] = []
    for i in range(4):
        x = i - 1.5
        bridge, nut = (x*.028, -.192, .686), (x*.014, -.171, 1.758)
        start = (x*.022, -.211, .502)
        pipe([start, bridge, nut, ((-.019 if i < 2 else .019), -.143, 1.795+.085*(i % 2))], .00145, steel)
        rod((start[0], -.178, .50), start, .0068, bronze)
        marks['lines'].append([projected(bridge), projected(nut)])


def guitar():
    global world
    # A-frame stand and bookmatched, bound hollow body.
    for s in (-1, 1):
        rod((0, .103, .447), (s*.162, -.122, .007), .012, black)
        rod((0, .103, .447), (s*.145, .19, .007), .012, black)
        rod((s*.128, .06, .105), (s*.128, -.111, .105), .009, rubber)
        post(s*.128, -.113, .1, .137, .01, rubber)
    world = world @ at((0, 0, .079)) @ rot(-10, 'Y') @ rot(-7, 'X')
    shape = [(0, 0), (.111, .018), (.183, .091), (.202, .179), (.176, .256), (.139, .306),
             (.136, .349), (.16, .423), (.127, .474), (.102, .438), (.069, .423), (.036, .445),
             (.031, .5), (0, .506), (-.093, .486), (-.149, .431), (-.151, .381), (-.127, .316),
             (-.164, .264), (-.198, .199), (-.183, .102), (-.127, .032)]
    outline = curve(shape, True)
    t = rot(90, 'X')
    extrude(outline, .084, walnut, t, .008)
    extrude(outline, .013, cream, at((0, -.044, 0)) @ t, .004)
    for shrink, r, mat in [(1, .003, cream), (.974, .0016, bronze), (.957, .0008, black)]:
        pipe([(x*shrink, -.051, (z-.24)*shrink+.24) for x, z in outline], r, mat, True)
    f_holes(.099, .251, .065, .052)
    pickguard = [(.033, .355), (.08, .355), (.092, .313), (.082, .247), (.059, .171), (.038, .166)]
    extrude(pickguard[::-1], .005, black, at((0, -.061, 0)) @ t, .002)
    box((0, -.021, .683), (.055, .056, .458), walnut, .019)
    box((0, -.054, .64), (.058, .014, .577), black, .003)
    box((0, -.063, .928), (.054, .007, .01), key, .002)
    for fret in range(1, 23):
        z = .928-.735*(1-2**(-fret/12))
        rod((-.029, -.063, z), (.029, -.063, z), .00145, steel)
        if fret in (3, 5, 7, 9, 12, 15, 17, 19, 21):
            box((0, -.062, z+.018*2**(-fret/12)), (.033, .002, .008), cream, .0009)
    for z in (.248, .335):
        box((0, -.056, z), (.086, .011, .047), black, .003)
        box((0, -.063, z), (.074, .008, .034), steel, .003)
        for k in range(6):
            x = (k-2.5)*.011
            rod((x, -.066, z-.008), (x, -.069, z-.008), .002, ink)
    for z, mat in [(.194, bronze), (.143, steel)]:
        box((0, -.064, z), (.085, .019, .015), mat, .006)
        for s in (-1, 1):
            rod((s*.036, -.05, z), (s*.036, -.076, z), .006, steel)
    for x, z in [(.078, .085), (.126, .125), (.122, .069), (.165, .117), (-.116, .409)]:
        rod((x, -.052, z), (x, -.068, z), .013, black, .009)
        rod((x, -.067, z), (x, -.069, z), .007, brass)
    head = [(-.024, .93), (.024, .93), (.039, .96), (.042, 1.068), (0, 1.058), (-.042, 1.068), (-.039, .96)]
    extrude(head, .023, walnut, at((0, -.037, 0)) @ t, .004)
    extrude(head, .003, black, at((0, -.05, 0)) @ t, .001)
    marks['lines'] = []
    for i in range(6):
        x = i-2.5
        s = 1 if x > 0 else -1
        z = .971+.032*(2.5-abs(x))
        rod((.022*s, -.022, z), (.022*s, -.059, z), .009, steel)
        rod((.014*s, -.029, z), (.058*s, -.029, z), .004, brass)
        box((.054*s, -.029, z), (.012, .012, .022), cream, .004)
        a, b = (x*.011, -.076, .194), (x*.0086, -.068, .928)
        pipe([(x*.011, -.072, .14), a, b, (.021*s, -.059, z)], .00084, steel)
        marks['lines'].append([projected(a), projected(b)])


def sax():
    global world
    tripod(0, .054, .391, .168)
    for s in (-1, 1):
        pipe(curve([(0, .053, .391), (.04*s, 0, .391), (.032*s, -.03, .391)]), .009, rubber)
    world = world @ at((0, 0, .383)) @ rot(12, 'Y')
    # Taper, bow, hand-spun bell, crook and reed.
    post(0, 0, -.188, .424, .032, brass, .0125, 56)
    bow = [(.087*(1-cos(i*pi/40)), 0, -.187-.087*sin(i*pi/40)) for i in range(41)]
    pipe(bow, .032, brass)
    for y in (-.029, .029):
        pipe([(x, y, z) for x, _, z in bow], .004, bronze)
    bell = at((.174, 0, -.187)) @ rot(9, 'X') @ rot(13, 'Y')
    contour = [(.032, 0), (.036, .108), (.041, .16), (.046, .188), (.057, .216), (.071, .235), (.089, .244)]
    lathe(contour + [(r-.0023, z) for r, z in reversed(contour)], brass, bell, 96)
    center = bell @ Vector((0, 0, .244))
    ring(*center, .089, .003, brass, bell.to_3x3().to_4x4())
    marks['bell'] = [projected(bell @ Vector(p)) for p in [(0, 0, .244), (.089, 0, .244), (0, .089, .244)]]
    pipe(curve([(0, 0, .42), (0, 0, .463), (-.018, 0, .507), (-.067, 0, .525),
                (-.124, 0, .503), (-.151, 0, .493)]), .012, brass)
    rod((-.139, 0, .499), (-.222, 0, .479), .015, black, .007)
    rod((-.156, 0, .495), (-.177, 0, .49), .015, bronze)
    pipe(curve([(-.014, 0, .412), (-.022, 0, .48), (-.052, 0, .508), (-.097, 0, .506)]), .0022, steel)
    for z in [-.185, -.148, .374, .398, .417]:
        ring(0, 0, z, .02-.031*z+.006, .003, bronze)
    for x in [-.039, -.031, .03, .037]:
        rod((x, -.018, -.18), (x*.63, -.018, .379), .0026, brass)
    marks['pads'] = []
    for i in range(13):
        z = -.153 + .041*i
        x = .008 if i % 2 else -.008
        r = .02 - i*.00067
        rod((x, 0, z), (x, -.039, z), r, bronze)
        rod((x, -.039, z), (x, -.044, z), r*.94, brass)
        rod((x, -.043, z), (x, -.048, z), r*.6, key if i in (3, 4, 5, 8, 9, 10) else brass)
        pipe([(x, -.042, z), (.035, -.04, z), (.031, -.013, z-.016)], .0023, brass)
        marks['pads'].append(projected((x, -.048, z)))
    for i in range(3):
        z = -.17 + .051*i
        rod((.18, -.024, z), (.181, -.051, z), .022, bronze)
        rod((.18, -.05, z), (.181, -.056, z), .019, brass)
        pipe([(.148, -.018, z), (.158, -.058, z), (.196, -.068, z), (.224, -.022, z)], .003, brass)
    rod((0, 0, -.066), (.18, 0, -.071), .005, brass)
    ring(.099, -.01, -.074, .037, .004, brass, rot(90, 'X'))


def bass():
    marks['bass'] = True
    strings()



def lamp(pos, power, size, tint):
    data = bpy.data.lights.new('Softbox', 'AREA')
    data.energy, data.shape, data.size, data.color = power, 'DISK', size, tint
    ob = bpy.data.objects.new('Softbox', data)
    scene.collection.objects.link(ob)
    ob.location = pos
    ob.rotation_euler = (-Vector(pos)).to_track_quat('-Z', 'Y').to_euler()


def render(name, build, angle, width, height, center):
    global scene, world, marks
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.world = bpy.data.worlds.new('Studio')
    scene.world.color = (.39, .38, .35)
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = int(QUALITY)
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 5
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.resolution_percentage = 100
    pixels = (560 if int(QUALITY) < 10 else 1550) / max(width, height)
    w, h = round(width*pixels), round(height*pixels)
    scene.render.resolution_x, scene.render.resolution_y = w, h
    camera = bpy.data.cameras.new('Orthographic')
    camera.type = 'ORTHO'
    camera.ortho_scale = max(w, h) / pixels
    ob = bpy.data.objects.new('Camera', camera)
    scene.collection.objects.link(ob)
    ob.location = (0, -6*cos(ELEVATION)+center*sin(ELEVATION), 6*sin(ELEVATION)+center*cos(ELEVATION))
    ob.rotation_euler[0] = pi/2-ELEVATION
    scene.camera = ob
    lamp((-2.35, -2.25, 4.65), 352, 3.2, (1, .937, .855))
    lamp((2.21, 1.33, 3.13), 219, 2.25, (.94, .975, 1))
    lamp((.46, -3.58, 2.25), 72, 1.7, (1, .97, .94))
    if name == 'piano':
        lamp((-3.9, 2.8, 3.64), 100, 2.65, (1, .99, .94))
    palette()
    world = I
    floor = box((0, 0, -.021), (30, 30, .04), cream)
    floor.is_shadow_catcher = True
    world = rot(angle)
    marks = {'frame': [round(-w/2/pixels, 5), round(-h/2/pixels-center, 5),
                       round(w/pixels, 5), round(h/pixels, 5)]}
    build()
    (OUT / f'{name}.json').write_text(json.dumps(marks))
    scene.render.filepath = str(OUT / f'{name}.png')
    bpy.ops.render.render(write_still=True)


for spec in [
    ('bass', bass, 24, 1.28, 2.26, .822),
    ('cello', strings, -25, 1.28, 2.26, .822),
    ('guitar', guitar, 22, .89, 1.48, .465),
    ('sax', sax, -23, .79, 1.23, .373),
    ('piano', piano, 27, 2.59, 2.81, .622),
    ('drums', drums, -6, 2.26, 1.9, .32),
    ('electric', electric, -29, 1.96, 1.8, .406),
]:
    if not PARTS or spec[0] in PARTS:
        render(*spec)
