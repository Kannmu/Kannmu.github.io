---
title: "Still Tide: Sound by the pool, through the arches and under the bridge"
lang: "en"
date: "2026-12-31"
permalink: "/en/still-tide/"
translation_key: "still-tide"
project_page: "/games/still-tide/"
original_post: "/zh/2026/12/31/still-tide/"
---

![Still Tide preview: daylight over a shallow pool and a row of arches](/games/still-tide/preview.jpg)

Still Tide is a first-person walking game that runs in the browser. You start by a pool. Walk through the first arch to a corridor and a shaft, or turn the other way to reach a raised hall with a bridge and a water route beneath it. There are no objectives, collectibles or finish line. The game doesn't save how far you've walked, so you can reload to start at the pool again and repeat the same route.

## Walk down the steps from the pool edge

Click the view to turn on sound. The browser will also try to lock the pointer so that moving the mouse turns the view. Press Esc to release it. If the browser can't lock the pointer, hold down the mouse button and drag to look around. Use WASD or the arrow keys to walk, hold Shift to move faster, or use IJKL to look around. On a touchscreen, drag on the left side to walk and on the right side to look. If reduced motion is on in your system settings, the view won't bob as you walk. You can still hear the water and see the other effects.

From the entrance, head straight toward the first arch. Take a few steps on the dry rim and listen for the short, dull sound of each footfall. Then walk down the steps into shallow water. Each step makes a splash with a short tail, and a ripple spreads out from where your foot lands. The sound changes as soon as you step onto a different surface, with the same controls throughout.

## Listen for the sound to fade by the shaft

As you pass through the first arch, look back at the water near the wall. The doorway limits the reflection to part of the neighbouring space. Notice how the view gets brighter or darker as you cross the threshold. The program calculates the neighbouring room's lighting at a lower resolution and passes some of that light through the opening according to its size.

Follow the corridor around the bend to the shaft, then stop. Listen to how long the last footstep remains audible. The sound reflected in the previous space keeps fading after you've crossed a doorway or stopped walking.

The program creates the sounds of dry footsteps, splashes and drips as you walk. The walls and the water affect where sound reaches you from and how far it travels after reflecting. The program casts 96 rays from the listening position to estimate how much sound escapes, how far the reflections travel, and how quickly the sound fades in two frequency bands. Web Audio uses HRTF to adjust the signal at each ear according to the direction of the sound. An eight-line feedback delay network uses repeated delays to produce the fading tail. This lets you hear differences between rooms at a cost the browser can handle. The calculation approximates the sound in any given corner of a hall; it doesn't solve how the full sound wave travels.

## Walk above and below the bridge

Reload to return to the pool rim. Walk in the opposite direction from the first arch to reach the raised hall. Walk across the bridge deck first, then return to the entrance and take the water route under the bridge. The two paths overlap when viewed from above. To decide which surface you can stand on, the game checks the height of your feet. That keeps you on the right level above or below the bridge. Walls are represented by collision lines on the floor plan.

The buildings are generated in 30-metre blocks. Neighbouring blocks share doorways and a −0.4 m transition step, so the two sides line up. Blocks can also join into three-bay halls or quarter-circle courts. Ceiling height, column spacing, and the widths of openings and skylights vary gradually with position. Once you move far enough away from a group of rooms, the game frees it and prepares it again as you approach. It only keeps the area around you loaded.

## Lighting and rendering

A background Worker joins the meshes for each building and uses quad radiosity to calculate indirect light from the sky, sun and light strips. After six diffuse bounces, it stores the result at the mesh vertices so it can be used when drawing the room. The renderer limits the view through each doorway to the visible area. It also draws direct shadows, approximates water refraction, spreads ripples from footsteps and adjusts to changes in brightness. The render resolution adapts to how long recent frames took to draw, which reduces the load on slower graphics cards.

The page needs WebGL 2 and module Workers. During play it shows the canvas alone, with no menu, crosshair or music player. If the scene fails to load, the page shows instructions and a link back to the games directory.
