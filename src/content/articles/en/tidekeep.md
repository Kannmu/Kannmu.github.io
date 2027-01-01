---
title: "Tidekeep: From the south pier to the sea terrace via the twin pools"
lang: "en"
date: "2026-12-31"
permalink: "/en/tidekeep/"
translation_key: "tidekeep"
project_page: "/games/tidekeep/"
original_post: "/zh/2026/12/31/tidekeep/"
---

Tidekeep is an island castle you can explore on foot in first person. This route starts at the pier on the south end of the island, goes down to the twin pools and the ribbed hall, then comes back through the main water hall and takes a different stairway up to the moon gate hall and the sea terrace.

![Tidekeep’s start menu in Chinese, with the causeway and gate in the background](/img/articles/tidekeep/screenshot.webp)

## Enter the island and look around

Click **Enter the island** to start. On a keyboard, use WASD or the arrow keys to walk, hold Shift to run, and hold C to lower the view. Move the mouse to look around. If the view stays still, click the game canvas to let the browser capture the mouse. You can also drag on the canvas or look around with IJKL. Press Esc to pause and click **Continue** to return to the game.

On a touchscreen, slide on the left side to move and drag on the right side to look around. Use **Run** and the pause button at the top right. On a standard gamepad, use the left stick to walk and the right stick to look. Press the left stick to run, or press Start to pause or continue from the menu.

## Walk from the courtyard to the twin pools and ribbed hall

From the south pier, cross the causeway, pass through the gate, and climb the 38 steps to the main courtyard. There is a round pool in the middle. Walk around either side to reach the north gate. The main water hall is just through that gate. Take a moment to get your bearings here, since the route uses two different stairways from this hall.

Start with the stairway going down on the west side of the main hall. It leads to the twin pools and the ribbed hall. The two pools take up most of the floor in the first hall. The mosaic at the bottom of the pools uses a different material from the tiles on the walkway. The ribbed hall is narrower. Look up to see the raised ribs across the ceiling, and look along the walls to see the serpentine columns against the lime plaster.

## Go up to the moon gate hall and the terrace

After visiting both rooms, take the west stairs back to the main water hall. This time, take the switchback stairs on the north side. The stairs change direction at the landings. Keep climbing to reach the moon gate hall. For a detour to the high pool hall, go east and then return the way you came. To finish the route, go north from the moon gate hall to the sea terrace. Turn towards the castle from the terrace. The rooms you passed through sit below you.

The courtyard, stairs, and water halls are all part of one scene. You can walk from room to room without fast travel or a loading screen. There are about 7,483 square metres of walkable ground. The tower crown, distant curtain wall, and ships offshore are scenery. The walkable map ends before you can reach them.

## How the browser restores your position

The browser keeps five numbers on your device using `gameStorage('tidekeep')`: the x, y, and z coordinates of your feet, and the two angles of your view, yaw and pitch. These are the angles for looking from side to side and up or down. The Chinese and English pages use the same record, so you can switch languages and continue from the same spot.

When the game reads the record, it checks the floor height in the collision grid to make sure there is still somewhere to stand at that position. If the record is missing or the place it points to is no longer reachable, you start at the pier.

## Stairs, indoor lighting, and reflections

A separate grid tells the game where you can stand and where walls block your movement. During preparation, walls and floors are mapped onto a horizontal grid with 10 centimetre cells. Step heights and the space needed for a person to pass are checked at that point. While you walk, the game divides the distance into small moves and checks the two directions separately. This lets you slide along a wall and keeps you on the same floor where levels overlap. The camera rises and falls smoothly as you go up or down the steps.

The diffuse lighting on the walls and floors is worked out ahead of time. Cycles on an RTX 5080 uses 384 samples to calculate direct and indirect diffuse light, which is stored in a 4096 × 4096 lossless lightmap. The lightmap keeps both the soft light that bounces under the vaults and the colour that light picks up as it bounces from one material to another. In the browser, the renderer draws the actual triangle meshes, uses sectors to decide which batches to draw, and reads the fixed lighting and material maps. The light stays fixed. The sun does not set, and there is no effect like a room growing brighter when a door opens.

To keep the download manageable, nearby surfaces get priority when assigning space in the lightmap, and vertices in distant geometry are merged. The scene contains about two million triangles and loads about 24 MB of static assets when you enter. Tidekeep needs WebGL 2, support for 4096 pixel textures, WebP, and `DecompressionStream`. Browser hardware acceleration can improve the frame rate.

The water reflections do change as you look around. The browser draws the scene again from a viewpoint mirrored across the water, at a lower resolution. This makes the reflection look softer than the stone around it. Shaders approximate the sky, distant fog, gloss, and water surface. The browser does not use ray tracing. At the twin pools, try turning the view along the edge of a pool to compare the soft reflection with the tiles beside it.
