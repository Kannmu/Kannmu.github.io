---
title: "Two ways to look around the Bannered Mare"
lang: "en"
date: "2026-12-31"
permalink: "/en/2026/12/31/skyrim-interiors/"
translation_key: "skyrim-interiors"
project_page: "/games/skyrim-interiors/"
original_post: "/zh/2026/12/31/skyrim-interiors/"
---

The page opens on the Bannered Mare. For the first half second the picture is coarse — you can already make out the tables and the bar, nothing more. Around two seconds in, the wood grain, the lanterns and the light on the floor tighten up. Now press V: the camera drops from above the roof to eye level, and you are standing in the middle of the tavern, able to walk from the door to behind the counter.

![Skyrim Interiors poster](/games/skyrim-interiors/poster.webp)

## Two views, switched with V

**Diorama** treats the room as a model you can turn in your hand. Left drag rotates, right drag pans, the wheel zooms. Rotate to the side and the outer wall and roof nearest the camera fade out, exposing the furniture plan inside. That is a feathered cutaway, not a wall that has been removed.

Press **V** to enter **First person**: the near shell stops fading, the camera sits at 1.60 m eye height, WASD walks and Space hops. Esc opens a menu with volume, brightness and the feather range of the cutaway. If the browser hasn't captured the mouse, hold the left button and drag to look around — that fallback stays available the whole time.

## Preview first, detail after

A full scene is not small: about 61 MB for the tavern, 60 MB for Dragonsreach, 54 MB for the temple, music included. So the page loads a preview first — scene metadata, collision data, lighting and the first point batch, under 2.8 MB in total. That preview is already walkable; you don't wait for the high detail.

Once you are inside, up to three slices of detailed points and atlases stream in at once. Decoding happens off the main thread in a Worker: rANS decompression through WASM, culling by view frustum and transparent cut, then depth counting sort on what remains. The GPU holds it in pages of 2048 points. Preview and detail share the same sort, so the handover isn't a hard swap — it is forty frames of shifting weight from one to the other.

Changing scenes cancels any requests still in flight, terminates the Worker and releases the GL resources it held. If the detail download fails, the menu offers a retry and the preview keeps working.

## Walls that fade aren't doors

What fades in Diorama is only the shell. Movement runs on a second, completely invisible mesh: a Recast navmesh in right-handed metres, with a 1.60 m eye height, a 3.75 m/s jump velocity and 12 m/s² gravity. Even the horizontal part of a jump is constrained by the navmesh, so you can't hop off the map.

That navmesh ships in the preview package, which is why the cutaway and the rendering are independent concerns. Turning cutaways off in First person leaves the wall where it was, and a wall hidden so you could see the room from outside never becomes a gap you can walk through. Stairs, connected edges and jumps have their own regression cases — 35 stair round trips at the moment.

## Where it still drops

Local numbers came from Windows Chrome on an RTX 3050 Ti at 1280×720. Preview and detail times: tavern 474 ms / 2.1 s, Dragonsreach 162 ms / 2.0 s, temple 271 ms / 2.4 s. Walking sat between 56 and 60 FPS; scene transitions dipped to 46. Explicit texture and buffer allocations in GL ran 112–137 MB.

The known weaknesses are written down too: rocks and props look soft up close, the upper stretch of the back stair in Dragonsreach lies against a wall and is very dark, and both the view transition and walking in Dragonsreach fall under 60 FPS. The entrance comparison is against a single older high-detail screenshot with no full blind test, so it isn't a global quality claim.

On the browser side you need WebGL 2, WebAssembly, module Workers and a maximum texture size of at least 7168 pixels. Each scene plays one track from the original soundtrack, looping after you enter; with volume at zero nothing is downloaded. The next steps are more cells, and getting those few transitions back above 60 FPS.
