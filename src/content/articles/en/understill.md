---
title: "Why a loop in Understill can lead to a different room"
lang: "en"
date: "2026-12-31"
permalink: "/en/understill/"
translation_key: "understill"
project_page: "/games/understill/"
original_post: "/zh/2026/12/31/understill/"
---

Click the scene and sound comes on. You are standing by a pool: the waterline runs along the wall, a skylight lays a bright rectangle on the floor. No map, no objective marker, no music. Press space to clap once, and the echo comes back off the water and the columns. Then you walk through the doorway into a bent passage and clap again. The sound is tighter there, harder. A good half of Understill is teaching your ears to tell rooms apart.

![Understill catalog illustration](/img/articles/understill/catalog.webp)

## The walking part is ordinary

WASD to move, Shift to speed up, hold C to lower your eye line, mouse or IJKL to look around. On a touch screen, drag the left side to walk and the right side to turn. Your position and facing are kept in localStorage, so close the tab and come back and you are still standing where you left off, looking the way you looked.

At first I assumed it was a corridor walk. Take a bent passage into the next pool court, turn around, come back through the same door. Twice, back and forth, and of course you are in the first room again. That rule never breaks. The trouble starts with other routes.

## A loop around one cell changes the room

Try going north, then east, then south, then west along four adjoining passages. On a flat map you have circled one square and returned to the same coordinate. In Understill you are usually standing in a different pool court.

Every room has a three-integer address. Start from three zeroes. Each time you cross an east or west passage, the program takes your current north-south coordinate and adds or subtracts it into the third number. In the loop above, the first two return to zero and the third ends at −1; run the loop backwards and it ends at 1. Retracing your steps is different: the same door crossed twice cancels exactly, and all three numbers come back.

So this is not a flat grid but something coiled like a stairwell. Walk a loop and your level changes. Going round does not teleport you; it is just what the layout does when you follow the rules.

## Why bend it at all

We could have built a plain maze and added a floor-switch button. That would be easier, and easier to map. But the passages turn as you go through them, so once you are in the next room your camera faces a direction that no longer matches the grid direction you walked. At that point the reliable reference is not how many turns you made but the doorway you just came through.

Using the north-south coordinate to shift the third number also makes the room grid fold onto itself. Neighbouring rooms share the placement of their openings and the turn direction of the passage between them, so the waterline you see by the pool is measured with the same ruler as in the court next door. The rule keeps the space navigable instead of random, while still making it impossible to walk back a loop.

## Sound, light, and where it is approximate

The clap is there for comparison. Decay lasts longer in the tall hall; the passage is short and a little metallic. The implementation does not solve a full wave equation. It is a geometric approximation: mirrored sources, binaural positioning, two delay networks, plus synthesised contact and airflow sounds. Good enough for telling rooms apart, not a physics reference.

Light takes a similar route. When a new court is built, its lighting map is computed in a Worker with eight diffuse bounces and the narrow window treated as its own light source. Sun shadows, water reflection, caustics and planar reflections update per frame, with screen-space refraction on top. The current room and its four neighbours stay cached so turning around does not stall. Whatever atmosphere the place has comes from those savings, not from textures.

## The edges

There is no goal and no fail state. What you can do is walk every door you find, listen to each room, then try the loop around one cell and see where you end up. Hunting for a route only works if you are willing to count doorways. If you are not, that is fine too; the save keeps your last position and you pick up from there.
