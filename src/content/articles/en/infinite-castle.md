---
title: "Infinite Castle: inspecting doorways with Face sockets"
lang: "en"
date: "2026-12-31"
permalink: "/en/infinite-castle/"
translation_key: "infinite-castle"
project_page: "/games/infinite-castle/"
original_post: "/zh/2026/12/31/infinite-castle/"
---

This article uses the Lantern Court seed in Infinite Castle to compare **Game lighting** and **Face sockets** at one doorway and inspect the join in the debug panel. The castle is generated in chunks. If a covered walk and a stair leave differently shaped openings on the face they share, the two pieces might meet at a ledge that hangs in midair. The generator requires sockets to agree when it picks pieces.

## Look at a doorway in Lantern Court

[Open Lantern Court](/games/infinite-castle/?seed=lantern-court) and click **Enter the Castle**. With **Game lighting** still on, walk up to a doorway you can pass through and aim the crosshair at the join beside the opening. Press `Esc` to pause. Under **Render view**, choose **Face sockets** in the **World** group, then click **Resume**. Keep looking at the same spot and use the legend to read the colors near the join. **Covered walk** and **Stair** have their own colors. Close to a shared face, the **Mismatch** color means the two pieces declare different socket types. If the neighboring chunk has yet to load, look for the separate **Unloaded** color and check again once the chunk arrives.

![Infinite Castle cover art showing lanterns along galleries and walkways](/games/infinite-castle/cover.webp)

Switching views keeps the castle and your camera position. There are 27 inspection views in addition to **Game lighting**. Each uses the regular game’s ray intersection routine to find the surface in front of the camera. The inspection views turn off fog, bloom, camera jitter, and accumulation across frames, then color the same geometry according to the view you choose. Views for direct light and other lighting effects still run the game’s lighting pass.

## How chunks join along a shared face

Infinite Castle picks pieces using wave function collapse (WFC). A cell starts with several possible pieces. Picking one narrows down the choices for the cells it touches, since their sockets have to agree. The generator runs one solve per chunk. Before that solve, it uses world coordinates to set the socket types required along the faces that chunks share. If a neighbor is already loaded, the generator checks that its sockets agree with those rules. The **Face sockets** view shows the socket types that adjacent pieces declare and whether they match.

A separate geometry audit compares the two cross sections on the shared plane. It checks which spots are occupied and what material they contain. Measuring from an outside point to a detail deeper inside could pick up a piece far from the join and produce a false alarm. The audit also checks the pieces’ bounds and where their volumes overlap. That includes the solids used in CSG operations, such as combining shapes or cutting one shape out of another. Any unresolved pair of volumes makes the full audit fail.

## Sample a surface with the crosshair

Back in the game, press `G` to open **Debug**. You can also add `debug=1` to the URL. The Lantern Court link already has a `seed` parameter, so append `&debug=1`. Aim at the surface beside the doorway and press `O`, or click **Sample crosshair**. Open **Last sample** to see where the GPU ray hit and which piece it found. **World** shows the chunk solve, border sockets, and checks on loaded neighbors. **Renderer** shows the active render path. Click **Copy report** to copy the sample as JSON, which you can paste into a text file. The report also includes the seed, entry, camera, selected view, and how the pieces at the hit fit together. Sampling reads the current state without changing the world.

If a floor looks solid and you suspect you might fall through, check **Analytic surface distance**. The collision reading and the GPU intersection use the same mathematically defined solid. **Baked distance** comes from a filtered distance atlas that may include optional fixtures that are turned off. Use the analytic reading to investigate collision. If a chunk is unloaded, its geometry is unavailable, so you cannot tell whether there is an opening there from that reading alone.

If you cannot switch back to walking while in flight, fly into open space and try again. A given **World seed** generates the same castle, so keep the seed link if you want to go back and check the same spot. The game requires WebGPU. If you change the geometry or light transport during development, rebake the small directional light cache on a machine with WebGPU.
