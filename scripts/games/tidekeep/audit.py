"""Reopen Tidekeep.blend in Blender and reconcile every mesh group with the source ledger."""
import bpy
import json
from pathlib import Path
import sys
from collections import Counter

ledger=json.loads((Path(sys.argv[-1])/'parts.json').read_text())
scene=bpy.context.scene
counts=Counter(o.data.name for o in scene.objects if 'library' in o)
assert counts==json.loads(scene['inventory']) and set(counts)==set(ledger)
assert Counter(v['source'] for v in ledger.values())=={
    'kit':183,'kit_1a':42,'spaces':36,'spaces_2a':24,'spaces_2b':36,
    'world/W01':1,'world/W02':1,'world/W03':1}
assert sum(v.get('halls',0) for v in ledger.values())==48
assert sum(v.get('links',0) for v in ledger.values())==104
for name,entry in ledger.items():
    mesh=bpy.data.meshes[name]
    assert len(mesh.polygons)==entry['faces'],name
    assert not any(m.name in ('STONE','WATER','SKY_APERTURE') for m in mesh.materials)
assert scene.render.engine=='CYCLES'
assert scene.camera.data.type=='PERSP'
assert len({m['index'] for m in bpy.data.materials})==31
print(len(counts),'modules,',sum(counts.values()),'instances,',
      sum(v['meshes'] for v in ledger.values()),'input meshes,',
      sum(v['faces'] for v in ledger.values()),'input faces,',
      len(bpy.data.materials),'new surfaces.')
