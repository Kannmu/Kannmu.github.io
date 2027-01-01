---
title: "What changes when you step into White Vault’s pools"
lang: "en"
date: "2026-12-31"
permalink: "/en/white-vault/"
translation_key: "white-vault"
project_page: "/games/white-vault/"
original_post: "/zh/2026/12/31/white-vault/"
---

![White Vault's nave: rows of stone columns standing in knee-deep water, light coming through an arch at the far end](/img/articles/white-vault/catalog.webp)

White Vault opens on the first tread outside a hall. Through the doorway you can see water pooled inside, columns rising out of it, a gallery running around the nave above. Hold W and you walk onto dry stone, then down treads that disappear under the surface, then along the basin bed. It is the same key the whole way. There is no swim mode to switch into.

I want to write down the water side of that: why you slow down, where the ripples come from when you stop and look down, and what I gave up to keep an endless floor from eating memory.

## Two answers from the same stone

Walking speed depends on one number, returned by `depth(f, x, y, z)`. It does not ask whether the walker is "in a pool". It loops over the pool volumes in the current field and checks three things at once: the point `(x, z)` lies inside the pool's footprint, the foot height `y` is below the water surface, and it is not below the basin bed. If all three hold it returns surface minus foot; otherwise zero.

Speed just multiplies against it:

```
speed = (run ? 4.95 : 2.68) / (1 + 0.96 * wet)
```

That is 2.68 m/s walking, 4.95 m/s with Shift. A pool descends three or four treads to a bed, so the deepest point is around 0.6 m and you move at a little over half speed. Toward the edge the factor climbs back continuously. Nothing toggles.

![Section diagram: one set of keys crosses dry floor, steps, basin bed and a bridge over the pool; wet is positive only when the foot is below the waterline](/img/articles/white-vault/depth-section.svg)

Finding the foot is a separate job, done by `support()`. It treats the walker as a vertical disc of radius 0.22 m and solves the same CSG geometry for the highest surface under it and the lowest ceiling over it: shafts are circular sections, arches are arcs, stair treads are individual blocks rather than a ramp. A surface only counts if it is within 0.38 m of the current height and leaves 1.78 m of headroom.

So on a viaduct spanning a pool, or on the gallery around the nave, the foot sits above the waterline and `depth()` returns zero. On the floor plan you are over the pool; in the speed formula you are on dry ground. Because the two checks are independent, bridges, stairs and basins can be stacked arbitrarily without special cases. Movement is also split into steps of at most 0.052 m, and a blocked step retries along x and z separately so you slide along a pier instead of tunnelling through thin stone.

## Ripples live in a sparse height table

A footfall in water triggers `shallowWater()` in `water-state.mjs`, a 96×96 table at 0.7 m per cell, roughly 67 m on a side. Instead of writing one value at the foot, it injects velocity into the 7×7 cells around it with a Gaussian weight of `exp(-(dx² + dz²)/4)` and marks them active.

![Shallow-water simulation: footfall injects velocity, only active cells run the Laplacian, and the result becomes a texture and a signal for surface rendering](/img/articles/white-vault/ripple-field.svg)

Each frame `step(dt)` walks only the active cells, pushes surface height with a four-neighbour Laplacian, applies damping, and subdivides long frames into at most four substeps. When both height and velocity fall under a threshold, the cell is cleared and never visited again. Still water costs nothing, which is the best trade in the whole thing.

The grid origin follows the walker in whole cells, and waves crossing the window boundary are dropped. Nobody is going to walk back to find a ripple forty metres behind them. Output is a 96×96 grayscale field texture plus `signal()`: the latest impulse position, peak energy and timestamp. Right now the renderer only consumes the signal: the fragment shader draws radial rings by distance and time, with amplitude taken from energy. The field texture is generated and recentred every frame, ready for real slopes to perturb the normal, but not yet wired in.

Sound is separate. `acoustic.mjs` runs in a worker: 96 rays from the ear, three bounces each, measuring mean free path, reflection survival and decay in two bands, which give an eight-tap diffuse reverb and up to five early reflections from visible facets. Near water it keeps the three shore points with the highest gain, each driving its own AudioWorklet of twelve damped bubble resonators. Stepping in, the stone heel impact is scaled by <code>1 &#45; wet × 0.91</code> and replaced by a short splash whose depth sets the number of droplet impulses.

## Stone that is computed, not stored

There are no meshes. A chunk is a list of analytic solids: boxes, cylinders, arches, domes, groins, sloped copings and pool volumes, in metres. Rendering, collision, lighting and acoustics read the same `field()` bins.

That creates an immediate problem: the world does not end. `buildWorld()` uses a 70 m stride and regenerates a 7×7 neighbourhood of halls and streets around the walker, yielding one row at a time so the page can bake between frames. Past 14 m from the chunk origin the scene is rebuilt. Lighting is batched too: a bounded slice of the static transport solve per frame, stored into a 32×32 radiance page and cross-faded across a boundary.

The price is a hard WebGPU requirement. The image comes entirely out of compute pipelines, and there are no baked textures or models to fall back on.

## What it still refuses to do

No swimming, no climbing, no save. A pool is shallow enough that the bed is always underfoot, so slowing down is penalty enough. Doorways are walkable but lead to another hall, not another map; every region is a deterministic function of coordinates, so the same point always gives the same hall.

Two things bother me. The simulated field still does not shade the water; what you see is mostly procedural rings modulated by one energy scalar, and the shape of the grid is thrown away. And `refresh()` re-bakes the field on a chunk change, which causes a hitch even with cross-fading. The next step is to get that 96×96 table into the shader.
