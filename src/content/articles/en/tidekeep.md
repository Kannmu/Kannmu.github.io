---
title: "A walking route through Tidekeep’s water halls"
lang: "en"
date: "2026-12-31"
permalink: "/en/tidekeep/"
translation_key: "tidekeep"
project_page: "/games/tidekeep/"
original_post: "/zh/2026/12/31/tidekeep/"
---

Tidekeep starts at a pier. You cross a causeway, pass through a gate, climb thirty-eight steps, and arrive in a courtyard with a round pool in the middle. The first time I walked in, I stood by that pool for a few seconds looking for an arrow. There isn't one, and you don't need it: both sides of the pool reach the north gate. Pick either and keep going.

What follows is not a tour of everything in the castle. It's one route I've walked enough times to trust, plus a few notes on how the thing under my feet actually works.

![Tidekeep in motion](/img/articles/tidekeep/screenshot.webp)

## A route that works

Go up to the courtyard, walk either side of the round pool, and take the north gate into the main water hall. That hall is the real junction of the keep — every time I lose my bearings I end up back in it.

Head for the west stairs first. They lead down to the twin pools and the ribbed hall. The twin pools live up to the name: water covers most of the floor, and the pool beds use their own mosaic material, which reads clearly against the tiled walkways around them. The ribbed hall is narrower, with ribs across the ceiling and serpentine columns that separate themselves from the lime-plaster walls. Once those two rooms are done, return to the main hall and take the switchback stairs on the north side up to the moon gate hall. From there, east leads to the high pool hall; north leads out to the sea terrace. Looking back from the terrace, the rooms you just walked through are all stacked below you.

There is no fast travel and no loading screen between these spaces. Walkable ground comes to about 7,483 square metres, and the edge of it is the edge of the map. The tower crown, the distant curtain wall, and the ships offshore are scenery. You can see them; you cannot get to them.

## Controls, and the place you left off

WASD or the arrow keys move you, Shift speeds things up, C lowers the view. The mouse looks around; if the browser hasn't captured it, click the canvas, drag, or use IJKL. Escape pauses. On touch screens, the left side slides to move and the right side drags to look, with sprint and pause toggled from the top right corner. A standard gamepad works with both sticks, along with the usual start button.

The part I like is small but well done: the browser remembers where you were standing. Foot position on x, y and z, plus the heading and pitch of your view, are stored as five numbers in `gameStorage('tidekeep')`. Chinese and English share the same record, so switching language doesn't throw you back to the pier. Loading isn't a blind restore either — the position is checked against the collision grid to confirm the floor height is still valid there. Only when there's no usable record, or the stored spot is no longer reachable, do you start again at the pier.

## Why the stairs don't cut the view

The climb from the courtyard to the moon gate hall involves several flights. Cutting to a new scene at each landing, or letting the camera jump once a flight finishes, would break the sense of walking. Tidekeep avoids the problem by never changing scenes at all. The engine checks walls and floor slabs against a separate grid — walls and floors are rasterised on a 10 centimetre horizontal grid, with step height and body clearance validated first. Movement is subdivided by distance, slides along walls per axis, and keeps track of the current floor level. So as you climb a step, the view rises with it and never pauses in between.

Once you're indoors, the lighting is essentially fixed. The light and shade on floors and walls isn't computed live in the browser; it was baked ahead of time with Cycles on an RTX 5080 at 384 samples — direct and indirect diffuse light, saved into 4096 × 4096 lossless lightmaps. That's how the soft bounce under the ribs survives, and why one material's colour can bleed into its neighbours. It also makes the runtime cheap: the browser rasterises the real meshes and reads fixed lighting, material maps and sectors. The trade-off is that the light cannot move. The sun doesn't set here. To keep the download manageable, UV space goes to nearby faces first, distant geometry is vertex-merged, and the whole scene packs down to about two million triangles and roughly 24 MB.

Water is the one part that feels alive, and even that is a trick. Reflections are drawn from a mirrored view at lower resolution, which is why the pool's reflection always looks a little softer than the stone around it. Sky, fog, gloss and the water surface are all shader approximations. There is no ray tracing in the browser.

## Where it stops

Running it needs WebGL 2, 4096 pixel textures, WebP and DecompressionStream, and pulls about 24 MB of static content on entry. Hardware acceleration helps the frame rate noticeably. Because all the lighting is baked, a puzzle that opens a door and spills new light into a room isn't really on the table. Because the map has edges, the outer walls and the sea stay background.

The reason I wrote this route down is simple: so the next person doesn't stand at the round pool wondering. Take the west stairs for the twin pools and the ribbed hall, come back and climb to the moon gate hall, then finish on the sea terrace. Whatever time is left is best spent on the seams — the pool mosaics and the serpentine columns are where the baked lightmap shows the most care.
