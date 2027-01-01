---
title: "WFC-Spatial: Walk a Return route and review the trajectory"
lang: "en"
date: "2026-12-31"
permalink: "/en/wfc-spatial/"
translation_key: "article-wfc-spatial"
project_page: "/gyms/wfc-spatial/"
original_post: "/zh/2026/12/31/wfc-spatial/"
---

[Open the Return task with a fixed seed](/gyms/wfc-spatial/?seed=42&task=return&complexity=2). The link sets the seed to 42, the task to **Return**, and **Complexity** to 2, so you can follow the example in the same building. You start near S. Walk into the ring around stone 1, then walk back into the ring at S. You can retrace your steps or take a different route and compare the two legs afterward.

## Walk from S to stone 1

Leave **Inspector** closed for the first walk. Click the view to enter, use W A S D to move, look around with the mouse, and press Esc to release the pointer. Near the atrium, look up for stone 1. You can see it across the open space on the next floor. If you walk toward it and reach a railing with no bridge in front of you, follow your floor around to a ramp.

The diagram shows the same area one floor at a time. S is on the first floor and stone 1 is on the second. The horizontal straight-line distance is 19.4 m. The shortest route shown is 59.0 m: 13.4 m on the first floor, 10.9 m up the ramp, and 34.7 m on the second floor. Two corridors can cross when you look down on the building even if they are on different floors. To move between them, look for a ramp or bridge that actually connects to the corridor you are on.

![Chinese route diagram showing S, stone 1 and the ramp connecting their floors](/img/articles/wfc-spatial/two-floors.svg)

## Return from stone 1 to S

As you go up, note which way you turned at the last corner before the ramp and which floor the ramp opens onto. On the way back, first look for a ramp to the floor where you started, then find the corridor leading to S. The left side of the diagram below shows ramps at different corners. The right side shows sockets, the labels the generator puts on cell faces to decide which faces fit together. To read the route, follow the ends of a ramp to the corridors they meet.

![Chinese diagram showing ramps at different corners and how neighbouring cell faces fit together](/img/articles/wfc-spatial/ramps-and-sockets.svg)

When you enter the ring at stone 1, the prompt changes to tell you to return to S. You can try another ramp down. The task ends when you enter the ring at S.

## Review the trajectory on the floor plan

At the end, click **View trajectory** to open **Map** in **Inspector**. Choose a floor number under **Floor** to view that floor on its own. **Follow** shows the floor of your current position. The solid line is **Walked path**, and the dashed line is **Shortest route**. If you made a loop beside the atrium, switch floors to see which ramp you took, then follow the dashed line to see where a more direct route starts. The Chinese screenshot below shows **Find** selected. Use it to locate the view, the task controls, and **Inspector** at the top right. The link above opens **Return**.

![The Chinese view of the atrium and upper gallery, with Inspector at the top right](/img/articles/wfc-spatial/screenshot.webp)

You can also select **Relocalize** at the top while keeping the same seed and complexity. Walk through several rooms until the task moves you to a place you visited. Then use the route you remember to find S again. Open **View trajectory** and use **Floor** afterward to see where you picked up the route home.

## How the building and its routes are generated

The seed sets the positions of the atrium, viewing platforms, bridges and ramps. The WFC (Wave Function Collapse) solver then chooses modules for cells across the whole building. Each cell has six faces, and adjoining faces need compatible sockets. A horizontal opening can join two rooms, while an opening above can reveal the floor overhead. After making a choice, the solver removes incompatible options from neighbouring cells. It continues with the cell that has the fewest options left.

The finished layout also needs a check against the collision graph. There must be a walkable loop between floors and a path from the entrance to each of the two rings. If a layout fails, the generator retries in a fixed order. Each combination of complexity and building size has a tested fallback route plan. When building the mesh, the generator clips overlapping faces in the same plane, then uses a half-metre grid of occupied space to calculate shading at the vertices. The same slabs, rails and ramps are used for capsule collision checks and for the 3D navigation graph, where paths are checked for clearance. The RGB view reuses cached directional depth shadows. Camera-space normals, semantic classes and depth in metres come from a separate framebuffer, so turning the camera leaves the building’s shadow map in place.

## Use the runner for the same task

The [agent runner](/gyms/wfc-spatial/runner.html) uses the same tasks and collision rules. Set `seed: '42'`, `task: 'return'` and `complexity: 2` in the runner configuration to start in the same building. Set `sensors: []` if you do not need camera images. The runner skips GPU readback and still uses physical movement and ray checks. Call `saveState()` where you want to try two routes, then call `loadState()` with the same checkpoint before trying each action. The Python SDK uses Playwright. It can run independent environments in tabs in one browser and return the results in the same order as the input actions.

A warm restore reuses building geometry already in the tab. A cold restore, image readback, very long histories and generation of a new chunk can take more time. In optional unbounded mode, movement through a portal is continuous. Generating the next part of the building can still slow down a step. Reset explicitly after an episode ends. When connecting a policy, keep the environment object, Inspector, verifier, traces and checkpoints outside the policy process. Pass in only the observations it needs. A browser global does not enforce access control.
