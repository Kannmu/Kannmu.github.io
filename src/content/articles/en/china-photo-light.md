---
title: "Golden hour in Urumqi: from a sunlit wall to a lit street"
lang: en
date: 2026-12-31
permalink: /en/china-photo-light/
translation_key: china-photo-light
original_post: /zh/2026/12/31/china-photo-light/
project_page: /tools/china-photo-light/
---

On June 17, 2026, the planner puts sunset in Urumqi at 21:54. If I wanted direct light on a wall, I’d start watching at 21:10. The sunset bearing is 304.3°, toward the northwest, which gives you a part of the map to look at. For another time, use the slider to check the bearing at that minute. A ridge to the northwest could hide the Sun well before 21:54.

## When the light changes

Select **Urumqi** and June 17, 2026. Evening golden hour runs from 21:10 to 22:16, a window of 66 minutes. Sunset falls inside it. The light window starts at +6° and lasts until the Sun’s center drops to −4°, already below the horizon. Despite the name, the window can be shorter or longer than an hour. The planner uses −0.833° for sunrise and sunset, when the Sun’s upper edge is roughly level with the horizon under standard atmospheric refraction.

If you’re coming for the streetlights, take another look at the sky at 22:16. Blue hour runs from there to 22:30 as the Sun descends from −4° to −6°. Thick low clouds can hide the color. All these times are in Beijing time (UTC+08:00).

## What the planner measures

The calculation uses a GeoNames point for the city, with coordinates in WGS84. It assumes a level, unobstructed horizon. You can choose from 23 cities, with dates from January 1, 1992 through December 31, 2099.

For any given time, SunCalc estimates the Sun’s position. The planner converts SunCalc’s azimuth, measured from due south, to a compass bearing measured clockwise from true north. To compute altitude, SunCalc takes the arcsine of the right side of this equation:

$$
\sin h = \sin\varphi\sin\delta + \cos\varphi\cos\delta\cos H
$$

Here $$h$$ is the geometric altitude of the Sun’s center above or below a level horizon, $$\varphi$$ is the local latitude, and $$\delta$$ is the Sun’s declination. The solar hour angle, $$H$$, measures angular distance from the local meridian.

## Why the slider shows −5.9° at 22:30

To find the time of a crossing, the planner splits the Beijing calendar day at the estimated moment the Sun crosses the local meridian. On the morning or evening side, it checks that the endpoints bracket the target altitude. It calculates the altitude halfway through the interval, keeps the half with the crossing, and repeats. Once the interval is half a second or less, it uses the midpoint as its estimate. The half second sets the search cutoff. The timeline rounds the crossing time to the nearest minute.

The blue hour endpoint is the rounded time of the −6° crossing. The slider instead samples the Sun’s position at exactly 22:30: an altitude of −5.9° and a bearing of 310.7°.
