---
title: "Why two CAUPA pressure views can look equally bright"
lang: "en"
date: "2026-12-31"
permalink: "/en/caupa-demo/"
translation_key: "caupa-demo"
project_page: "/tools/caupa-demo/"
original_post: "/zh/2026/12/31/caupa-demo/"
---

My 84-channel array was not on my desk, but I still wanted to know what happens to the field when the focus point moves twenty millimetres sideways. That is what CAUPA Demo is for: a browser simulation of the acoustic field on a single board, no hardware required. Drag the crosshair, watch the pressure volume rearrange itself.

## Move the crosshair, watch two things

Open the page with the defaults: 40 kHz, one board. The model draws the board in a 3D view with a pale cloud showing the computed pressure volume. The target sits near [0, 0, 45] mm. Left-drag rotates the camera, the wheel zooms toward the cursor, and clicking the axis gizmo flips to the opposite view. Take a moment to get the geometry straight before touching anything.

Press G for the focus tool, or grab the crosshair handle directly and pull the target off centre. Arrow keys and Page Up/Down move XY and Z, Shift micro-adjusts. While you drag, track two separate things.

First, does the brightest lobe follow, by how much, and does it widen? Second, does a new spot appear beside the main one? A phased sum of emitters has secondary maxima at plenty of positions, and shifting the target reshuffles where the sidelobes sit. Watching only the centre blob brighten or dim makes it easy to miss a patch that grew at the edge of the volume.

## Colour is relative, so don't compare two views

This is the easiest way to misread the tool. Each view normalises to the peak inside its own displayed volume or slice, so the brightest spot always gets the top of the colour ramp. A view taken after the drag can look exactly as bright as the one before it and still have a lower real peak. Moving the target away from the array centre, or out toward the edge of the aperture, usually lowers the actual peak, but the colour map compresses that drop away.

To compare two configurations, do it inside a single displayed volume, or read the numeric values in the viewport. Treating colour as a sound pressure level that crosses between views is the common mistake.

## A bright patch does not mean a bead will park there

The crosshair means "requested focus", not "measured force balance". The model adds each emitter's contribution on a grid with its phase, using a directed point source per element and ideal rigid mirror images for the reflector. Element phase is drive phase minus stored compensation. Somewhere waves add up, somewhere else they cancel; that is where the light and dark comes from. What you get is relative pressure, approximate potential and slice gradients, not calibrated SPL and not an emitted force.

The particles drawn alongside use a damped spring tracker. They hint at where the trap sits; they are not integrated from the potential gradient and are certainly not a measurement of motion. The dark core of the pressure field and the minimum of the potential can sit in different places to begin with. The README notes that for the default alternating-vortex model the on-axis potential minimum lands near 41.9 mm, not the 45 mm target. So when the bright ring surrounds your crosshair, all you can say is that the model concentrates pressure there.

## What it is good for, and what it can't tell you

Use it to build intuition and screen ideas. Change the aperture, edit phases, mask a few dead elements and see how the field responds. After editing on-board nodes or dragging a path, check whether you need a hot switch and re-run. The simulation needs no hardware and sends no commands, so trying things is free.

What it cannot do is tell you whether a bead will hover steadily, whether it really holds a 1.5 to 2 mm foam ball, or whether frames get dropped during a hot switch. Those need a controlled bench test. The page tells you roughly what pressure pattern a phase configuration produces, not how the machine performs.

A reasonable next step: settle the relationship between main lobe and sidelobes in simulation, then load the same parameters on real hardware and compare. If you keep one thing from this, keep this: every view is normalised to itself, so comparing colours across views means nothing.
