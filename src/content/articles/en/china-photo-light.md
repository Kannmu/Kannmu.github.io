---
title: "Golden hour in Urumqi: from a sunlit wall to a lit street"
lang: en
date: 2026-12-31
permalink: /en/2026/12/31/china-photo-light/
translation_key: china-photo-light
original_post: /zh/2026/12/31/china-photo-light/
project_page: /tools/china-photo-light/
---

The mistake I keep making in Urumqi: I wait for sunset, pick up the camera, walk over, and the last patch of direct light on the wall is already gone. That patch does not follow sunset. It leaves earlier, and how much earlier depends on latitude and season. So I built a small planner: pick a city and a date, get the golden-hour and blue-hour windows, plus the bearing of the Sun at sunrise and sunset.

![china-photo-light running](/img/articles/china-photo-light/screenshot.webp)

## Pick a city, pick a date

Select **Urumqi** and set the date to June 17, 2026. The evening golden hour runs 21:10 to 22:16, 66 minutes. Sunset is at 21:54, bearing 304.3°, toward the northwest. Blue hour follows immediately, 22:16 to 22:30. Every clock time is Beijing time (UTC+08:00), and **Today** means today in Beijing wherever you open the page.

If I want that light on the wall, I'm standing at the spot at 21:10, watching the wall to see whether the northwest side can actually reach it. For a lit street I go later: 22:16, look up at the sky. **Copy link** packages city and date so the same table opens for whoever receives it. Drag the slider to any minute and it reports the Sun's altitude and bearing at that moment; at exactly 22:30 the page shows −5.9° and 310.7°. A ridge to the northwest can still cut the Sun off before 21:54, and the tool will not look at the terrain for you.

## Where the angles come from

Altitude here is not elevation above sea level. It is the angle of the Sun's center above the horizon: near 0° when the Sun sits on the horizon, close to 90° overhead. The planner computes the geometric altitude of the Sun's center at a fixed city point (a GeoNames coordinate in WGS84), with no refraction correction — except for one line, sunrise and sunset, which uses −0.833°, where the Sun's upper edge is roughly level with the horizon under standard atmospheric refraction.

Golden hour is defined as the Sun going from +6° down to −4°. Note that the second half is already below the horizon: sunset is at −0.833°, so golden hour always straddles sunset, and its length is not fixed. People call it "the golden hour," but in Urumqi on this day it is 66 minutes; another date or another latitude stretches or shrinks it. Blue hour is −4° to −6°, the last cold color in the sky. Which altitude makes the light look best is the camera's business. The planner just turns altitude into time.

Altitude comes from a standard identity. With latitude $$\varphi$$, solar declination $$\delta$$, and hour angle $$H$$ measured from the local meridian, the altitude $$h$$ of the Sun's center satisfies:

$$
\sin h = \sin\varphi\sin\delta + \cos\varphi\cos\delta\cos H
$$

Take the arcsine of the right side and you have the altitude. Bearing comes out of SunCalc's azimuth after conversion: it measures from due south, while the page reads clockwise from true north, so 90° is east, 270° is west, and 304.3° is a few degrees north of west.

## How the crossing time is found

The equation gives altitude; it does not tell you when the Sun hits −4°. The search is plain. Split the Beijing calendar day at the estimated moment the Sun crosses the local meridian, then check whether the endpoints of the morning or evening half bracket the target altitude. If they do, evaluate the altitude halfway through the interval, keep the half that still contains the crossing, and repeat. Stop once the interval is half a second or narrower, and use its midpoint. That half second is the search cutoff; the page rounds the result to the nearest minute, so the displayed time carries up to half a minute of slack.

That is also why two numbers can seem to disagree. The blue-hour endpoint on the timeline is the rounded time of the −6° crossing. The slider samples the Sun at exactly 22:30 and reports −5.9°. One is a solved crossing, the other a reading at a chosen time.

## Limits and what I'd add next

There are 23 cities in the list, with dates from January 1, 1992 through December 31, 2099, inclusive. The city table shows the first of each month as examples; the form accepts any day. If your spot is not near one of those cities, you're estimating. The horizon is assumed level and clear, while in reality buildings, ridges, and thick low cloud rewrite the answer: an obstructed bearing ends the direct light early, and heavy low cloud can bury the color at 22:16 anyway. I treat the planner as prep before leaving the house, not a substitute for standing at the spot and looking. Next I'd want custom coordinates — my own position, or at least an obstruction elevation to subtract — but that's for later.
