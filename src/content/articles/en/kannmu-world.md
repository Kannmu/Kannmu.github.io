---
title: "Share a view of Kannmu World without recording a video"
lang: "en"
date: "2026-12-31"
permalink: "/en/kannmu-world/"
translation_key: "kannmu-world"
project_page: "/games/kannmu-world/"
original_post: "/zh/2026/12/31/kannmu-world/"
---

I spent a while in Kannmu World nudging the sun until a rock at the edge of the pool sat just under the surface, and wanted to hand that specific view to someone. Recording it would be the obvious route, but a minute of 1080p splash is tens of megabytes, and the viewer only gets the few seconds I picked. So the thing I put on the page is smaller: a snapshot link.

![Kannmu World catalog illustration](/img/articles/kannmu-world/catalog.webp)

## What actually travels in the link

The link does not carry an image. It carries the scene settings and the camera at the moment you copied it — which terrain preset, where solar time was set, how high the camera was and which way it pointed. When someone opens it, their browser takes those numbers and draws the scene on the spot.

The catch is that their browser needs WebGPU. Some mobile browsers leave it off by default, or make it awkward to turn on, and those visitors just get a dead link. I went this way anyway because the water is computed live: swell, foam and the sheen on wet sand are generated every frame. Storing a picture would freeze one of those frames, which is not really sharing the water.

## A pass through it, from white pool to coast

Press **H** to open the panel and switch the terrain to the white pool. That preset has no textures — walls and floor are plain boxes — which makes the shape of the water easy to read. Space or **E** lifts the camera, **Q** or **C** lowers it. Walk along an edge and find an angle where you can see the reflection. If the pointer is captured, press Esc to release it before clicking the panel.

Now drag **Solar time** from midday toward evening. The lit side slides across to the far wall and the water shifts from grey-green to something warmer. When the framing looks right, open **More** and hit **Copy snapshot link**.

For a comparison, take a second link from **Coast**. Open the two side by side and the difference is obvious: inside the walled pool a wave hits the wall and reflects back, interfering with whatever arrives after it; on the open beach the swell only runs shoreward, leaving a band of wet sand as it retreats. These are not two skins on one body of water. Changing the terrain changes the world that generates the water, so do not expect the motion in the pool to show up on the beach.

## Controls and the things I gave up

On desktop, Enter, Space or the entry button puts you in the scene and enables sound in the same step. WASD walks, Shift speeds up. The panel is non-modal, so it stays out of the way of your view while you adjust values; click back into the scene and the pointer locks again. On touch screens there is no keyboard: drag to look, hold the on-screen buttons to move. **Audio & View** saves your look sensitivity in local storage, and **More** has the vertical inversion toggle.

Sound follows the scene. The coast has a steady surf; in the storm preset thunder arrives with a delay and some stereo separation. On an RTX 3050 Ti laptop at 1080p I measured about 60 FPS at the coast, in the white pool and on the salt flats, with the rocky shore dropping to roughly 53 FPS at High. The first frame appears around 2.3 seconds after a CPU preview, and the clouds fade in after that. How long that takes depends heavily on the driver cache, so the first open is noticeably slower than the next one.

## Where it stops being useful

A snapshot link is good for a still viewpoint, not for a stretch of time. Solar time is a value you fixed; whoever opens the link sees that moment and has to move the slider if they want another. Performance is a real gate too — I have no frame numbers for integrated graphics or mobile GPUs yet, and I would not claim them.

What I want next is a link that can carry more than one state, so two solar times on the same stretch of water can be opened and compared. That is later. For now you pick an angle, copy the link, and send it.
