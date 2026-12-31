---
title: "The two steps across Strata Courts’ first terrace"
lang: "en"
date: "2026-12-31"
permalink: "/en/2026/12/31/strata-courts/"
translation_key: "strata-courts"
project_page: "/games/strata-courts/"
original_post: "/zh/2026/12/31/strata-courts/"
---

[Open seed 0](/games/strata-courts/?seed=0), choose **Enter**, and walk straight ahead without turning. In the first stretch you drop down two shallow steps, about sixteen centimetres each, with a stretch of flat floor between them. Stop there and walk the same line backwards: you go up both steps without a run-up and without snagging on the treads.

It is tempting to file that under “the terrain feels fine” and move on. What it actually settles is the older question underneath: when are two plots the same floor?

## Two plots, two floor levels

Every courtyard in Strata Courts has its own floor height. The survey is in metres and the boundaries are drawn with two warped, signed axes, so the plots come out uneven and skewed. Neighbours share one wall. Each side keeps its own drainage and its own treads, but the junction itself has a single rule: if one plot sits at three metres and the next at three metres twenty, nobody flattens the difference. They take a shared height between the two floors and put steps on whichever side still has ground to cover. What you feel in the walker is down two and back up two; what the generator stores is one height transition across a boundary.

Openings in a shared wall follow the same logic. The sills are public data on that wall. The count and width of openings change with the seed, but you never get a doorway on your side of a pier that turns into solid masonry on the other. In a generated building that kind of mismatch doesn’t read as a bug to a player. It reads as “I must have taken the wrong turn,” which is worse.

Pull on that thread and the whole city turns out to be a constraint table laid down from the top. The stair spine, the landings, the light wells and the bridge are placed first. A longer stair wing is allowed to pass through several levels, with the decks around the void widening to meet it. When a wall station is cut for an opening, the gallery, clerestory and vault above inherit the same cuts. Only public thresholds are aligned; final roof heights are left to each plot. The skyline is supposed to be uneven, and it is.

## Find the rules by finding the edge

Seed `0` is the friendliest place to start, because the line straight ahead is that pair of shallow steps. The flat between them is just long enough to feel that the grade changed without feeling that you are climbing. Switch seeds and the opening changes: `sun-court` puts you in the coffered hall, `cistern` in a rotunda, `terrace` opens onto a water nave, `lantern` into a stepped court.

![Strata Courts cover art](/games/strata-courts/cover.webp)

Walk into a pier on another seed and the route is not necessarily closed. Before you turn the camera, sidestep one or two paces: the openings between piers are wide, their positions just get reassigned by the seed. With the mouse unlocked you drag to look around; with pointer lock, the keyboard does it. The ceiling usually changes before the floor does. Low down the sky is open above you, and it is only once you climb that the wall you walked past turns out to be carrying a full-height arch.

Keep going and you meet five return flights linking six elevations. One long side stair reaches the lowest chambers without going round the main stair tower. The underground crossing and the shoreline are generated independently, so the same crossing can overlook water on one seed and open onto a dry stone forecourt on another. The depths of the upper basins limit the headroom of those return flights. The stairs are not drawn first and the water dug afterwards; the two constrain each other.

## Where the noise, the water and the dark come from

All of this runs in the browser and needs WebGPU. Treads, arches, stair flights and water surfaces are read from the same geometry by the shader and by the walking capsule, so what looks walkable is walkable. You do not fall through a floor or float off a landing.

Light is sampled rather than placed. The frame integrates one linear radiance, not RGB, which is exact in a world with no hue: every surface multiplies the same scalar in all three channels. Direct sun and single-scattered sky are computed separately, and water adds its own reflection and refraction paths. That has a cost you can see. Step into a dark chamber and the first seconds carry visible sampling noise, which settles if you stand still. The light through an opening is the only light source there is; there is no brightness slider to lean on. I kept the noise rather than fake a bounce fill to smooth it out.

Sound is generated after the first input too. Water direction, distance and obstruction come from the geometry around you. Wet treads change the footfall spectrum, and five steps later the stone sounds dry again. Walk the shore on headphones and it is obvious.

## What to remember first

Two things. The seed decides the layout and you can change it from the pause menu, so a blocked route is a reason to roll again, not to give up. And nothing is signposted beyond the menu: there is no minimap and no click-to-travel. Walk slower than you want to. Look for steps at the foot of a wall and for gaps beside a pier. The city will not tell you where the way through is.
