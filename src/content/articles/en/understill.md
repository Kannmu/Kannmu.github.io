---
title: "Understill: retracing a passage and walking a loop"
lang: "en"
date: "2026-12-31"
permalink: "/en/understill/"
translation_key: "understill"
project_page: "/games/understill/"
original_post: "/zh/2026/12/31/understill/"
---

Understill is a game about walking through pool halls and the passages between them. It has no map, objectives, music, or win or fail state. Start at the first pool and clap to hear how the hall and a passage sound. Then try two routes: cross a passage and come back the same way, or walk around one square using four adjoining passages.

![Understill catalog image showing the pool, the columns, and light from above](../../../assets/catalog/understill.webp)

## Enter a passage and come back the same way

Click the scene to turn on sound. On a computer, use WASD to move, hold Shift to run, and hold C to crouch. Use the mouse or IJKL to look around. Press Esc to pause. On a touch screen, drag on the left to walk and on the right to look around.

Stand by the pool and press Space to clap, or double tap on the right side of the touch screen. Give the echo a moment to fade in the tall hall. Walk into a bent passage and clap again. The echo there is shorter and has a slightly metallic edge. When you reach the next room, turn around and go back through the opening you just came in through. Crossing that passage in the opposite direction takes you back to the first pool hall.

## Walk a square through four adjoining passages

The game saves your position and facing in the current browser’s localStorage. If you have a save, reopening the page resumes from where you left off. To follow this example from the first pool, use a browser session with no save for the game. Your view starts out facing roughly north. Take the north passage to the next room. Each time you enter a room, put the opening you came through behind you and face the middle of the room. Then take the passage in the wall on your right. This takes you north, east, south, and west in order. Count each trip into a new room as one move, regardless of the bends along the way.

Those four moves make a square on a flat grid. In Understill, a room address has three integers. The first two give its east-west and north-south positions, and the third records the effect of walking around the grid. A move north subtracts 1 from the second number, and a move south adds 1 to it. A move east adds the current north-south position to the third number; a move west subtracts it.

Start at `(0, 0, 0)`. Going north takes you to `(0, −1, 0)`. Going east from there adds −1 to the third number and gives `(1, −1, −1)`. Going south brings the second number back to zero, so the last move west subtracts zero from the third number. The loop ends at `(0, 0, −1)`. If you walk around the same square the other way, east, north, west, and south, the third number ends at 1. Crossing a single passage and then retracing it cancels both moves and restores all three numbers.

You can think of the third number as a layer of rooms. The loop changes the room address, and you can follow the connecting passage the whole way. The two rooms on either side calculate the passage opening and bend from the same dimensions, so the openings line up where the two halves meet. When choosing the next passage, use the opening you came through as your reference and leave turns inside the passage out of the count.

## Sound and light in the rooms

The clap uses a geometric approximation of sound. A reflection is treated as though it comes from a source mirrored across a wall. The game places sounds for the left and right ears and uses delay networks in two frequency bands to create the fading tail. Contact sounds such as footsteps and the sound of moving air are synthesized too. This is enough to hear how a tall hall differs from a passage without simulating the full movement of sound waves.

A background Worker calculates a light map for each new pool hall. It works out eight diffuse bounces, where light spreads from one surface to others, and handles narrow area lights separately. The cache can hold the current room and its four neighbors so their lighting can be reused when you turn back. Sun shadows, water reflections, the bright patterns called caustics, and mirror-like reflections update with each frame. When you look into the water, you can also see refraction shift the lines below the surface.
