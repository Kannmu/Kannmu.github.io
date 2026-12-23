"""Read the eight geometry libraries, discarding all source shaders, lights and cameras."""
import bpy
import json
import sys
from pathlib import Path
import numpy as np

source, tmp = map(Path, sys.argv[sys.argv.index('--')+1:])
ledger = {}
for directory, prefix in [('kit',''), ('kit_1a','K'), ('spaces',''), ('spaces_2a',''),
                          ('spaces_2b',''), *[(f'world/W0{i}',f'W0{i}') for i in (1,2,3)]]:
    folder = source / directory
    bpy.ops.wm.open_mainfile(filepath=str(next(folder.glob('*.blend'))), load_ui=False)
    world = directory.startswith('world')
    manifest = json.loads((folder/('world_manifest.json' if world else 'manifest.json')).read_text('utf8'))
    if world:
        modules = [dict(id='', objects=[o for group in ['nodes','edges']
                  for unit in manifest[group].values() for o in unit['objects']])]
    else:
        modules = manifest.get('spaces') or manifest['specimens']
    missing = {o.name for o in bpy.context.scene.objects if o.type=='MESH'}
    for unit in modules:
        key = prefix+unit['id']
        xyz, corners, starts, materials, smooth = [], [], [], [], []
        v = c = 0
        for entry in unit['objects']:
            name = entry if isinstance(entry,str) else entry['object']
            ob = bpy.data.objects[name]
            missing.remove(name)
            mesh = ob.data
            a,b,n = len(mesh.vertices),len(mesh.loops),len(mesh.polygons)
            p = np.empty(a*3,'f')
            mesh.vertices.foreach_get('co', p)
            m = np.array(ob.matrix_world)
            xyz.append((p.reshape(-1,3) @ m[:3,:3].T + m[:3,3] - unit.get('layout_offset',0)).astype('f'))
            idx = np.empty(b,'i')
            mesh.loops.foreach_get('vertex_index',idx)
            corners.append(idx+v)
            start = np.empty(n,'i')
            mesh.polygons.foreach_get('loop_start',start)
            starts.append(start+c)
            sm = np.empty(n,'?')
            mesh.polygons.foreach_get('use_smooth',sm)
            smooth.append(sm)
            water = ob.material_slots and 'WATER' in ob.material_slots[0].name
            detail = any(word in name for word in ('trim','mould','cap','drip','lip','nosing','ring','band','surround','abacus','reveal'))
            floor = any(word in name for word in ('paving','tread','stair','landing','deck','sill','slab','promenade','walkway'))
            aperture = isinstance(entry,dict) and entry.get('semantic')=='SKY_APERTURE'
            stop = key=='V01' and isinstance(entry,dict) and entry.get('role')=='removable stop'
            materials.append(np.full(n, 5 if stop else 4 if aperture else 3 if water else 2 if detail else 1 if floor else 0,'i'))
            v += a
            c += b
        data = [np.concatenate(seq) for seq in (xyz,corners,starts,materials,smooth)]
        np.savez(tmp/(key+'.npz'),**dict(zip(['xyz','idx','start','mat','smooth'],data)))
        ledger[key] = dict(source=directory, meshes=len(xyz), faces=len(data[2]),
                           bounds=[f(data[0],axis=0).tolist() for f in [np.min,np.max]],
                           camera=unit.get('camera'))
        if world:
            ledger[key].update(halls=len(manifest['nodes']),links=len(manifest['edges']))
    assert not missing, (directory,len(missing),sorted(missing)[:5])
    print(directory,len(modules),flush=True)
(tmp/'parts.json').write_text(json.dumps(ledger,indent=1))
