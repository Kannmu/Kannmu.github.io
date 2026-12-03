# Strata Courts architecture authoring

Requires Node 24. From this directory:

```sh
npm ci --ignore-scripts
npm run bake
npm test
```

The offline Manifold model keeps complete flat render slabs separate from intersecting arches and columns, so each rectangular slab face is two triangles. An independent CSG pass produces the closed union surface for distance and sealed-face baking. Both representations include reveals and undersides. Socket dimensions, stair treads, corbel profile and the sail-vault formula are shared with `kit-navigation.js`. LOD0/1/2 main arches and columns use 24/16/8 segments; windows and corbels use 16/12/8. The 2 mm column insertion is removed by the Boolean union. LOD0 carries actual one-segment bevels on capitals and keystones. Coordinates are unified to a micron before rounding to the final Q16 grid: numerical noise at a quantization tie must not crack a welded edge. Render normals are area-weighted over incident faces within 38 degrees at the same position/material. Flat walls retain sharp creases.

## Module space

Local coordinates occupy `[0,4]^3` metres. North is `z=0`; a quarter turn maps `(x,z)` to `(4-z,x)`. Flat floors meet at `y=.25`, the ceiling/beam baseline is 3.75, and the wall is .28 thick. Columns are centred at .4 and 3.6 with .56-wide capitals and bases. Open arch cross-sections do not change with style. A water branch has a .29 surface and a .04 bed. The usual half-width is 1.04; a stair-to-water socket is 1.48. A 2 mm gap separates the optical bed from the lower water boundary; an exact ray skipping water still finds the bed.

IDs 0..112 retain their original roles. Rotate 113 (corner bay) and 114 (quarter sail) to assemble an 8 m span with no intermediate floor or central post. The switchback uses 115 (low half flight), 116 (2.25 m quarter-turn platform), 117 (return half flight) and 118 (short upper exit). The upper endpoint meets the next .25 m deck with one step. The two opposite runs and two rear platforms occupy a 2 by 2 footprint; the total level rise is 4 m. `contactTop` and `loadFoot` sample the centres of 1 m patches.

## Published archives

**`architecture.fkm`**: one progressive file. Its first four little-endian u32 words are `0x33474b46`, version 1, compressed preview length, compressed detail length. Two independent gzip packets follow: LOD2 then LOD0+1. Detail offsets already refer to the final concatenated arrays; LOD2 triangles are not downloaded twice. `loadKitAtlas(true)` resolves after the first packet without waiting for the second. `loadKitAtlas(false)` resumes the same response and returns the complete atlas. `unpackKitMeshes(atlas)` is CPU inspection only.

- Vertex = two u32 words: `X | Y<<16`, `Z | octX<<16 | octY<<24`. Positions are UNORM16 times 4 metres; octahedral components are signed bytes divided by 127. Material is constant per draw page.
- `pages`: first absolute u32 index and index count; `lods[id*12+4*l]`: first page, number of pages >16 triangles, number <=16, total triangles. Pages group by boundary, material, dominant geometric normal and Morton position. The bucket is 16, 32 or 64 triangles. Do not assume bucket order within the module.
- `pageMeta`: bits 0..5 indicate that the entire page is on the respective external plane (N,E,S,W,down,up), bits 8..15 material (0 plaster, 1 water, 4 emissive), bits 16..23 bucket. `moduleMasks[id]` certifies complete opaque face area in **all three** LODs. A wall with a window cannot seal its neighbour. Rotate horizontal bits before testing.
- `pageBounds`: min.xyz, triangle count, max.xyz, reserved; `normalCones`: axis.xyz, minimum geometric-normal dot. `lodErrors[id*3+l]` is the maximum measured two-way LOD0 surface deviation over vertices and triangle centroids (monotonic in LOD; not an exact Hausdorff certificate).

**`architecture.fks`**: gzip stream of R8 SNORM values. `loadKitSDF()` returns an `Int8Array`. Index `id*32768+x+32*(y+32*z)` samples the lattice vertex `(x,y,z)*4/31`, including both cell boundaries. Multiply by `2/127` for metres; negative is inside matter, distances saturate at +/-2 m. The bake measures distance to the final quantized LOD0 union triangles, not navigation boxes. The maximum unsaturated scalar rounding error at a sample is 1/127 m; interpolation introduces extra error away from samples.

**`architecture.fkb`**: separate gzip stream, loaded by `loadKitBVH()`. GPU-facing `roots`, `nodes`, `triangles` are u32 arrays. Root is a node index or `0xffffffff`. Each BVH4 node stores four triples: `[minX|minY<<8|minZ<<16|maxX<<24, maxY|maxZ<<8, ref]`; outward-rounded AABBs use 4/255 m per unit. A null child has ref `0xffffffff`. Internal refs are absolute node indices. A leaf sets bit 31; bits 24..30 are the triangle count and bits 0..23 are its first triangle. Each triangle occupies five u32 words (ten sequential u16 values: `A.xyz,B.xyz,C.xyz,material`). Positions match the raster UNORM16 vertices exactly. The archive is independent of the full mesh download.

## Verification

The author tests decode the distributed bytes. They check oriented welded half-edges, signed volume, all bearing/footing patches, all navigable ports and floor rectangles, stair rise/soffits, water and bed hits, lookout lines, mirrored light wells, progressive LOD identity, every meshlet bound and cone, and all 32 cubed field adjacency constraints. An independent closest-triangle / oblique-parity oracle checks 64 reproducible samples per nonempty module. The separate project geometry/packing tests also compare BLAS triangles with the exact packed LOD0 multiset and check conservative page masks.
