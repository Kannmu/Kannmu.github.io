---
title: "Compare airports before comparing fares"
lang: "en"
date: "2026-12-31"
permalink: "/en/flight-planner/"
translation_key: "flight-planner"
project_page: "/tools/flight-planner/"
original_post: "/zh/2026/12/31/flight-planner/"
---

I was going from Nanjing to New York and typed the city names into a booking site. Type "Nanjing" and there is one airport, NKG. Type "New York" and there are three: Newark, JFK, LaGuardia. So how many combinations do I actually have to price? Which of those three is the one I should be looking at? The booking site doesn't spread that out for me. It makes me pick one pair at a time and never shows the branch I skipped.

This planner doesn't search flights. It does something earlier and more boring: it writes out the list of airport pairs worth checking.

## Pick a city first, then narrow to a code

Set **From** to Nanjing and **To** to New York — both are cities. Give it dates, drag **Nearby radius** out to 200 km, and select **Find routes**. Under **Exact match** you get three pairs: NKG to EWR, NKG to JFK, NKG to LGA.

Those three are pairs to check, not three flights that exist. Whether a direct Nanjing–New York route lands at one of them, or whether some of the pairs only work with a connection, is not the planner's call. What it guarantees is that you didn't silently drop one.

Then you narrow. Choose the code NKG for **From**, JFK for **To**, turn on **Exact only**, and the list collapses to a single pair. Seeing three first and one after is the same search from two angles — the full set, then the cut you decided to make.

![flight-planner running screen](/img/articles/flight-planner/screenshot.webp)

## What the radius actually measures

**Nearby radius** expands both ends of the trip, not just the origin. At 200 km the planner pulls in every airport within 200 km of Nanjing and pairs it with every airport within 200 km of New York.

The distances shown are straight-line distance, not travel time. An airport inside the circle is close on a map; how long it takes to get there, whether it's a taxi or a coach or a train plus a transfer, how much it costs — none of that is calculated. The radius is a prompt, not a verdict. You decide whether two hours of extra ground travel is worth saving a hundred dollars on the fare.

My own way of using it: start the radius at 0 and nudge it up, watching which pairs appear at each step. Mentally tag each new pair "worth the trip" or "too much hassle." At 0 the tool is plain exact matching again.

## Why you type the fares in yourself

Next to a pair there is a **Check fares** link, which opens the matching Skyscanner query. The planner does not pull prices from ticketing sites, and the reason is simple enough: scraping prices gives you numbers that expire while you're looking at them, and that may not even be measured the same way. One includes a 23 kg bag and the next doesn't, and the table you end up with compares apples to nothing.

So the flow is: pick the pairs you care about, check real flights on Skyscanner, then enter the itinerary total back into the planner with **Save fare**. Keep the basis consistent — for instance, adult total including one checked bag for every pair. A saved number is tied to the dates, number of adults, currency and direct-flight preference you had at that moment. Change the date or the passenger count later and the old totals won't quietly get mixed into the new comparison, which would pair an old price with a new itinerary.

When I compare, I set the three pairs' price bands first, then take the cheapest one and look again at its departure time, number of stops and baggage. A cheap ticket that lands at 2 a.m., or needs an extra connection, is not always the cheap one.

## Where it stops

The tool doesn't book anything, doesn't forecast price movements, and doesn't tell you which airport is easier to reach on the ground. It answers the question the booking site hides at the very front: when the destination has more than one airport, how many candidate pairs are there, which ones did I rule out on purpose, and which ones did I never think of.

After that you have two or three priced candidates and can move on to comparing ground transport, visa details and schedules. The list comes first. The comparison is only meaningful once the list is complete.
