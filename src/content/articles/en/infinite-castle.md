---
title: "Read a doorway with Infinite Castle’s Sockets view"
lang: "en"
date: "2026-12-31"
permalink: "/en/infinite-castle/"
translation_key: "infinite-castle"
project_page: "/games/infinite-castle/"
original_post: "/zh/2026/12/31/infinite-castle/"
---

When I started building procedurally generated architecture, the thing that kept breaking was not the stonework. It was the doorways. One chunk would decide that a face is a covered walk, the next chunk would decide it is a staircase, and the two halves would meet in a floating ledge you could see and walk through. Infinite Castle treats that join as a hard constraint instead of patching it later with collision.

[Open Lantern Court](/games/infinite-castle/?seed=lantern-court), walk to a doorway you can pass through, and remember what it looks like under ordinary lighting. Pause, then set **Render view** to **Sockets**. Now the stone is replaced by markers laid along the shared face of two neighbouring pieces: each cross-section is labelled with the kind of socket it presents, and a covered walk and a stair get different labels. If two sides disagree, the labels disagree.

![Infinite Castle cover art: lantern-lit galleries and walkways](/games/infinite-castle/cover.webp)

## Both views read the same hit

Switching the view does not regenerate the castle. There are 27 inspection views and all of them run the gameplay ray-intersection routine; only the shading changes. They drop fog, bloom, camera jitter and temporal accumulation, but the lighting views still execute the real lighting pass, so what you compare is the same geometry and the same ray you have been walking through.

The Sockets view answers one question: near the face you hit, do the two adjacent pieces declare compatible sockets? There is a catch worth knowing about. Near the edge of what the game has streamed in, the neighbour may simply not exist yet. The legend gives “neighbour not loaded” its own marker, distinct from a genuine **Mismatch**, so you don’t blame the generator for a page that is still arriving. I got that wrong once while debugging, which is why the two states are now impossible to confuse on screen.

## Solved in chunks, joined on shared faces

Generation uses wave function collapse (WFC, a constraint-driven fill that picks one candidate at a time from the local possibilities). Each chunk is solved once, but only after it has taken in the contracts its neighbours publish on the shared face. Think of two people building houses across a yard: agree on the wall between them first, then each goes and works out the interior. The Sockets view is exactly the check that this contract was respected.

The important choice here is what to compare. The audit checks occupied cross-sections and material in the shared plane; it does not measure distances from some exterior point to an unrelated interior detail. That second method seems more obvious, but it drags in geometry that has nothing to do with the join and reports failures that aren’t there. The same audit also looks at volume overlap and bounds between pieces, including CSG operands, and the full run refuses to pass while any unresolved volume pair remains.

## Sampling a report when you need numbers

Press `G` for the debug panel, or add `?debug=1` to a link. Aim at a surface and press `O`, or click **Sample crosshair**. You get the seed, entry, camera, current view, the GPU hit topology and the render path; the panel also lists one WFC solve per chunk, the shared face contracts and any assertions on loaded neighbours. Sampling never changes the world — it just copies a snapshot.

Collision is read from the same analytic solid the GPU hits, so a suspicion like “I can see it but I fall through it” can be settled against numbers. The distance atlas, by contrast, is filtered and may include disabled fixtures; don’t use it as a passability test. And an unloaded page is not an assembled void. Worth repeating to yourself during a debugging session.

## Edges and what comes next

If switching back to walking fails where you stand, move into open space and try again. That’s a limit of the movement code, not of the world. A given **World seed** opens the same castle, and I kept seeds fixed precisely so these investigations reproduce: the same link shows the same misalignment on another machine. The game needs WebGPU. When geometry or transport changes, the small directional-light cache has to be re-baked on a WebGPU machine.
