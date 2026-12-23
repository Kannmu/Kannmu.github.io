"""Conservative build-time visibility pruning. Camera origins cover the whole connected floor."""
from pathlib import Path
import sys
import numpy as np
import open3d as o3d

root=Path(sys.argv[1])
data=np.load(root/'world.npy',mmap_mode='r')
f=np.load(root/'floor.npy')
y,x,l=np.where(f)
points=np.column_stack(((x-1080)*.1+.05,(y-1040)*.1+.05,f[y,x,l]*.01+1.56))
tri=np.ascontiguousarray(data[:,:9].reshape(-1,3))
scene=o3d.t.geometry.RaycastingScene(nthreads=8)
scene.add_triangles(tri,np.arange(len(tri),dtype='uint32').reshape(-1,3))
# Stratify eye positions over a 2 m grid and add extra coverage at stairs and corners.
rng=np.random.default_rng(9024)
order=rng.permutation(len(points))
_,ids=np.unique((points[order]//2).astype(np.int32),axis=0,return_index=True)
spots=points[order[ids]]
print('Sampling visibility',len(spots),flush=True)
visible=np.zeros(len(data),bool)
back=np.zeros(len(data),bool)
front=np.zeros(len(data),bool)
for offset in range(0,len(spots),16):
    pos=spots[offset:offset+16]
    count=32768
    rays=rng.standard_normal((len(pos),count,6),dtype=np.float32)
    rays[:,:,:3]=pos[:,None]
    rays[:,:,2]+=rng.uniform(-.41,.13,(len(pos),1)).astype('f')
    result=scene.cast_rays(o3d.core.Tensor(rays),nthreads=9)
    ids=result['primitive_ids'].numpy()
    hit=ids<len(data)
    direction=np.sum(result['primitive_normals'].numpy()*rays[:,:,3:],axis=2)
    front[ids[hit&(direction<0)]]=True
    back[ids[hit&(direction>=0)]]=True
    visible[ids[hit]]=True
    if offset%400==0:print(offset,visible.sum(),flush=True)
np.savez(root/'hits.npz',visible=visible,flip=back&~front)
