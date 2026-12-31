---
title: "Cut a notch without losing the original shapes"
lang: "en"
date: "2026-12-31"
permalink: "/en/2026/12/31/kannmu-vector/"
translation_key: "kannmu-vector"
project_page: "/tools/kannmu-vector/"
original_post: "/zh/2026/12/31/kannmu-vector/"
---

Say you want a rounded bite taken out of the top-right corner of an icon. The quick way is to draw a circle, lay it over the icon, and subtract it. That's the point where a lot of tools stop being convenient: either you trace the resulting outline by hand, or the tool bakes the two shapes into one dead path, and moving the notch later means starting over.

That small annoyance is what I wanted to fix in Kannmu Vector: the result should behave like an ordinary path, while the shapes it came from are still there.

![kannmu-vector running](/img/articles/kannmu-vector/screenshot.webp)

## Two squares, three answers

You don't need to draw an icon to see it work. Draw two squares of the same size, then move the upper one right by half its width so their top edges still line up.

Select both and pick **Subtract** under **Combine**. What's left is the left half of the lower square, cut straight down. Switch the same pair to **Intersect** and you keep the middle overlap instead; switch to **Union** and you get the whole silhouette the two squares cover together. All three share the same operands — only the operation changed.

None of that is unusual. Every vector editor does it. The part I care about is what happens next.

## The notch is still movable

Suppose the cut landed too far left and you want the notch lower. Normally you'd undo and reposition the shapes. Here, hit **Edit operands** and the upper square shows up again, selectable on its own. Drag it down as well as right and the straight cut turns into a corner notch, with the outline updating as you move.

The mechanism isn't exotic. A Boolean result isn't frozen into a path right away; it keeps references to its source shapes plus the type of operation. The canvas computes the outline on the fly, so touching any operand recomputes the result. The upper square has been "removed" visually, but its geometry is still in the document — it just doesn't contribute to what you see.

I think of that as a live operation. It's the same idea as live Boolean groups in Illustrator or Boolean groups in Figma, and the payoff is reversibility: you can always look back and see which two shapes, combined how, produced this outline.

## When to flatten

Live operations aren't a free lunch. They're good for structural edits — move, scale, or rotate an operand, or swap between union, intersect, and subtract. The moment you want to drag an anchor point on the final outline, or tweak a Bezier handle on one curve, you need **Flatten** first.

Flatten solidifies the outline into an ordinary editable path and ends its relationship with the operands. After that, the two squares have no effect on it. Order matters: flatten only once the notch placement is settled, and don't collapse a live operation you might still want. If you're unsure, save a copy of the project before touching anchors — that way you keep the version you can still undo structurally.

## Where it stops

Boolean operations combine closed regions. They're for clipping, odd silhouettes, punching holes — geometric jobs, not a replacement for hand-drawn linework. The more the operands overlap and the more layers you stack, the harder the result is to reason about; past a point, a nest of three or four live Booleans is worse than converting step by step and leaving yourself a note.

One more thing about the context: Kannmu Vector is a local authoring tool that runs in the browser and installs as a PWA, so it keeps working offline. Projects and canvas state live on the device, which means a refresh or a dropped connection doesn't throw away work in progress, and regular undo covers Boolean steps like any other edit. Outlining glyphs and closing open paths for fills often run through Boolean steps as well, so having them in the same tool saves a lot of switching back and forth.

What I'd like to add next is some way to see an operation's operands at a glance. Right now, selecting a result tells you it's a Boolean, but finding out which shapes make it up means opening **Edit operands** to look. Surfacing that relationship in the interface would make the flatten-or-not decision easier to make.
