---
title: "White Vault: Walking, ripples and sound in shallow water"
lang: "en"
date: "2026-12-31"
permalink: "/en/white-vault/"
translation_key: "white-vault"
project_page: "/games/white-vault/"
original_post: "/zh/2026/12/31/white-vault/"
---

![Rows of stone columns in a flooded hall, with daylight coming through the arch at the far end](../../../assets/catalog/white-vault.webp)

Open [White Vault](/games/white-vault/) and start on a stone step outside the hall. Hold W to walk through the doorway. You cross dry stone, descend steps that disappear under the surface, and reach the bottom of the pool. You can use the same controls to walk back out. This article explains how foot height changes walking speed, how footsteps make ripples and sound, and how the game loads the next stretch of halls as you walk.

## Foot height and walking speed

`depth(f, x, y, z)` gives the depth of the walker’s feet below the water. It checks the pools in the current scene to see whether `(x, z)` is within a pool’s footprint and whether the foot height `y` is below the surface and at or above the bed, with a small tolerance at the bed. When those conditions hold, it returns the distance from the feet to the surface in metres. Everywhere else the depth is zero.

The formula below gives the target speed while pressing one movement key. `wet` is the depth from `depth()`. The implementation also scales the input so pressing two movement keys does not make diagonal movement faster.

```
speed = (run ? 4.95 : 2.68) / (1 + 0.96 * wet)
```

On dry ground the walking speed is 2.68 m/s, or 4.95 m/s while holding Shift. Pools usually have three or four treads down to the bed and reach about 0.6 m deep. With `wet` at 0.6, the denominator is about 1.58, so the speed on the bed is about 63% of the dry-ground speed. It rises smoothly as you walk into shallower water. The deepest water is about knee-high, so your feet stay on the pool bed and there is no swim control to switch to.

![A section diagram showing dry stone, steps into the pool, the pool bed and a bridge above the water](/img/articles/white-vault/depth-section.svg)

`support()` finds a height for the walker’s feet. It uses a disc with a radius of 0.22 m to find the highest stone surface below the feet and the lowest obstruction above them in the same CSG geometry. Here CSG means building up or cutting away simple shapes. Columns use circular sections, arches use arcs, and stairs use a separate block for each tread. The current code allows a step up of at most 0.205 m or a step down of at most 0.38 m. It also requires more than 1.78 m of clearance above the footing.

On the bridge or gallery in the diagram, the feet rest on a stone surface above the water. The horizontal position is still inside the pool’s footprint, but `depth()` returns zero because the feet are above the surface. With these two checks, bridges, stairs and pools can overlap in plan. Movement is also broken into segments of at most 0.052 m. If a segment hits a column, the walker tries the x and z movements separately. This allows sliding along the surface and helps prevent movement through thin stone.

## How a footstep starts a ripple

`shallowWater()` in `water-state.mjs` keeps a 96 × 96 grid. Each cell covers 0.7 m on a side, and the full grid is about 67 m across. A footstep in water deeper than 0.02 m adds velocity to the 7 × 7 cells around it and marks those cells `active`. The amount added follows a Gaussian weight of `exp(-(dx² + dz²)/4)`, where `dx` and `dz` are offsets from the footstep in cells. Cells farther from the footstep get a smaller change in velocity.

![Shallow-water grid diagram showing a footstep adding velocity to nearby cells and marking them active](/img/articles/white-vault/ripple-field.svg)

On each frame, `step(dt)` splits the elapsed time into up to four substeps. It scans the grid and updates the height and velocity of active cells. The four-neighbour Laplacian uses the heights in the cells above, below, left and right in the grid to calculate the change at the current cell. Damping makes the motion die down. When both height and velocity fall below their thresholds, the cell is marked inactive and skipped on the next update. The grid still gets scanned when the water is still. A new footstep in water moves the grid by whole cells to keep it near the walker, dropping waves outside the window.

The diagram shows two outputs, a grayscale texture and `signal()`. In the current game, `texture()` can make a 96 × 96 grayscale texture, but the shader receives only `signal()`. The signal carries the latest footstep position, peak energy and a timestamp. The shader draws circular ripples from distance to the footstep and render time, using the energy to set their strength. To see them fade, walk down the steps, take a few steps in the water, then stop and look down at where you stepped.

## How the game makes splashes and echoes

`acoustic.mjs` sends 96 rays from the ear position in a worker and follows up to three bounces per ray. It estimates the average distance between hits, the fraction of reflections that continue, and how quickly sound decays in two frequency bands. Those estimates feed an eight-tap reverb, which mixes eight delayed signals. The game also checks whether a reflection path is blocked by stone and keeps up to five early echoes.

Near water, the game selects the three points along the shore with the highest gain. Each point has its own `AudioWorklet` with 12 damped bubble resonators. Random bubble sizes give them different pitches. In water, the stone heel sound is scaled by <code>1 &#45; wet × 0.91</code>. This `wet` is a measure of wetness calculated from depth for the sound. A short splash is added, and the depth sets the number of droplet impulses. Press Esc to pause, change **Volume** or switch **Sound** off, then click **Resume**.

## How the scene changes as you walk

The scene uses no mesh models. Each chunk is a list of shapes measured in metres: boxes, cylinders, arches, domes, groins where vaults cross, sloped copings and pools. Rendering, collision, lighting and sound use the bins from `field()` to find the shapes nearby. When you pass through a doorway, you walk into the next hall in the same world. There is no preset map edge. The game generates each region from its coordinates, so the same position gives the same hall. There are no climbing or save controls.

`buildWorld()` uses a spacing of 70 m and produces a 7 × 7 neighbourhood of halls and connecting streets. It uses `yield` after each row so the browser can build one row per frame while the walker stays in the old scene. Once the walker is more than 14 m from the scene origin along x or z, `refresh()` starts rebuilding it. Lighting is also updated in batches. Each chunk has a 32 × 32 radiance page, and the old and new static lighting blend during the change. Generating the geometry and updating the light still take work, so there may be a brief hitch as you cross several chunks.

The scene is drawn with WebGPU compute pipelines. If the browser or GPU cannot use WebGPU, the page shows the requirements. There are no baked textures or models to show as a fallback.
