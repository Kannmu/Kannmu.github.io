---
title: "UMH Display: planning and previewing a star"
lang: "en"
date: "2026-12-31"
permalink: "/en/umh-display/"
translation_key: "umh-display"
project_page: "/tools/umh-display/"
original_post: "/zh/2026/12/31/umh-display/"
---

This example uses the five-point star in UMH Display to show how to read the target outline, the trap command, and the simulated bead motion from above. You can follow along in **Simulator** with no device connected. The trap is the part of the sound field that holds the bead. The planner works out how to move that part of the field so it can carry the bead along a drawing.

## Look at a tip of the star in Plan view

In the control panel, find **Shape and position** and choose **Star** from the **Shape** buttons. If the preview is already playing, click **Stop** before changing the shape. If you turned on **Bypass path planning** earlier, switch it off under **Mode** to restore path planning.

Once the path is ready, click **Plan** above the canvas to see it from above. There is also a **Plan** button at the bottom of the controls; that one recalculates the path.

Find one of the tips. The faint outline shows the original star and gives you a reference. **Bead path** in the legend refers to the path planned for the bead. Compare its colored line with the target outline.

Then look at **Trap command** and **Simulation** in the legend:

* **Trap command** shows the positions the planner asks the center of the trap to visit. The trap center can move away from the planned bead position to bring the bead around a corner. **Device points** mark the individual path positions for the controller.
* **Simulation** shows where the model predicts the bead will go. The bead has mass and carries its speed into a turn, so it can lag behind the trap. Comparing the two lines near a tip shows the difference between the commanded motion and how the model expects the bead to follow it.

Some lines run close together along the straight edges. Follow them to a tip to see where they separate. A gap at a corner shows what happens in the model. To find out how far a real bead strays at that point, measure its path on the table and compare it with the simulation.

## Change the preview speed from 1× to 0.5×

Keep the star and its current plan settings. Set **Preview speed** at the bottom right of the canvas to 1× and click **Play**. Look at **Speed and acceleration** below the canvas. Its horizontal axis runs from zero to the planned time for one loop, in milliseconds. A marker moves along the chart as the preview plays.

While the preview is playing, change **Preview speed** to 0.5×. The animation takes twice as long to complete a loop, and the marker moves more slowly. The speed and acceleration curves and the time at the right end of the chart stay the same because they still come from the same plan. To compare the motion for a different shape or different planning settings, stop playback, make the changes, and plan the path again before reading the chart.
