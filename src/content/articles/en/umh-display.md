---
title: "Why a simulated bead does not follow every corner exactly"
lang: "en"
date: "2026-12-31"
permalink: "/en/umh-display/"
translation_key: "umh-display"
project_page: "/tools/umh-display/"
original_post: "/zh/2026/12/31/umh-display/"
---

The first thing I did when I opened this page was to zoom in on a tip of the star. The outline turns sharply there, and the bead seems to cut the corner instead of tracing the line. It looks like a rendering bug, but it is not. You do not need any hardware for this. In **Simulator**, pick the star under **Shape**, switch the view above the canvas to **Plan**, and read the same spot against the legend. Once you know which line is which, the mismatch stops being suspicious.

## Three lines around one tip

The legend describes three layers, and they only get confusing when you stack them on a single sharp corner.

The outline is the picture you asked for — the star itself. It is a target, and it says nothing about how anything moves.

The trap command is the sequence of positions handed to the virtual trap. The trap has to go here and then turn there; this line follows the command, so it keeps the sharp corner the star should have.

The simulation line is the estimated path of the bead. A bead has mass and speed, and there are moments when it cannot keep up with the command, so near the tip it swings wide and lags behind instead of matching the outline. The planner accounts for that motion as a process; it does not place the bead on each point of the outline in turn. With that in mind, a rounded simulation line is not a mistake.

So the three lines are not supposed to overlap. If you want the goal, read the outline; if you want the instruction, read the trap path; if you want to know how the bead will actually travel, read the simulation. They share one top-down view but answer different questions.

## The 0.5× preview slows the watching, not the plan

The other thing that threw me off early was **Preview speed**. Change it from 1× to 0.5× and a full loop takes twice as long, which makes it feel like the whole system has slowed down. The speed and acceleration charts below the canvas do not change, because the loop they describe is the same planned loop as before.

Preview speed only sets the pace at which you watch the animation. It does not trigger a new plan, and it does not change the planned period. The planned loop was fixed the moment the shape was solved; the chart draws it and the animation plays it. Two time scales, and they should not be read as one. If you want to compare motion under different parameters, change the shape or the plan — not the preview speed.

## It is a prediction, not a measurement

One boundary is worth stating up front. The animation and the charts come from a model, not from a bead measured on a real table. That is the point of the demo mode: to let you see which line is the target, which is the trap's motion, which is the bead's estimated path, and which quantities actually move when you change the shape or the preview speed — before you connect any hardware.

So do not read the gap at the tip as an accuracy figure. It reflects how the planner handles motion, not how far some machine would drift at that corner. To check that, you need a bead running on a table and a measured trajectory to compare against this simulated line. Until then, the plan view is good for showing intent, not for making promises about the device.
