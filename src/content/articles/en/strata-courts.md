---
title: "Strata Courts: Steps and openings between courtyards"
lang: "en"
date: "2026-12-31"
permalink: "/en/2026/12/31/strata-courts/"
translation_key: "strata-courts"
project_page: "/games/strata-courts/"
original_post: "/zh/2026/12/31/strata-courts/"
---

This article starts with [seed 0](/games/strata-courts/?seed=0) to show how Strata Courts joins courtyards at different heights. Open the game in a browser that supports WebGPU, wait for the scene to load, and click **Enter**. Keep facing the same way and walk straight ahead with `W` or the Up Arrow. In the first few dozen metres, you go down two shallow steps, each about 16 cm high, with a stretch of flat floor between them. Stop at the bottom of the second step and go back along the same line with `S` or the Down Arrow. You can walk up both steps without a run-up.

## Shared thresholds and steps

The game measures the buildings in metres. The plot centres are offset along two axes, so the courtyards vary in size and shape. Neighbouring courtyards can also have different floor heights. The two plots share a boundary. If one floor is at 3 metres and the other is at 3.20 metres, for example, the generator sets a shared threshold between those heights. Steps on either side lead from each floor to that threshold. The two heights illustrate how the join works. The actual steps in seed `0` are generated in rises of 16 cm.

A wall opening is defined along the same shared boundary. The seed determines how many openings there are and how wide they are. Both sides use the same openings and sills, so the doorway you walk through is still there when you come back from the other side. The floor levels and upper openings along the boundary also use shared measurements. The roofs of individual courtyards can end at different heights.

## Try another seed

Press `Esc` to pause, enter a value in **World seed**, and click **Open**. Enter `0` again to return to the steps. If you walk into a pier, sidestep with `A` or `D` and check for a gap between the piers. Move the mouse to look around when it is locked to the game. When it is unlocked, drag the scene or use `IJKL` to turn. On a higher landing, look back to see what the wall you passed supports above you. The game has no minimap or way to click to travel to another spot.

In the earlier design, `sun-court` opened in the hall with a grid of recessed ceiling panels, `cistern` opened in the round hall, `terrace` led to a passage with water, and `lantern` started in a stepped court. The original project image is shown below. The current game still accepts those seeds, but it generates buildings using its current rules, so the entrance may differ from the one shown or described for the earlier design.

![Earlier Strata Courts project image with a round pool surrounded by white arches](/games/strata-courts/cover.webp)

That design placed the main stair route, landings, light wells and bridge first. A long stair could pass through several levels, and the floors opened up around the stairwell. Openings in a wall also supplied the cuts for the gallery, high windows and vault above it. Five return flights connected six levels, with a long side stair reaching the lowest level without passing through the main stair tower. The underground crossing and shoreline were generated separately, so the same crossing could overlook water or lead to a dry stone forecourt. The depth of the basins and the headroom on the return stairs limited each other.

## Daylight, exposure and footsteps

In the current browser game, the drawing and the walking controls use the same terrain data for floors, walls and steps. The renderer calculates one linear radiance value, a measure of the light reaching the view, and uses it for the red, green and blue channels to produce a grayscale image. It calculates sunlight and skylight separately. The light enters through openings such as doorways and reflects off the walls and floors. The renderer builds up that reflected light from samples. If you see speckles in a dark area, stand still for a while to give the lighting more time to settle. If the scene is too dark to see, pause and adjust **Exposure**. Adding 1 EV doubles the light value sent to the display curve while keeping the scene’s light sources the same.

To hear your steps, turn on **Footsteps** in the pause menu and choose **Resume**. The device synthesizes the sound as you walk. The earlier renderer used a single-scattering sky model and traced reflection and refraction at the water surface. The surrounding buildings and shoreline determined the direction and distance of water sounds and what blocked them. Wet treads changed the sound of a step, and the next five steps sounded progressively drier. The current **Footsteps** setting controls the sound of walking; those water scenes and sounds belong to the earlier design.
