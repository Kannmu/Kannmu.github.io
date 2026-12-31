---
title: "A short walk for listening to Still Tide"
lang: "en"
date: "2026-12-31"
permalink: "/en/still-tide/"
translation_key: "still-tide"
project_page: "/games/still-tide/"
original_post: "/zh/2026/12/31/still-tide/"
---

![Still Tide preview: daylight across a flooded arcade](/games/still-tide/preview.jpg)

No prompt at the start, no finish, no save. Click the view and sound comes on with the mouse locked; reload and you're back at the entrance pool. That's the whole piece: a walk built out of wet architecture, where the walls and the water both matter, and you can hear where your feet are.

## Down the steps from the pool edge

From the entrance pool, walk straight down the steps toward the first arch. On the dry rim your steps sound dull and short. Two paces into the shallow water the sound opens up: the splash trails off, and a ripple spreads out from your foot. Nothing switches when you cross the edge. The difference comes from which surface you're standing on.

WASD or the arrow keys walk, Shift moves faster, IJKL looks around. Touch is swipe left to walk, swipe right to look. Press Esc to release the mouse; if pointer lock is refused you can drag the view instead. If the system asks for reduced motion, the walking bob turns off and everything else stays.

## Stop by the shaft and let the tail finish

Through the first arch, an unclear reflection sits on the wall: not a clean mirror, but the next space cut by the doorway. Cross the threshold and the brightness changes once, because light exchanged from the neighbouring room's coarse solver arrives through the opening.

Keep going along the folded corridor to the shaft, then stop. This is the part worth listening for. The tail from the previous space doesn't cut off on the threshold or the moment your feet stop. It keeps wrapping around the walls above you and fading out.

None of this is a recorded room track being cued. Dry footsteps, splashes and drips are synthesised as you walk, and the walls and water decide where sound escapes and how far it reflects. The program fires 96 probe rays from the source to estimate escape, reflection path length and decay in two frequency bands, then feeds Web Audio's HRTF and an eight-tap feedback delay network. That's enough to hear that this room is bigger than the last. It is not a full-wave acoustic simulation, and I'm not going to call it one. Cheap enough to run in a browser tab, yes; exact to the physics of one specific corner, no.

## The bridge and the water under it

For a cleaner comparison, turn the other way from the start and enter the raised hall. Walk the bridge deck, then reload and take the water route beneath it. On a plan the two paths overlap, so the walker filters standable surfaces by the height under your feet; the walls are horizontal collision segments, and both levels stay walkable.

The building grows in 30-metre blocks that share doorways and a −0.4 m transition step at their boundaries, so you don't hit a seam when you cross one. Blocks merge into three-bay halls or quarter-circle courts. A slow distant field varies ceiling height, column spacing, opening width and skylight width, which is why the rooms keep changing without ever repeating exactly.

I didn't use per-frame path tracing for lighting. A worker merges the meshes by building and runs quad radiosity for sky, sun and light strips through six diffuse bounces, baked into the vertices. Everything else is a shortcut: doorway frustum culling, direct shadows, an approximation of water refraction, ripples that grow with your stride, and eye adaptation. Render resolution follows recent frame times, so a modest GPU can still finish a walk.

## What it deliberately leaves out

No objectives, no collectibles, no music player. The page is just the canvas; the menu and the crosshair only appear if loading fails. Distant blocks are freed whole once you're far enough away and prefetched on the way back, so the space can keep extending without pretending to be an endless world.

If you only want one comparison, stand on the pool rim for a moment and step into the water. Same room, different sound. After that, just walk and listen.
