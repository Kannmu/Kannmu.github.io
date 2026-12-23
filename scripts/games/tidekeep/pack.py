"""Serialize spatial batches, pad and filter only within Cycles charts, grade the film still."""
import sys,gzip,json
from pathlib import Path
import numpy as np
from numba import njit
from PIL import Image,ImageEnhance
from scipy.ndimage import gaussian_filter
root=Path(sys.argv[1])
out=Path('public/games/tidekeep')
a=np.load(root/'island.npy')
t=a[:,:9].reshape(-1,3,3)
m=a[:,9].astype(int)
z=a[:,10].astype(int)
b=np.load(root/'charts.npz')
corner,wh,size=b['corner'],b['wh'],int(b['size'])

def geometry():
    center=t.mean(1)
    water=(m==3)|(m==11)
    # Sort near faces into small batches with a shared local origin.
    scale=np.where(z>=4,22,9)
    cell=np.floor(center/scale[:,None]).astype(int)
    key=cell@np.array([1000000,1000,1])+water*1000000000
    idx=np.argsort(key,kind='stable')
    bounds=np.r_[0,np.where(np.diff(key[idx]))[0]+1,len(t)]
    mapping=np.empty(len(t),np.int32)
    mapping[idx]=np.repeat(np.arange(len(bounds)-1),np.diff(bounds))
    np.save(root/'batches.npy',mapping)
    batches=[]
    raw=np.zeros((len(t),3,6),'<u2')
    raw[:,:,3]=m[:,None]
    raw[:,:,4:]=corner[:,None]
    raw[:,1,4]+=wh[:,0].astype('uint16')-1
    raw[:,2,5]+=wh[:,1].astype('uint16')-1
    for start,end in zip(bounds,bounds[1:]):
        ids=idx[start:end]
        p=t[ids]
        a0,b0=p.min((0,1)),p.max((0,1))
        mid=np.round((a0+b0)*.5)
        step=max(1,2**int(np.ceil(np.log2(np.max(abs(p-mid))/31.99))))
        coords=np.rint((p-mid)*(1024/step))
        assert np.max(abs(coords))<=32767
        raw[ids,:,:3]=coords.astype('int16')
        batches.append([int(start*3),int((end-start)*3),*map(int,mid),step,
                        *[round(float(v),2) for v in np.r_[a0,b0]],int(water[ids[0]])])
    # Byte planes keep small position deltas and repeated UVs adjacent in DEFLATE.
    d=raw[idx].reshape(-1,6)
    d[1:]-=d[:-1]
    payload=d.view('u1').T.tobytes()
    (out/'island.bin').write_bytes(gzip.compress(payload,compresslevel=7,mtime=0))
    (out/'island.json').write_text(json.dumps(dict(batches=batches,vertices=len(t)*3,
        palette=json.loads((root/'palette.json').read_text()),size=size),separators=(',',':')))
    print('Packed',len(batches),'batches',len(t),'triangles',flush=True)

@njit
def filter_charts(pixels,corner,wh):
    # Remap the unused half of each UV rectangle along the hypotenuse.
    # No filtering crosses into neighbouring charts, including one-texel islands.
    dest=np.zeros((pixels.shape[0],pixels.shape[1],3),np.uint8)
    for i in range(len(corner)):
        u,v=corner[i]
        w,h=wh[i]
        for y in range(h):
            for x in range(w):
                if pixels[v+y,u+x,3]==0:continue
                s=np.zeros(3,np.float32)
                total=.0
                for j in range(max(0,y-2),min(h,y+3)):
                    for k in range(max(0,x-2),min(w,x+3)):
                        if pixels[v+j,u+k,3]==0:continue
                        l=pixels[v+j,u+k,1]
                        ref=pixels[v+y,u+x,1]
                        d=(x-k)**2+(y-j)**2
                        weight=np.exp(-d*.49)/(1+((l-ref)/(.053+.52*ref))**2)
                        total+=weight
                        for channel in range(3):s[channel]+=weight*pixels[v+j,u+k,channel]
                for channel in range(3):
                    dest[v+y,u+x,channel]=min(255,round(255*(max(0.,s[channel]/total)/2.8)**.35))
        for y in range(h):
            edge=w-1
            while edge>0 and pixels[v+y,u+edge,3]==0:edge-=1
            for x in range(edge+1,w):
                # Blend across the diagonal by using a neighbouring covered texel.
                if y>0 and pixels[v+y-1,u+x,3]!=0 and w>h:
                    dest[v+y,u+x]=dest[v+y-1,u+x]
                else:dest[v+y,u+x]=dest[v+y,u+edge]
    return dest

def lighting():
    irradiance=np.load(root/'irradiance.npy').astype('f')
    assert np.isfinite(irradiance).all() and irradiance[:,:,1].max()>1
    atlas=filter_charts(irradiance,corner,wh)
    Image.fromarray(atlas).save(out/'irradiance.webp',lossless=True,method=4)
    print('Lightmap',atlas.shape,flush=True)

def poster():
    frame=Image.open(root/'poster.png').convert('RGB')
    img=np.array(frame,dtype='f')
    glow=gaussian_filter(np.maximum(0,img-196),sigma=(17,17,0))
    img+=glow*.17
    img+=(img-gaussian_filter(img,(1,1,0)))*.22
    frame=Image.fromarray(np.clip(img,0,255).astype('uint8'))
    ImageEnhance.Color(frame).enhance(.78).save(out/'poster.webp',quality=93,method=5)
if __name__=='__main__':
    for name in sys.argv[2:] or ('geometry','lighting','poster'):
        {'geometry':geometry,'lighting':lighting,'poster':poster}[name]()
