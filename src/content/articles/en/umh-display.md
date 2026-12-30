---
title: "Why a simulated bead does not follow every corner exactly"
lang: "en"
date: "2026-12-31"
permalink: "/en/umh-display/"
translation_key: "umh-display"
project_page: "/tools/umh-display/"
original_post: "/zh/2026/12/31/umh-display/"
---

Stay in **Simulator** and pick the star from **Shape**. In the **Plan** view, look near one tip. The intended outline is the drawing you asked for. The trap command tells the virtual trap how to move, and the simulation estimates how the bead follows. The paths can differ near a corner because the planner accounts for motion rather than simply placing the bead at each point in turn.

## One loop, two clocks

Check the speed and acceleration chart for the planned loop. Now change **Preview speed** from 1× to 0.5× and watch the same plan. The preview takes twice as long to show a loop, but the planned period is unchanged. Neither the chart nor the animated bead records motion from the table.
