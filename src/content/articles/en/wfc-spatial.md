---
title: "Walk the way home in WFC-Spatial, then check the route"
lang: "en"
date: "2026-12-31"
permalink: "/en/wfc-spatial/"
translation_key: "article-wfc-spatial"
project_page: "/gyms/wfc-spatial/"
original_post: "/zh/2026/12/31/wfc-spatial/"
---

[Open a Return run with a fixed seed](/gyms/wfc-spatial/?seed=42&task=return&complexity=2) and keep **Inspector** closed for the first lap. You start near the S ring. Your job is to reach stone 1, step into its ring, and then find a way back to S that isn't just the way you came. Move with W A S D, look with the mouse, press Esc to release the pointer. There is no floor plan on screen, which is the point: play it as someone walking into the building for the first time.

## Remember two corners before you climb

The ring around stone 1 is visible from the atrium almost immediately, a short straight line away. You walk toward it and find a railing and empty air: the gallery across the void sits on another floor, and there is no bridge where you are standing.

Resist the urge to just loop around. Do one small thing instead: on the way out, note which way the last corner turns before the ramp goes up, and which level the top of that ramp lands on. The detour may be long, but those two facts will be more useful on the way back than any sense of direction. Entering the ring does not end the run either. The prompt stays on screen: get back to S. Only stepping into the S ring finishes it.

## Line of sight is not a path

The place most people misread is the sightline. You can see the far ring directly across the atrium while a void sits between you. The floor selector splits apart the levels that overlap in the top-down view; two corridors that cross on the map can be one upstairs and one downstairs, with no connection at all.

![Two levels overlapping in the top-down view](/img/articles/wfc-spatial/two-floors.svg)

Ramps and sockets are what decide connectivity here. Where a ramp meets a corridor, and which way a socket faces, matters more than straight-line distance. On the return leg, line up the top and bottom of the ramp in your head before you trust the corridor between them.

![How ramps and sockets join different floors](/img/articles/wfc-spatial/ramps-and-sockets.svg)

## Compare the walk with the shortest route

When the run ends, open **View trajectory**. Your actual path is drawn as a solid line with the shortest route beside it, and the floors can be toggled independently. A first attempt is usually a good deal longer than the shortest path, mostly because of one wrong guess on a level that took a loop to correct. The comparison isn't there to grade you. It puts the shortcut you assumed existed next to the one that does.

![A Return run in progress](/img/articles/wfc-spatial/screenshot.webp)

## How the building gets assembled

A seed places the atrium, belvederes, bridge landings and inclined promenades. A six-face constraint solver then collapses the whole volume at once: an open face may merge two rooms sideways, or open a view through the slab above. Before each choice the solver propagates socket conflicts to prune incompatible options, then picks the cell with the smallest remaining domain. Constraints are only half the job, though. The baked collision graph has to check out: storeys need a usable cycle between them, and both rings need a route from the entrance. Rejected candidates are retried in a deterministic order, and every complexity and extent combination has a tested fallback circulation plan.

The same geometry serves two audiences. The mesh builder clips overlapping coplanar faces first, then bakes vertex occlusion into a half-metre occupancy grid. Those same slabs, rails and inclines become capsule colliders and a clearance-tested 3D navigation graph. The RGB camera uses cached directional depth shadows; normals, semantic classes and metric depth come from a separate framebuffer, so turning the camera never rebuilds the architectural shadow map.

## One building for people and policies

The [agent runner](/gyms/wfc-spatial/runner.html) runs the same task definitions and collision rules. With `sensors: []` it skips GPU readback entirely and advances on ray-based verification plus physical movement, so no camera image has to be rendered. `saveState` and `loadState` fork at any step, letting you compare two actions from an identical state. The Python SDK drives the page with Playwright; a vector batch opens independent tabs in one browser and returns results in action order.

Worth being precise about the limits. A warm checkpoint reuses geometry already present in the tab; a cold restore, pixel readback, very long histories and generation of a new chunk do not share that latency. In the optional unbounded mode, crossing a portal is physically continuous, but generating the next building slice can pause a step. A finished episode never resets itself. And keep the environment object, Inspector, verifier, traces and checkpoints out of the policy's process; a browser global is not an access-control boundary.

The next thing worth trying is a different task on the same seed. In **Relocalize** you explore, get moved somewhere you've visited, and have to find S again using route memory rather than coordinates. Put both trajectories side by side afterward and it becomes clearer which corridors in this building were actually necessary.
