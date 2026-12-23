"""Export the physical triangle soup with per-polygon surface IDs. Reduce distant masonry only."""
import bpy,sys,json
import numpy as np
from pathlib import Path

root=Path(sys.argv[-1])
scene=bpy.context.scene
mats=sorted(bpy.data.materials,key=lambda m:m['index'])
(root/'palette.json').write_text(json.dumps([[*m['swatch'],*m['tile']] for m in mats]))
result=[]
stats={}
for obj in scene.objects:
    if obj.type!='MESH':continue
    zone=int(obj.users_collection[0].name[:2])
    mesh=obj.data
    p=np.empty((len(mesh.vertices),3),'f')
    mesh.vertices.foreach_get('co',p.ravel())
    mat=np.empty(len(mesh.polygons),'i')
    mesh.polygons.foreach_get('material_index',mat)
    xf=np.array(obj.matrix_world,'f')
    p=p@xf[:3,:3].T+xf[:3,3]
    tri=np.empty((len(mesh.loop_triangles),3),'i')
    mesh.loop_triangles.foreach_get('vertices',tri.ravel())
    poly=np.empty(len(tri),'i')
    mesh.loop_triangles.foreach_get('polygon_index',poly)
    m=mat[poly]
    # Distant wards are shown at reduced resolution. Preserve the silhouette of
    # each kit, merging sub-pixel vertices only within its own object.
    cell={4:.91,5:.42,8:.082}.get(zone)
    if zone==4 and 'library' not in obj:cell=None
    if cell:
        p=np.round(p/cell)*cell
    t=p[tri]
    area=np.linalg.norm(np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]),axis=1)
    keep=(area>1e-6)&(m!=19)
    if zone in (4,5) and 'library' in obj:
        keep &= t[:,:,2].max(axis=1)>obj.location.z-.03
    if zone==7:
        x,y,_=t.mean(axis=1).T
        keep &= ((abs(x)<23)&(y<11))|(area>.1)
    if zone==6:
        keep &= (t[:,:,2].max(axis=1)>0)|(m==11)
    a=np.column_stack((t[keep].reshape(-1,9),m[keep],np.full(keep.sum(),zone))).astype('f')
    result.append(a)
    stats[zone]=stats.get(zone,0)+len(a)
    if 'library' in obj:assert len(a),obj.name
print('Zones',stats,flush=True)
np.save(root/'world.npy',np.concatenate(result))
