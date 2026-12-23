"""Bake atmospheric perspective, pack radial depth and export static game assets."""
import os
os.environ['OPENCV_IO_ENABLE_OPENEXR']='1'
from pathlib import Path
import json, sys
import cv2
import numpy as np
from PIL import Image

folder=Path(sys.argv[1])
out=Path('public/games/tidekeep')
cv2.setNumThreads(4)

def export(name):
    z=cv2.imread(str(folder/(name+'-depth.exr')),-1)[:,:,0]
    rgb=cv2.imread(str(folder/(name+'.png')))
    h,w=z.shape
    assert rgb.shape==(h,w,3) and h*2==w and z.min()>.35
    print(name,w,round(float(z[-1,0]),2),flush=True)
    if name!='poster':
        assert abs(z[-1,0]-1.64)<.18, name
        # Sample at cell centres. Keep edges sharp even where two objects almost meet.
        zlo=cv2.resize(z,(1024,512),interpolation=cv2.INTER_NEAREST_EXACT)
        depth=np.rint(np.log2(np.clip(zlo,.25,512)*4)*(255/11)).astype('uint8')
        Image.fromarray(depth).save(out/(name+'.png'),optimize=True)
    # Atmospheric extinction, highlight diffusion and a restrained high-frequency print.
    # Apply everything here so WebGL only has to sample the finished colour.
    haze=np.minimum(np.maximum(z-6,0),1500)
    haze=np.where(z>5500,0,1-np.exp(-.00142*haze))
    rgb=rgb.astype('f')
    rgb += (np.array([215,206,187],dtype='f')-rgb)*haze[:,:,None]
    light=np.maximum(rgb-204,0)
    bloom=cv2.GaussianBlur(cv2.resize(light,(w//8,h//8)),(0,0),w/1350)
    rgb += cv2.resize(bloom,(w,h))*.212
    rgb += (rgb-cv2.GaussianBlur(rgb,(0,0),1.1))*.29
    rgb=rgb.clip(0,255).astype('uint8')
    Image.fromarray(rgb[:,:,::-1]).save(out/(name+'.webp'),quality=92,method=5)

for name in sys.argv[2:] or sorted(p.stem for p in folder.glob('*.png')):
    export(name)
if (folder/'survey.json').exists():
    views=json.loads((folder/'survey.json').read_text())
    distilled={k:[*v['eye'],v['yaw'],v['pitch']] for k,v in views.items()}
    (out/'survey.json').write_text(json.dumps(distilled,indent=1)+'\n',encoding='utf8')
