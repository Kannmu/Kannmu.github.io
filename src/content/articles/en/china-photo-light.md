---
title: "Looking up golden hour and blue hour in Urumqi"
lang: en
date: 2026-12-31
permalink: /en/2026/12/31/china-photo-light/
translation_key: china-photo-light
original_post: /zh/2026/12/31/china-photo-light/
project_page: /tools/china-photo-light/
---

To photograph a wall in late sunlight, it helps to know when and where the Sun will set so you can check what might block the light. For a street scene with the lights on and some blue still in the sky, you can also look up blue hour. This example uses one date in Urumqi to show how to read the times and why the timeline and the slider can give slightly different readings. The screenshot shows Beijing in the Chinese interface. Use it to find the date field, timeline, and slider.

![A Beijing example in Chinese, with the city and date above the sunset results, timeline, and Sun position slider](/img/articles/china-photo-light/screenshot.webp)

## Look up the evening light for June 17, 2026

Under **City**, choose **Urumqi**, then set **Shoot date** to June 17, 2026. Above the timeline, **Evening golden hour** shows 21:10 to 22:16, a span of 66 minutes. **Sunset** is at 21:54 with a bearing of 304.3°, toward the northwest. **Evening blue hour** follows from 22:16 to 22:30. The clock uses Beijing time (UTC+08:00), and **Today** uses the date in Beijing wherever you open the page.

For direct sunlight on a wall, you can start checking the wall at 21:10 to see if the light can reach it from the northwest. A ridge or building in that direction can block the Sun before 21:54. For a street scene after the lights come on, you can start checking the color of the sky at 22:16. Thick low cloud can hide the blue even at that time.

To check the Sun at a particular minute, move the **Sun position by time** slider below the timeline until its readout shows the time you want. At 22:30 it shows an altitude of −5.9° and a bearing of 310.7°. The morning results are below the slider, including the time and bearing of sunrise. Click **Copy link** to share the selected city and date so someone else can open the same results.

<div data-article-experience></div>

## The angles used for golden hour and blue hour

Here, altitude is the angle of the Sun’s center relative to a level horizon. It is 0° when the center is on the horizon and 90° when the Sun is directly overhead. The planner uses a fixed point for each city from GeoNames (in WGS84 coordinates) to calculate the geometric altitude of the Sun’s center. For sunrise and sunset it uses a threshold of −0.833°. With standard atmospheric refraction, the Sun’s upper edge appears roughly level with the horizon when its center is at that angle.

Evening golden hour begins when the Sun’s center falls to +6° and ends when it reaches −4°. The sunset threshold of −0.833° lies between those angles, so some of this window comes after sunset. How long the Sun takes to cross the range depends on the latitude and date. For this date in Urumqi, the time from 21:10 to 22:16 is 66 minutes. Evening blue hour is the next part of the descent, from −4° to −6°. In the morning the Sun is rising, so it passes through the blue hour range first and then the golden hour range.

With latitude $$\varphi$$, solar declination $$\delta$$ (the Sun’s angle relative to the celestial equator), and hour angle $$H$$ measured from the local meridian, the altitude $$h$$ of the Sun’s center satisfies:

$$
\sin h = \sin\varphi\sin\delta + \cos\varphi\cos\delta\cos H
$$

Take the arcsine of the right side to get the altitude. The bearing comes from SunCalc’s azimuth, which starts at due south. The planner converts it to an angle measured clockwise from true north: 90° is due east and 270° is due west. A bearing of 304.3° is northwest, a little west of 315°.

## Finding the time for an angle

To find when the Sun drops to −4°, the planner splits the Beijing calendar day at estimated local solar noon, when the Sun crosses the local meridian. It checks whether the altitudes at the two ends of the evening interval are on either side of −4°. If so, it calculates the altitude halfway through and keeps the half that still contains the crossing. It repeats this until the interval is no wider than 0.5 seconds and uses the midpoint as the estimated crossing time. The page rounds that time to the nearest minute, which can move it by up to half a minute in either direction.

The end of blue hour works the same way. The page rounds the time when the Sun reaches −6° to 22:30. The slider calculates the Sun’s position at exactly 22:30 Beijing time, which gives −5.9° when displayed. Use the timeline for the start and end of a window, and the slider for the altitude and bearing at a particular minute.

## Available cities and dates

The form covers 23 cities and accepts any date from January 1, 1992 through December 31, 2099, including both dates. **City-by-city sunset times** shows the first day of the current sample month. Use **Shoot date** above to check other days. The calculation uses a fixed city point and a level, clear horizon. The form has no fields for camera coordinates or the angle to an obstruction. For a shot that needs direct sunlight, choose the nearest city and use the bearing to check for buildings or ridges around your spot.
