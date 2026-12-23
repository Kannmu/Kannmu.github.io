"""Read the eight geometry libraries, discarding all source shaders, lights and cameras."""
import bpy
import json
import sys
from pathlib import Path
import numpy as np

source, tmp = map(Path, sys.argv[sys.argv.index('--')+1:])
ledger = {}
stops = {}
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
            label=name.split('.')[-1].lower()
            indoor=key in ('V01','V04','V06','V07','V18')
            def has(words):
                return any(w in label for w in words.split('|'))
            semantic=entry.get('semantic') if isinstance(entry,dict) else None
            if semantic=='WATER' or (ob.material_slots and 'WATER' in ob.material_slots[0].name):
                mat=3
            elif semantic=='SKY_APERTURE':
                mat=18 if indoor else 5
            elif indoor and entry.get('role')=='removable stop':
                # Stops occur in the manifest in portal order. Keep the other exits closed.
                index=stops.get(key,0)
                stops[key]=index+1
                mat=19 if index in {'V01':[0,1,2],'V06':[0,1],'V04':[0],
                                     'V07':[0,1,2],'V18':[0]}[key] else 29
            elif has('cap|coping|nosing|lip|abacus|trim|collar|reveal|surround|mould|drip|band|ring|handstone|course|bracket'):
                mat=25 if indoor else 2
            elif has('shaft|mullion|column|pilaster|respond|pier|plinth'):
                mat=26 if indoor else 17
            elif has('paving|tread|stair|landing|deck|sill|flag|promenade|walkway|terrace|approach|incline|passage raft|riser'):
                mat=(30 if key in ('V07','V04') else 23) if indoor else 1
            elif has('pool|bed|drain|spill|weir|channel|dado|flume|kerb|seat|submerged|toe'):
                mat=24
            elif indoor and (entry.get('role')=='crown' or has('archivolt|vault|pendentive|soffit|lunette|head|rib|tympanum')):
                mat=27
            elif indoor:
                mat=28 if has('mass|wall|bank|jamb|return|parapet|rock|panel|cheek|retaining') else 9
            elif has('rock|abutment|foundation|bank|raft|stylobate|podium'):
                mat=6
            else:
                mat=0
            materials.append(np.full(n,mat,'i'))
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
