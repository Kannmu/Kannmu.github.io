---
title: "Try a wider slice and a different flick in Kannmu Dial"
lang: "en"
date: "2026-12-31"
permalink: "/en/2026/12/31/kannmu-dial/"
translation_key: "kannmu-dial"
project_page: "/games/kannmu-dial/"
original_post: "/zh/2026/12/31/kannmu-dial/"
---

At lunch, three of us narrow it down to tea, coffee, or water. All three are within a short walk, so the discussion carries no new information, and rock-paper-scissors every day gets old. I built a wheel for it: options and weights sit on the disc, one flick, and the pointer picks the winner.

![kannmu-dial in use](/img/articles/kannmu-dial/screenshot.webp)

**Split the slices first**

A fresh wheel starts with equal weights. Tea, coffee and water each take a third of the circle. The percentages beside the list are the share of the circle each slice covers, not a "win probability". Give tea twice the weight of either of the others and it takes half the disc, with coffee and water splitting the rest. The percentage and the slice are two views of one number; editing a weight moves both.

The weight editor lets you rename options, add or remove entries, and adjust the numbers. The numbers are relative and don't have to add up to a hundred; the slice angle is a weight divided by the total. That skips the mental math of normalising percentages: to say "tea counts double", you just enter 2, 1, 1.

**Two ways to spin, one physical disc**

You can drag the disc with a finger and let go, or flick the rim. Flick faster and the disc leaves your hand with more angular velocity. There's also a spin button for when dragging is awkward, like keyboard use or when your other hand is full.

There is no "draw a result, then play the hit animation". The wheel keeps moving from the angular velocity and direction at the moment you release it, friction slows it down, and the pointer selects whichever slice is under it when it stops. A short slow drag may move it half a slice; a quick rim flick sends it around several times. With the same settings the feel is repeatable: same starting angle, similar flick, roughly the same resting place.

**Which is why it isn't a random number generator**

This is the part people misread. Slice proportions describe geometry, not the probability of independent spins. Start from the same angle each time and flick the same way, and stops cluster near one place instead of spreading evenly by slice size. To use it as a lottery, vary the starting angle or the flick strength each round, or look at an average over many spins. The page doesn't pretend otherwise: percentages sit beside the options, and the pointer and the disc are the only judges.

**Sharing the layout, not the outcome**

"Share current wheel" copies a link carrying the current options and weights. Whoever opens it gets the layout you tuned, not the result you just spun. Order matters here: the link encodes the choices still on the wheel, so copy the link before removing an entry. Delete first and share afterwards, and the deleted option is gone from the link as well. That detail gets missed when several people share one wheel, which is why it's in the notes rather than left to be discovered.

The layout is stored in the browser, so it is still there next time. A Service Worker keeps the app working offline, including reopening a shared link with no network. The English and Chinese entries share one app module, and switching language doesn't replace the wheel. Keyboard spinning works too, once the disc has focus.

**Where it fits, and what's next**

It suits situations where the options are known, the weights are lopsided, and you need an answer on the spot: what to drink today, who fetches the parcel, how to order a few tasks by urgency. It is not a fair drawing tool — that needs a real random source, not a reproducible physical animation.

Next I want a short history of recent results, so "am I always landing on the same slice?" can be checked rather than guessed. The other direction is integer ratio input for weights, so setting a proportion on a phone doesn't take a dozen taps on plus and minus. Neither is hard; both have to stay out of the way of a two-minute spin.
