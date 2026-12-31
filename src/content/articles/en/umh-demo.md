---
title: "Move a virtual focus in UMH Demo"
lang: "en"
date: "2026-12-31"
permalink: "/en/umh-demo/"
translation_key: "umh-demo"
project_page: "/tools/umh-demo/"
original_post: "/zh/2026/12/31/umh-demo/"
---

When the UMH controller is not on my desk, or the array is still sitting in its box, I open the demo page first. I would rather learn which control maps to which coordinate on screen than poke at physical knobs and guess. Once the mapping is clear, hooking up the hardware becomes a much shorter job.

## Simulator mode without a controller

Open the page, press **进入演示模式** (Simulator), and switch to **单点定位** (Single point focus). The page now shows a touchpad and a set of coordinate readings, and nothing is connected. The real path runs over Web Serial: the page has to be opened from HTTPS or localhost, in a browser that supports Web Serial, with a controller plugged in before the page can talk to it. All of those preconditions fail when you have no hardware.

Simulator mode drops both the network and the device layer and leaves only the interface. The benefit is plain: controls are live, values change, and you can see which operation moves which number. When a controller does show up, the task becomes pushing a position you already verified rather than starting from scratch.

## Drag the dot, then move height on its own

Drag the dot from the middle of the touchpad toward the right. In the readings, the sideways value changes, the other planar value stays put, and **Z 高度** keeps what it had. The pad is a top-down view — looking straight down — so it has room for X and Y only and does not draw the third axis at all.

Next, change **Z 高度** alone. The number changes and the dot does not move. I assumed something had broken the first time, or that the dot should rise off the pad; it took a moment to see that these are simply two different controls. The planar position of the focus lives on the pad, the height lives in its own field. Each input minds its own business.

Splitting them looks awkward but makes checking easier. If I want to see the effect of one parameter, I move only that one, leave the other two alone, and neither the readings nor the picture add noise. A 3D position described as "a point on a plane plus a height" is also cheaper to reason about than a floating dot in perspective.

## The dot is a requested position, not a measurement

This is where confusion tends to start. The dot on the pad is not a sensor reading. It is the position you are asking the device to focus at — a command, not a measurement result. A dot that sweeps across the pad with tidy numbers next to it only means the request looks well formed. It does not mean a real array produced a sound field at that spot.

The same picture also taught me what it cannot answer. It tells you where the focus is set, but nothing about how wide an area around it you would feel. Focal position is "where is the centre"; effective extent is "how big is the region". Two questions. No layer of the screen draws the second one; that only comes from the hardware, measured in the actual medium.

Because the screen only ever shows the command, simulator mode is good for building concepts and bad for drawing conclusions. When I want to compare what different positions actually do, I go to the real connection: open the page over HTTPS or localhost, attach the controller using a Web Serial-capable browser, send the position through, and watch how the array responds.

## What to do next

If the goal is just understanding which axis does what, simulator mode is enough: drag on the plane, change the height, watch the readings. Three steps, no hardware setup required.

To verify behaviour, fill in the preconditions — a browser with Web Serial support, an HTTPS or localhost origin, a controller plugged in. At that point the dot on screen is the starting point of a test, not its result.
