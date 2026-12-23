"""Tileable, metre-scale relief, reflectance and roughness for the native and browser materials."""
from pathlib import Path
import sys,json
import numpy as np
import cv2
from PIL import Image

work=Path(sys.argv[1])
out=Path('public/games/tidekeep')
N=768
rng=np.random.default_rng(1917)
y,x=np.mgrid[:N,:N].astype('f')/N
def field(w,h=None):
    a=rng.standard_normal((h or w,w)).astype('f')
    return cv2.remap(a,x*w,y*(h or w),cv2.INTER_CUBIC,borderMode=cv2.BORDER_WRAP)

def clamp(t):
    return np.clip(t,0,1)

# name, sRGB swatch, pattern, repeats in metres, horizontal and vertical courses, roughness
recipes=[
 ('Shell limestone','aaa698','cut',4,4,9,.77),
 ('Quay pavers','848681','pave',4,5,7,.57),
 ('Travertine','c3bfae','vein',2,0,0,.48),
 ('Wells','528282','water',4,0,0,.09),
 ('Salt ashlar','797973','cut',5,5,10,.75),
 ('Patinated lead','465654','metal',3,6,2,.47),
 ('Waterline','575b55','cut',4,6,12,.83),
 ('Oyster limewash','abaea1','wash',4,0,0,.78),
 ('Basalt','474b49','rock',5,0,0,.78),
 ('Open sea','33474c','water',13,0,0,.21),
 ('Rain streaks','817e73','wash',5,0,0,.73),
 ('Wharf oak','635242','oak',3,8,1,.58),
 ('Broken porcelain','b8b9af','tile',2,10,10,.32),
 ('Underwater mosaic','608682','tile',1,16,16,.23),
 ('Graphite coping','484e4c','vein',2,0,0,.35),
 ('Serpentinite','6c8279','marble',3,0,0,.24),
 ('Lime plaster','d1cfc1','wash',5,0,0,.82),
 ('Enamel wall','b1beb7','tile',3,10,20,.26),
 ('Oxide doors','505e5d','metal',3,7,1,.43),
 ('Poolside terrazzo','999788','pave',3,5,5,.51),
]
atlas=[]
for j,(name,hexcode,kind,span,nx,ny,rough) in enumerate(recipes):
    coarse=field(4)
    dust=field(48)*.42+field(109)*.31+field(269)*.27+field(N)*.28
    grain=field(N)
    salt=field(12)*.47+coarse*.64+field(27)*.29+dust*.31
    streak=field(63,5)*.46+field(213,11)*.22+field(18,4)*.76
    dull=clamp(-salt*.8-.48)
    luma=.77+.05*coarse+.075*dust-.105*dull+.043*streak
    relief=.52+.072*salt+.142*dust+.039*grain
    if kind=='water':
        relief=.5+field(6,18)*.128+field(24,57)*.058+field(75,123)*.019+field(173,280)*.008
        luma=.77+.06*salt
    if kind in ('marble','vein'):
        vein=np.sin((x*2+y*(4 if kind=='vein' else 1))*np.pi*2+salt*2+coarse*2+dust*.31)
        luma+=.14*clamp((vein-.9)*16)+.068*vein
        relief=.4*relief+.3
    if kind=='rock':
        relief+=.13*field(14,31)
        luma+=.26*(relief-.5)-.13*dull
    if kind=='wash':
        luma-=.12*clamp(-streak-.53)+.11*clamp(-salt-1)
        relief=relief*.55+.22
    if nx:
        tile=kind=='tile'
        warp=(.0019 if kind in ('cut','pave') else .00012)
        v=y*ny+salt*warp*ny
        u=x*nx+dust*warp*nx+(.5*(np.floor(v)%2) if kind=='cut' else 0)
        dist=np.minimum(abs((v+.5)%1-.5)/ny,abs((u+.5)%1-.5)/nx)*N
        variation=rng.standard_normal((ny,nx))[np.floor(v).astype(int)%ny,np.floor(u).astype(int)%nx]
        joint=clamp(1.72-dist*(1.8 if tile else .94))
        edge=clamp(1.74-dist*(1 if tile else .53))
        if tile:
            luma=.8+.016*salt+.018*dust+.034*variation+.023*streak
            relief=.59+.015*salt+.007*dust+.015*variation
        else:
            luma+=variation*.072
            relief+=variation*.063
        if kind=='metal':
            luma+=.09*streak
            relief=.29+.11*relief+.31*joint
        elif kind=='oak':
            luma+=.18*field(340,9)
        luma-=joint*(.36+.084*salt)+.048*edge
        relief-=edge*.22+joint*.19
        rough=rough+joint*.41+variation*.033
    rgb=np.stack([clamp(luma),clamp(relief),clamp(rough+.092*dust+.075*salt)],axis=-1)
    tex=Image.fromarray((rgb*255+.5).astype('uint8'))
    tex.save(work/f'map{j}.png')
    atlas.append(tex)
for i in range(0,len(atlas),4):
    a=Image.new('RGB',(2*N,2*N))
    for j,img in enumerate(atlas[i:i+4]):
        a.paste(img,(j%2*N,j//2*N))
    a.save(out/f'surface{i//4}.webp',quality=94,method=5)
(work/'swatches.json').write_text(json.dumps(recipes))
