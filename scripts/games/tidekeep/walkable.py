"""Offline body clearance and step-connected layers, sampled directly from the export mesh."""
from pathlib import Path
import sys, gzip
import numpy as np
from numba import njit
from PIL import Image
root=Path(sys.argv[1])
data=np.load(root/'world.npy',mmap_mode='r')
# 10 cm horizontal resolution, 5 cm slices storing the exact tread height to 1 cm.
X,Y,Z=1080,1040,80
W,H,D=2000,2420,540

@njit
def raster(data):
    grid=np.zeros((H,W,D),np.uint8)
    for a in data:
        if a[10]>3 or a[9]==3 or a[9]==11: continue
        tri=a[:9].copy().reshape((3,3))
        if tri[:,2].min()>30 or tri[:,2].max()<4:continue
        b=tri[1]-tri[0]
        c=tri[2]-tri[0]
        n=np.cross(b,c)
        up=abs(n[2])>.73*np.linalg.norm(n)
        steps=1+int(max(np.linalg.norm(b),np.linalg.norm(c),np.linalg.norm(b-c))*17)
        for i in range(steps+1):
            p=tri[0]+b*(i/steps)
            for j in range(steps+1-i):
                u=j/steps
                x=int(np.floor((p[0]+u*c[0])*10+X))
                y=int(np.floor((p[1]+u*c[1])*10+Y))
                h=round((p[2]+u*c[2])*100)
                z=h//5-Z
                if 0<=x<W and 0<=y<H and 0<=z<D:
                    grid[y,x,z]=max(grid[y,x,z],2+h%5 if up else 1)
    return grid

@njit
def fits(grid,y,x,h):
    for dy in range(-2,3):
        for dx in range(-2,3):
            if dx*dx+dy*dy>5:continue
            for z in range((h+32)//5-Z,(h+174)//5-Z):
                if grid[y+dy,x+dx,z]:return False
    return True

@njit
def flood(grid):
    result=np.zeros((H,W,3),np.uint16)
    queue=np.empty((W*H*3,3),np.int32)
    queue[0]=[Y-970,X,600]
    result[Y-970,X,0]=600
    first,last=0,1
    while first<last:
        y,x,h=queue[first]
        first+=1
        for i,j in ((1,0),(0,1),(-1,0),(0,-1)):
            v,u=y+i,x+j
            if not (3<=u<W-3 and 3<=v<H-3):continue
            base=(h+26)//5-Z
            for k in range(12):
                z=base-k
                b=int(grid[v,u,z])
                if b<2:continue
                ground=(z+Z)*5+b-2
                if abs(ground-h)>26 or ground<480 or ground>2880:continue
                slot=0
                while slot<3 and result[v,u,slot] and abs(int(result[v,u,slot])-ground)>29:slot+=1
                if slot==3 or result[v,u,slot]:break
                if not fits(grid,v,u,ground):break
                result[v,u,slot]=ground
                queue[last]=[v,u,ground]
                last+=1
                break
    return result

grid=raster(data)
print('Voxelized',flush=True)
levels=flood(grid)
np.save(root/'floor.npy',levels)
y,x,layer=np.where(levels>0)
print('Walkable',len(x),'cells, metres',x.min()*.1-X*.1,x.max()*.1-X*.1,y.min()*.1-Y*.1,y.max()*.1-Y*.1,
      levels.max()/100,'m high, layers',layer.max()+1)
for v in range(-98,137,4):
    active=np.nonzero(levels[v*10+Y,:,0])[0]
    if len(active):print(v,active.size, (active.min()-X)/10,(active.max()-X)/10,levels[v*10+Y,X])
img=np.zeros((H,W,3),np.uint8)
img[y,x]=np.column_stack((levels[y,x,layer]//15,210-levels[y,x,layer]//20,levels[y,x,layer]//13))
Image.fromarray(img[::-1]).save(root/'floor.png')
for v in range(-101,12):
    if not any(levels[v*10+Y,X]):print('Center blocked',v)
header=np.asarray([W,H,X,Y,levels.shape[2]],'<i4')
payload=header.tobytes()+levels.tobytes()
Path('public/games/tidekeep/ground.bin').write_bytes(gzip.compress(payload,compresslevel=7,mtime=0))
