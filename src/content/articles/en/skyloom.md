---
title: "How three centre hits turn Skyloom’s dragon gold"
lang: "en"
date: "2026-12-31"
permalink: "/en/skyloom/"
translation_key: "skyloom"
project_page: "/games/skyloom/"
original_post: "/zh/2026/12/31/skyloom/"
---

The first ring costs almost nothing. Hold the button, the dragon climbs; release, it falls. By the third ring you are already correcting early, because the ring is smaller and the gap between rings is shorter. Skyloom is a 54-second one-button flight: 36 rings in three sets of 12, each set faster and tighter than the last, and from the second set on the rings rise and fall with the beat. Clear 20 of the 36 and you get the sunrise.

![Skyloom catalog illustration](/img/articles/skyloom/catalog.webp)

## The verdict happens on one line

It is worth stopping on the judge rule, because it is the only thing you have to watch. When the dragon's head crosses the vertical line through a ring's centre, the game reads its height right then: inside the inner circle is a centre hit, anywhere else on the ring is an ordinary pass, and touching nothing is a miss. It does not measure proximity or overlap. So you are not aiming at the ring; you are aiming at where the dragon should be when it reaches that line.

An ordinary pass pays 100 points and one charge mark. A centre hit pays 200 and two marks. A miss wipes the charge to zero. That last part is harsher than it looks: three marks saved late in the flight disappear on one bad pulse, and the rhythm you built evaporates with them.

## Three wide rings, and how to keep them

At five marks the dragon turns gold and the next three rings widen. Only the outer area widens. The centre circle is exactly the same size, so a centre hit still has to land in the same spot, but every hit on those rings pays double. An ordinary pass becomes 200. Three centre hits on gold rings become 400 each.

There is one detail that trips people up: the ring that filled the meter has already been scored, so the bonus starts one ring later. Hit the centres of rings one through three and the third still pays 200; rings four to six are the doubled ones. The clean plan is to open with three centres, trigger gold, and hold your line through the three wide rings while the score gap opens.

But in the later sets the rings bob up and down on the beat. When you cannot line up the centre in time, taking the wide outer ring is the better trade. The widened outer area exists precisely to catch that hesitation. What it saves is not this ring's points; it is the five marks behind it. The maximum across all 36 rings, every one a centre hit with gold never broken, is 10,800. That is a number for people who have internalised the rhythm, not a target to chase on a first run.

## Clearing twenty is not the end of the flight

Twenty rings brings the sunrise, but the result screen waits until the last ring is behind you. In practice that means a dozen more rings after you have already qualified, and they do not slow down. Your head changes there: earlier you were chasing points, now you are holding them. A miss no longer changes the outcome, only the number.

A few smaller things. Esc, P, and the on-screen button all pause, and losing focus pauses on its own; from the pause screen you can retry or go back to the title. The high score lives in browser storage and does not travel with you.

## What the result screen leaves behind

If sound is on and you cleared at least one ring, you can play the run's melody back. It is not a recorded track: the music is synthesised live with Web Audio from a pentatonic scale and harmonics as you play, so a ring sounds when you pass it, a miss leaves a rest, and a centre hit adds a grace note. Playback runs at six times speed, so 54 seconds of music is gone in a few seconds, and the gaps where you missed sit on the sea like breaks in a line. You hear the shape of the run faster than you can read the score.

The other thing is **Save scroll**. It renders the sampled flight path and the judge results into a 1920 × 1080 PNG: the path, sampled at 20 Hz, laid over four layers of mountains and paper grain, with the dragon's body drawn along the route you actually flew. The file is generated and downloaded on your own machine. The path is never uploaded or stored anywhere. A run leaves you a melody or an image, neither of which is a number on a leaderboard.

There is no external model, no audio file, and no special GPU requirement; the page runs a flight as soon as it loads. What it seems to want you to remember is not your best score, but how many of those three gold rings you actually held.
