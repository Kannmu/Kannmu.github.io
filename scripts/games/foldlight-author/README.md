# Foldlight architecture authoring

Requires Node 24 (including IEEE binary16 DataView support). From this directory:

```text
npm ci --ignore-scripts
npm run bake
npm test
```

The offline generator uses Manifold solid booleans. It makes the exposed boundary of the union, with closed ends, before using Three.js geometry and a triangle BVH to measure distances. All coordinates in the published meshes are float32 metres. Coincident surfaces within a module are not stacked decoratively. The recipe never reads a neighbour, world seed or instance coordinate. Near, middle and skyline meshes have independent closed tessellations. LOD1 and LOD2 remove detail but preserve walking and load-bearing interfaces.

## Interfaces

`KIT_MODULES` in `kit-catalog.js` is the lightweight world-facing table. ID 0 is air. The module occupies `[0,4]^3` in metres with north at `z=0`; horizontal port bits are N, E, S, W in low-to-high order. A quarter turn maps `(x,z)` to `(4-z,x)`. Flat floors meet at `y=.25`. Stairs take a low south entry and connect to a north-facing landing one cell above, with matched style and turn. The `contactTop` and `loadFoot` bitmasks sample the centres of one-metre patches; the upper load need not occupy every patch on its floor. Arch, pier, four-column, cantilever and flight interfaces are catalog properties. Independent `water` ports use the same horizontal bits; the water surface is at `.29` with `.16` bed level and `1.04` half-width. A lookout has one walk port and a guarded outlook opposite it.

`kitNavigation(id,turn)` rotates and caches each asset's floor rectangles and conservative obstacle boxes. The boxes protect walking and head clearance; they are not distance-field geometry. The lighting field uses only the final rendered LOD0 triangle surface.

## Archives

The published `architecture-preview.fkm`, `architecture.fkm` and `architecture.fks` are separate gzip streams. `loadKitAtlas(true)` returns the actual skyline mesh for immediate rendering; `loadKitAtlas(false)` returns the full atlas. Neither requires formatting vertices on the main thread. The preview descriptors for all three LOD slots point to the same skyline pages. `loadKitSDF()` loads independently. The older `loadKitMeshes()` inspection shape can be recovered from the full atlas on demand.

Atlas vertices store XYZ float32 bit patterns plus packed xyz int8 normals and a high-byte material: 0 plaster, 1 water, 4 emissive slot. Indices are absolute uint32 atlas indices. Each meshlet describes up to 64 triangles. Bounds contain min.xyz / count / max.xyz / reserved. Normal cones contain axis.xyz and minimum geometric-normal dot; nonpositive values are unsuitable for cone rejection. The culler must allow for camera parallax across the bounding volume.

The full atlas alone includes opaque surface certificates. Each `(module,LOD)` has a `(firstPatch,count)` pair in `occluderRanges`, with at most 48 patches. Each patch in `occluderPatches` occupies four float32 vec4s; the first W is the vertex count. CCW triangles repeat their first point in slot 4; convex quads use the diagonal from point 0 to 2. A quad consists of exactly two published triangles on a common axis-aligned plane sharing a reversed edge. Use only the selected LOD's range. Water and emissive materials were excluded. These records certify surface membership, not visibility: clipping, facing, screen-space coverage and conservative depth still have to be checked by the consumer.

Each module has exactly 32,768 binary16 distances in metres. Index `id*32768+x+32*(y+32*z)` samples the voxel centre `(x+.5,y+.5,z+.5)/8`. Negative is inside actual closed matter; air uses finite positive 65,504. Distances are measured to triangles, not boxes or a voxelised surface. Row intersection parity supplies the sign. Point-sampled distances are not exact between lattice sites; lighting consumers must account for interpolation and ray direction.

The tests operate on the distributed bytes. They verify welded edge pairs, winding and volumes of all nonempty meshes, cap bounds, every bearing patch, port clearance, individual stair treads and sloped underside, water sockets, entrance-to-lookout sight lines, preview vertex identity, and every meshlet bound and cone. Every voxel is checked for finiteness and the adjacent-sample distance bound. The two additional handed halls have identical N-S ports and an off-axis splayed roof aperture. The second hall reflects the first mesh across X, reversing both winding and the X normal. Their per-voxel mirrored field values are independently tested. A dome is a cut-through drum with a curved inner soffit and a closed crown; the tests trace both sides of that shell and the stairwell's cap and guardrail thickness. Independent brute-force closest-triangle and oblique-ray parity queries check a reproducible 7,168 interior and exterior samples without the bake BVH.
