---
title: "Watch a louver room change between morning and afternoon"
lang: "en"
date: "2026-12-31"
permalink: "/en/2026/12/31/kannmu-skylight/"
translation_key: "kannmu-skylight"
project_page: "/tools/kannmu-skylight/"
original_post: "/zh/2026/12/31/kannmu-skylight/"
---

I stopped trusting a single glance from the doorway when judging whether a room gets good light. At ten in the morning and three in the afternoon the same side window throws its patch of sun somewhere else, half a metre apart, and the part of the desk that stays in shade is easier to read from photos than from memory. That is why this is a louvered side-window model you can drive with the sun.

The scene is one small room: a slatted window in a side wall, sunlight coming in at an angle. In **Studio controls** on the right, **Daylight** has two settings. To compare light and shadow, start with **Hand-set sun** and drag **Solar hour** from 9 to 15, leaving **Slat angle** alone. The sun crosses the sky model from east to west, and the bands of light and shade on the wall slide across with it. Once that is clear, fix the hour near 12 and turn the slats by themselves — opening or closing the slats changes how much light gets in and how sharp the edge of a patch is, which is a separate variable from where the sun sits.

![kannmu-skylight running in the browser](/img/articles/kannmu-skylight/screenshot.webp)

## Hand-set sun versus local daylight

Manual mode is pinned to March 20 at latitude 36°. Those are spring-equinox-ish numbers: day and night are close to equal, the sun's path is easy to predict, and a study of light and shadow isn't thrown off by season. It also doesn't care what time you actually opened the page, so the same settings give the same room tomorrow.

**Local daylight** works differently. It reads the device's date and clock, combines them with the latitude and longitude in the studio, and applies the gap between solar time and clock time for that day. That gap comes from the longitude offset inside a time zone plus the equation of time, and together they can push solar noon from 12:00 by anything from a few minutes to well over an hour. Guess that noon means twelve and your sun patch lands in the wrong place.

## Why sun and slats are two separate controls

In a real room the clock keeps moving and someone nudges the slats, so the two variables tangle and you can't say which one produced a given patch of light. Splitting **Solar hour** from **Slat angle** gives you a cheap one-variable experiment: move only the sun and note where light falls on wall and floor; then lock the sun and study the slats. The same settings can be compared again and again, and reproduced the next day.

## Boundaries

The model solves geometry, not weather, outside obstructions, or diffuse skylight, so a real photograph will never match it pixel for pixel. It is useful for questions like "will my monitor be in direct sun in the morning" or "how long does this wall stay bright", not for replacing a light meter.

To keep a comparison, hit **Save 4K print** at each of the two settings; it writes out a PNG of the current scene, and the pair side by side tells the story. If the browser can't run live 3D, the same button still saves a static illustration — same image, just no dragging.
