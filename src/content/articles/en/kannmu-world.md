---
title: "Kannmu World: Share a view with a snapshot link"
lang: "en"
date: "2026-12-31"
permalink: "/en/kannmu-world/"
translation_key: "kannmu-world"
project_page: "/games/kannmu-world/"
original_post: "/zh/2026/12/31/kannmu-world/"
---

When you find an angle that shows a reflection in Kannmu World’s white pool, you can send someone a snapshot link to that view. The example below sets the camera and solar time in the pool, then saves a second link from the coast so you can open the two views and compare them.

![Kannmu World catalog illustration showing clouds and their light on the water](/img/articles/kannmu-world/catalog.webp)

## What the link saves

A snapshot link saves settings such as the landscape, time, location and weather, along with the camera position, direction and field of view at the moment you copy it. When someone opens the link, their browser uses those settings to draw the scene. It still draws the waves, foam and reflections on wet sand with each frame, and the person can walk around and change the settings. A minute of 1080p video of the waves could take tens of megabytes, depending on the encoding, and shows only the part that was recorded. To share a snapshot, send the link. Opening the scene requires a browser with WebGPU. Some mobile browsers lack WebGPU support or leave it disabled by default.

## Set up a view in the white pool

On a desktop, press Enter or Space, or click **Enter the world**. Entering also enables sound. Use WASD to move and hold Shift to move faster. Space or E raises the camera; Q or C lowers it. Press H to open the controls and choose **White pool** under **Landscape**. The plain boxes that make up the walls and floor have no textures, so the shape of the water is easy to see. Walk along the edge and move up or down a little until you can see the wall reflected in the water.

If the pointer is locked to the scene, press Esc to release it before clicking a control. You can still see the scene while the panel is open. Click the scene to lock the pointer again, or hold and drag to look around while the pointer is free. On a touch screen, drag to look and hold the movement buttons to move. **Look sensitivity** in **Audio & View** is saved in the current browser. To reverse the direction of vertical movement, use **Invert vertical look** under **More**.

## Set solar time and copy the link

In **Time & Light**, set **Time speed** to **Pause** (0×) to hold the lighting at the time you choose. Move **Solar time** from midday toward evening. Look at which wall is lit and how the water changes from grey green to a warmer colour. Once you have the light and view you want, open **More** and click **Copy snapshot link**. If the browser cannot copy it, use the **Snapshot link** field that appears to copy it by hand.

For a second view, switch **Landscape** to **Coast**, find an angle and copy another snapshot link. Open the two links separately. In the pool, waves bounce off the walls and meet the waves coming in behind them. On the open beach, waves roll towards the shore and leave a band of wet sand as they recede. Changing the landscape changes the terrain the water moves through. Sound also follows the scene. The coast has a steady surf sound. With the **Storm** preset under **Weather**, thunder takes longer to reach you when the lightning is farther away. The left and right channels help you hear which direction the thunder is coming from.

## What happens when someone opens the link

A snapshot reopens a saved viewpoint. It has the settings from the moment you copied it, so it cannot replay a route you walked or show how the light changed over an interval. If you paused the clock before copying, the scene opens at the solar time you set. The recipient can move the **Solar time** slider to see another time of day, and the water keeps moving while the clock is paused.

The project’s performance notes record about 60 FPS at 1080p in **Coast**, **White pool** and **Salt mirror** (the salt flats), using Chrome 158 on an RTX 3050 Ti Laptop GPU. **Rocky shore** measured 53.60 FPS at **High** quality. In the recorded run, a CPU preview appeared first, the first GPU frame finished about 2.3 seconds after opening the page, and then the clouds faded in. Load time depends on the graphics driver’s cache, so the first visit can be slower. These figures are for that laptop; there are no frame rate measurements here for integrated graphics or mobile GPUs.
